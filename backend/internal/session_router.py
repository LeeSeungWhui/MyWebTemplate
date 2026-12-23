"""Private ASGI app; run from backend with `python -m internal.session_router`."""

import argparse
import re
from collections.abc import Mapping
from configparser import ConfigParser
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

import uvicorn
from fastapi import APIRouter, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException
from starlette.middleware.base import RequestResponseEndpoint

from lib import Database as DB
from lib.BffSessionStore import BffSessionStore, SessionKeys, databaseNow
from lib.Config import configureAuth, getConfig, getDatabasePoolSettings, getDatabaseTargets, resolvePath, resolveRuntimeMode
from lib.JsonPayloadRoute import InvalidJsonBody, JsonPayloadRoute, checkKeys, readFlag, readJsonObject, readText
from lib.Logger import logger
from lib.Middleware import resolveRequestId
from lib.RateLimit import finalizeRateLimitReservation, reserveRateLimit
from lib.RefreshGraceCache import RefreshGraceStore
from lib.RequestContext import resetRequestId, setRequestId
from lib.RequestTrust import LOOPBACK_PEERS, peerIp, requireHopKeyring, resolveRequestClientIp
from lib.Response import errorResponse, successResponse
from lib.RuntimeState import RuntimeStateConfigurationError
from lib.ServiceError import ServiceError, buildMappedErrorResponse
from service import AuthService

LOOPBACK_HOST = "127.0.0.1"
PRIVATE_PREFIX = "/internal/bff-session"
SID_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}")
PRIVATE_STATUS_CODES = {404: "HTTP_404_NOT_FOUND", 405: "HTTP_405_METHOD_NOT_ALLOWED", 500: "HTTP_500_INTERNAL"}
PRIVATE_STATUS_MESSAGES = {
    400: "요청이 올바르지 않습니다",
    404: "요청한 리소스를 찾을 수 없습니다",
    405: "허용되지 않은 요청 방식입니다",
    413: "요청 본문이 너무 큽니다",
    422: "잘못된 입력입니다",
    500: "서버 오류가 발생했습니다",
    503: "서비스를 일시적으로 사용할 수 없습니다",
}
DEFAULT_PRIVATE_MESSAGE = "요청을 처리할 수 없습니다"


def validateSessionConfiguration(config: ConfigParser) -> tuple[str, str, SessionKeys] | None:
    """Share the supervisor and worker preflight; dev can expose unhealthy readiness."""
    dbName = config.get("DATABASE", "name", fallback="main_db")
    target = getDatabaseTargets(config).get(dbName, "")
    try:
        keys = SessionKeys.fromEnvironment(urlsplit(target).scheme, config.get("AUTH", "secret_key", fallback=""))
        requireHopKeyring()
    except RuntimeStateConfigurationError as exc:
        if resolveRuntimeMode(config) == "PROD":
            raise
        logger.error("private session runtime configuration invalid: %s", exc)
        return None
    configureAuth(config)
    return dbName, target, keys


@asynccontextmanager
async def lifespan(application: FastAPI):
    """Validate keys and target first; own only the primary application pool."""
    config = getConfig()
    validated = validateSessionConfiguration(config)
    if validated is None:
        application.state.runtimeConfigInvalid = True
        try:
            yield
        finally:
            del application.state.runtimeConfigInvalid
        return
    dbName, target, keys = validated
    queryDir = config.get("DATABASE", "query_dir", fallback="query") or "query"
    DB.setQueryConfig(str(Path(resolvePath(queryDir.removeprefix("backend/"))).resolve()), False, 0)
    DB.loadQueries()
    db = DB.DatabaseManager(target, poolSettings=getDatabasePoolSettings(config, "DATABASE"))
    DB.setPrimaryDbName(dbName)
    try:
        await DB.dbManagers.start(dbName, db)
        application.state.sessionStore = BffSessionStore(db, keys, graceStore=RefreshGraceStore(db))
        yield
    finally:
        await DB.dbManagers.close()


def privateError(status: int, code: str, message: str, *, headers: Mapping[str, str] | None = None) -> JSONResponse:
    """Return the standard error envelope without credentials or validation input."""
    return JSONResponse(status_code=status, content=errorResponse(message=message, code=code), headers=headers)


def privateStatusDefaults(status: int) -> tuple[str, str]:
    """Resolve the controlled private code and message for an HTTP status."""
    return (
        PRIVATE_STATUS_CODES.get(status, f"HTTP_{status}"),
        PRIVATE_STATUS_MESSAGES.get(status, DEFAULT_PRIVATE_MESSAGE),
    )


