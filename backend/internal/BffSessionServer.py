"""
파일명: backend/internal/BffSessionServer.py
작성자: LSH
갱신일: 2026-12-25
설명: Web BFF 전용 비공개 세션 서버. backend에서 `python -m internal.BffSessionServer`로 실행
"""

import argparse
import re
from configparser import ConfigParser
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import uvicorn
from fastapi import APIRouter, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.engine import URL
from starlette.exceptions import HTTPException
from starlette.middleware.base import RequestResponseEndpoint

from db.target import configuredDatabaseUrl
from lib import Database as DB
from lib.Auth import configureAuth
from lib.Config import getConfig, getDatabasePoolSettings, getQueryDir, resolveRuntimeMode
from lib.JsonPayloadRoute import InvalidJsonBody, JsonPayloadRoute, checkKeys, readFlag, readJsonObject, readText
from lib.Logger import configureLogger, logger
from lib.Middleware import resolveRequestId
from lib.QueryRegistry import loadQueries
from lib.RateLimit import reserveRateLimit
from lib.RequestContext import resetRequestId, setRequestId
from lib.RequestTrust import LOOPBACK_PEERS, consumeHopNonce, peerIp, requireHopKeyring, verifyRequestHop
from lib.Response import successResponse
from lib.RuntimeState import RuntimeStateConfigurationError
from lib.ServiceError import INTERNAL_ERROR_CODE, ServiceError, buildServiceErrorResponse, httpErrorCode
from service import AuthService
from service.BffSessionService import BffSessionService, SessionKeys, databaseNow

LOOPBACK_HOST = "127.0.0.1"
PRIVATE_PREFIX = "/internal/bff-session"
SID_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}")


def validateSessionConfiguration(config: ConfigParser) -> tuple[URL, SessionKeys] | None:
    """설명: 감독 프로세스와 워커가 함께 쓰는 기동 전 검사. 운영이 아니면 None을 반환해 readiness로 알린다. 갱신일: 2026-12-25"""
    dbUrl = configuredDatabaseUrl(config["DATABASE"])
    try:
        keys = SessionKeys.fromEnvironment(config.get("AUTH", "secret_key", fallback=""))
        requireHopKeyring()
    except RuntimeStateConfigurationError as exc:
        if resolveRuntimeMode(config) == "PROD":
            raise
        logger.error("private session runtime configuration invalid: %s", exc)
        return None
    configureAuth(config)
    return dbUrl, keys


@asynccontextmanager
async def lifespan(application: FastAPI):
    """설명: 키와 DB 대상을 먼저 검사한 뒤 커넥션 풀 하나를 열고 종료 때 닫음. 갱신일: 2026-12-25"""
    configureLogger()
    config = getConfig()
    validated = validateSessionConfiguration(config)
    if validated is None:
        application.state.runtimeConfigInvalid = True
        try:
            yield
        finally:
            del application.state.runtimeConfigInvalid
        return
    dbUrl, keys = validated
    loadQueries(getQueryDir(config))
    db = DB.DatabaseManager(dbUrl, poolSettings=getDatabasePoolSettings(config, "DATABASE"))
    try:
        await DB.startManager(db)
        application.state.sessionService = BffSessionService(keys)
        yield
    finally:
        await DB.closeManager()


class SessionPayloadRoute(JsonPayloadRoute):
    """Format body validation errors even when JSON decoding fails."""

    bodyErrorCode = "AUTH_422_INVALID_INPUT"


app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, redirect_slashes=False, lifespan=lifespan)
router = APIRouter(prefix=PRIVATE_PREFIX, route_class=SessionPayloadRoute)


@app.middleware("http")
async def enforcePrivateHop(request: Request, call_next: RequestResponseEndpoint) -> Response:
    """Authenticate the signed audience and consume its nonce before reading the body."""
    requestId = resolveRequestId(request.headers.get("x-request-id"))
    context = setRequestId(requestId)
    try:
        if peerIp(request) not in LOOPBACK_PEERS:
            raise ServiceError("AUTH_403_FORBIDDEN")
        path = request.url.path
        privateRequest = path == PRIVATE_PREFIX or path.startswith(f"{PRIVATE_PREFIX}/")
        if (privateRequest or path == "/readyz") and getattr(request.app.state, "runtimeConfigInvalid", False):
            raise ServiceError("AUTH_503_RUNTIME_CONFIG")
        if privateRequest:
            hop = verifyRequestHop(request, aud="bff-session", nowDt=datetime.now(timezone.utc))
            await consumeHopNonce(hop)
            request.state.trustedClientIp = hop.clientIp
        response = await call_next(request)
    except ServiceError as error:
        response = buildServiceErrorResponse(request, error)
    except RuntimeStateConfigurationError:
        response = buildServiceErrorResponse(request, ServiceError("AUTH_503_RUNTIME_CONFIG"))
    except Exception as error:
        logger.error("private session request failed: requestId=%s error=%s", requestId, type(error).__name__)
        response = buildServiceErrorResponse(request, ServiceError(INTERNAL_ERROR_CODE))
    finally:
        resetRequestId(context)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Request-Id"] = requestId
    return response