def unauthorized() -> JSONResponse:
    """Converge invalid credentials, expired sessions and revoked SIDs."""
    return privateError(
        401, "AUTH_401_INVALID", "인증 정보 또는 세션이 올바르지 않습니다", headers={"WWW-Authenticate": "Bearer"},
    )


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
            request.state.trustedClientIp = await resolveRequestClientIp(request, aud="bff-session")
        response = await call_next(request)
    except ServiceError as exc:
        if exc.code == "DB_NOT_READY":
            exc = ServiceError("AUTH_503_DB_NOT_READY")
        response = buildMappedErrorResponse(exc, includeNoStore=True) or privateError(500, "HTTP_500_INTERNAL", "서버 오류가 발생했습니다")
    except RuntimeStateConfigurationError:
        response = privateError(503, "AUTH_503_RUNTIME_CONFIG", "서버 설정이 올바르지 않습니다")
    except SQLAlchemyError:
        response = privateError(503, "AUTH_503_DB_NOT_READY", "데이터베이스가 준비되지 않았습니다")
    except Exception as exc:
        logger.error("private session request failed: requestId=%s error=%s", requestId, type(exc).__name__)
        response = privateError(500, "HTTP_500_INTERNAL", "서버 오류가 발생했습니다")
    finally:
        resetRequestId(context)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Request-Id"] = requestId
    return response


@app.exception_handler(HTTPException)
async def protocolError(request: Request, exc: HTTPException) -> JSONResponse:
    """Retain HTTP protocol headers without returning framework error bodies."""
    code, message = privateStatusDefaults(exc.status_code)
    return privateError(exc.status_code, code, message, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def privateValidationError(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Keep private validation failures on the shared safe envelope."""
    return privateError(422, "AUTH_422_INVALID_INPUT", "잘못된 입력입니다")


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
    limited, reservation = await reserveRateLimit(request, username, namespace="auth.login")
    if limited is not None:
        return limited
    keep = False
    try:
        user, userId = await AuthService.authenticateUser(credentials)
        if user is None or userId is None:
            keep = True
            AuthService.auditLog("auth.login", username, False, {"reason": "invalid_credentials"})
            return unauthorized()
        store: BffSessionStore = request.app.state.sessionStore
        session = await store.create(userId, AuthService.normalizeAuthVersion(user.get("authVersion")), rememberMe)
        if session is None:
            return unauthorized()
        sid, expiresIn = session
        AuthService.auditLog("auth.login", userId, True, {"remember": rememberMe})
        return successResponse(result={"sid": sid, "expiresIn": expiresIn})
    finally:
        await finalizeRateLimitReservation(reservation, keep=keep)


@router.post("/authorize")
async def authorize(request: Request):
    """Return a short Bearer without disclosing refresh credentials."""
    sid = await readSid(request)
    store: BffSessionStore = request.app.state.sessionStore
    result = await store.authorize(sid)
    if result is None:
        return unauthorized()
    accessToken, expiresIn = result
    return successResponse(result={"accessToken": accessToken, "tokenType": "bearer", "expiresIn": expiresIn})


@router.post("/logout", status_code=204, response_class=Response)
async def logout(request: Request) -> Response:
    """Revoke one session, including an idempotent retry of a completed logout."""
    sid = await readSid(request)
    store: BffSessionStore = request.app.state.sessionStore
    await store.logout(sid)
    return Response(status_code=204)


@router.post("/revoke-all", status_code=204, response_class=Response)
async def revokeAll(request: Request) -> Response:
    """Require a live session and revoke all sessions belonging to its account."""
    sid = await readSid(request)
    store: BffSessionStore = request.app.state.sessionStore
    if not await store.revokeAll(sid):
        return unauthorized()
    return Response(status_code=204)


@app.get("/healthz")
async def healthz():
    """Report listener liveness separately from PostgreSQL readiness."""
    return successResponse(result={"status": "up"})


@app.get("/readyz")
async def readyz(request: Request):
    """Require a usable signing keyring before probing the session pool."""
    requireHopKeyring()
    store: BffSessionStore = request.app.state.sessionStore
    await databaseNow(store.db)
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
    config = getConfig()
    port = 4002 if resolveRuntimeMode(config) == "PROD" else 4102
    # Uvicorn's multiprocess supervisor binds before workers start their ASGI lifespans.
    validateSessionConfiguration(config)
    uvicorn.run("internal.session_router:app", host=args.host, port=port, workers=args.workers, proxy_headers=False, access_log=False)


if __name__ == "__main__":
    main()