@app.exception_handler(ServiceError)
async def serviceExceptionHandler(request: Request, exc: ServiceError) -> JSONResponse:
    """Return a registered error raised by a route or its service."""
    return buildServiceErrorResponse(request, exc)


@app.exception_handler(HTTPException)
async def protocolError(request: Request, exc: HTTPException) -> JSONResponse:
    """Retain HTTP protocol headers without returning framework error bodies."""
    return buildServiceErrorResponse(request, ServiceError(httpErrorCode(exc.status_code), headers=exc.headers))


@app.exception_handler(RequestValidationError)
async def privateValidationError(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Keep private validation failures on the shared safe envelope."""
    return buildServiceErrorResponse(request, ServiceError(SessionPayloadRoute.bodyErrorCode))


async def readSid(request: Request) -> str:
    """Accept only an opaque 32-byte SID encoded as unpadded base64url."""
    payload = await readJsonObject(request)
    checkKeys(payload, required=("sid",))
    sid = readText(payload["sid"])
    if SID_PATTERN.fullmatch(sid) is None:
        raise InvalidJsonBody
    return sid


@router.post("/login")
async def login(request: Request):
    """Reserve PostgreSQL IP/account slots before verifying a password and allocating a SID."""
    payload = await readJsonObject(request)
    checkKeys(payload, required=("username", "password"), optional=("rememberMe",))
    rememberMe = readFlag(payload.get("rememberMe", False))
    credentials = {
        "username": readText(payload["username"], minLength=3, maxLength=254),
        "password": readText(payload["password"], minLength=8, maxLength=4096),
    }
    username = AuthService.normalizeLoginUsername(credentials["username"])
    async with reserveRateLimit(request, username, "auth.login", keepCodeList=("AUTH_401_INVALID",)):
        userId, authVersion = await AuthService.authenticateUser(credentials)
        sessions: BffSessionService = request.app.state.sessionService
        session = await sessions.create(userId, authVersion, rememberMe)
        if session is None:
            raise ServiceError("AUTH_401_SESSION_INVALID")
    sid, expiresIn = session
    AuthService.auditLog("auth.login", userId, True, {"remember": rememberMe})
    return successResponse(result={"sid": sid, "expiresIn": expiresIn})


@router.post("/authorize")
async def authorize(request: Request):
    """Return a short Bearer without disclosing refresh credentials."""
    sid = await readSid(request)
    sessions: BffSessionService = request.app.state.sessionService
    result = await sessions.authorize(sid)
    if result is None:
        raise ServiceError("AUTH_401_SESSION_INVALID")
    accessToken, expiresIn = result
    return successResponse(result={"accessToken": accessToken, "tokenType": "bearer", "expiresIn": expiresIn})


@router.post("/logout", status_code=204, response_class=Response)
async def logout(request: Request) -> Response:
    """Revoke one session, including an idempotent retry of a completed logout."""
    sid = await readSid(request)
    sessions: BffSessionService = request.app.state.sessionService
    await sessions.logout(sid)
    return Response(status_code=204)


@router.post("/revoke-all", status_code=204, response_class=Response)
async def revokeAll(request: Request) -> Response:
    """Require a live session and revoke all sessions belonging to its account."""
    sid = await readSid(request)
    sessions: BffSessionService = request.app.state.sessionService
    if not await sessions.revokeAll(sid):
        raise ServiceError("AUTH_401_SESSION_INVALID")
    return Response(status_code=204)


@app.get("/healthz")
async def healthz():
    """Report listener liveness separately from PostgreSQL readiness."""
    return successResponse(result={"status": "up"})


@app.get("/readyz")
async def readyz(request: Request):
    """Require a usable signing keyring before probing the session pool."""
    requireHopKeyring()
    await databaseNow(DB.requireManager())
    return successResponse(result={"status": "up", "db": "up"})


app.include_router(router)


def main() -> None:
    """Launch Uvicorn exclusively on the selected environment's fixed loopback endpoint."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default=LOOPBACK_HOST, choices=(LOOPBACK_HOST,))
    parser.add_argument("--workers", type=int, default=1)
    args = parser.parse_args()
    if args.workers < 1:
        parser.error("--workers must be positive")
    configureLogger()
    config = getConfig()
    port = 4002 if resolveRuntimeMode(config) == "PROD" else 4102
    # Uvicorn's multiprocess supervisor binds before workers start their ASGI lifespans.
    validateSessionConfiguration(config)
    uvicorn.run("internal.BffSessionServer:app", host=args.host, port=port, workers=args.workers, proxy_headers=False, access_log=False)


if __name__ == "__main__":
    main()
