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
    """설명: 세션 본문 오류를 AUTH_422_INVALID_INPUT으로 응답. 갱신일: 2026-12-25"""

    bodyErrorCode = "AUTH_422_INVALID_INPUT"


app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, redirect_slashes=False, lifespan=lifespan)
router = APIRouter(prefix=PRIVATE_PREFIX, route_class=SessionPayloadRoute)


@app.middleware("http")
async def enforcePrivateHop(request: Request, call_next: RequestResponseEndpoint) -> Response:
    """
    설명: 루프백 연결과 Hop 서명을 확인하고 본문을 읽기 전에 nonce를 소비
    처리 규칙: healthz는 서명 없이, readyz는 설정이 올바르면 서명 없이 통과. 모든 응답에 no-store와 X-Request-Id를 붙인다
    실패 동작: 연결과 서명 거절은 AUTH_403_FORBIDDEN, 설정 오류는 AUTH_503_RUNTIME_CONFIG
    갱신일: 2026-12-25
    """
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
    """설명: 라우트와 서비스가 던진 등록 오류를 표준 오류 봉투로 변환. 갱신일: 2026-12-25"""
    return buildServiceErrorResponse(request, exc)


@app.exception_handler(HTTPException)
async def protocolError(request: Request, exc: HTTPException) -> JSONResponse:
    """설명: HTTP 오류를 공개 코드로 변환. Allow 같은 프로토콜 헤더는 보존하고 프레임워크 본문은 쓰지 않는다. 갱신일: 2026-12-25"""
    return buildServiceErrorResponse(request, ServiceError(httpErrorCode(exc.status_code), headers=exc.headers))


@app.exception_handler(RequestValidationError)
async def privateValidationError(request: Request, exc: RequestValidationError) -> JSONResponse:
    """설명: 경로·쿼리 검증 실패를 AUTH_422_INVALID_INPUT으로 변환. 입력값은 응답에 싣지 않는다. 갱신일: 2026-12-25"""
    return buildServiceErrorResponse(request, ServiceError(SessionPayloadRoute.bodyErrorCode))


async def readSid(request: Request) -> str:
    """설명: 본문에서 SID를 읽음. 32바이트를 패딩 없는 base64url로 적은 43자가 아니면 422. 갱신일: 2026-12-25"""
    payload = await readJsonObject(request)
    checkKeys(payload, required=("sid",))
    sid = readText(payload["sid"])
    if SID_PATTERN.fullmatch(sid) is None:
        raise InvalidJsonBody
    return sid


@router.post("/login")
async def login(request: Request):
    """
    설명: 비밀번호를 확인하기 전에 IP·계정 한도를 예약하고, 통과하면 새 SID를 발급
    처리 규칙: 자격 증명이 틀린 요청만 한도에 남는다
    실패 동작: 확인과 발급 사이에 인증 버전이 바뀌면 AUTH_401_SESSION_INVALID
    갱신일: 2026-12-25
    """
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
    """설명: SID로 짧은 Bearer 토큰을 발급. 리프레시 토큰은 싣지 않으며 무효 세션은 AUTH_401_SESSION_INVALID. 갱신일: 2026-12-25"""
    sid = await readSid(request)
    sessions: BffSessionService = request.app.state.sessionService
    result = await sessions.authorize(sid)
    if result is None:
        raise ServiceError("AUTH_401_SESSION_INVALID")
    accessToken, expiresIn = result
    return successResponse(result={"accessToken": accessToken, "tokenType": "bearer", "expiresIn": expiresIn})


@router.post("/logout", status_code=204, response_class=Response)
async def logout(request: Request) -> Response:
    """설명: 세션 하나를 폐기. 이미 폐기한 SID를 다시 보내도 204. 갱신일: 2026-12-25"""
    sid = await readSid(request)
    sessions: BffSessionService = request.app.state.sessionService
    await sessions.logout(sid)
    return Response(status_code=204)


@router.post("/revoke-all", status_code=204, response_class=Response)
async def revokeAll(request: Request) -> Response:
    """설명: 살아 있는 세션을 근거로 그 계정의 모든 세션을 폐기. 근거 세션이 무효면 AUTH_401_SESSION_INVALID. 갱신일: 2026-12-25"""
    sid = await readSid(request)
    sessions: BffSessionService = request.app.state.sessionService
    if not await sessions.revokeAll(sid):
        raise ServiceError("AUTH_401_SESSION_INVALID")
    return Response(status_code=204)


@app.get("/healthz")
async def healthz():
    """설명: DB와 무관한 세션 서버의 생존 확인. 갱신일: 2026-12-25"""
    return successResponse(result={"status": "up"})


@app.get("/readyz")
async def readyz(request: Request):
    """설명: 서명 키를 먼저 확인한 뒤 DB에 조회를 보냄. 하나라도 실패하면 503. 갱신일: 2026-12-25"""
    requireHopKeyring()
    await databaseNow(DB.requireManager())
    return successResponse(result={"status": "up", "db": "up"})


app.include_router(router)


def main() -> None:
    """
    설명: 운영 4002, 그 외 4102의 고정 루프백 포트로만 세션 서버를 기동
    실패 동작: 운영의 잘못된 비밀값과 DB 설정은 워커를 띄우기 전에 예외로 거부
    갱신일: 2026-12-25
    """
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default=LOOPBACK_HOST, choices=(LOOPBACK_HOST,))
    parser.add_argument("--workers", type=int, default=1)
    args = parser.parse_args()
    if args.workers < 1:
        parser.error("--workers must be positive")
    configureLogger()
    config = getConfig()
    port = 4002 if resolveRuntimeMode(config) == "PROD" else 4102
    # Uvicorn은 여러 워커를 띄울 때 lifespan보다 먼저 포트를 열므로 설정 검사를 앞당긴다.
    validateSessionConfiguration(config)
    uvicorn.run("internal.BffSessionServer:app", host=args.host, port=port, workers=args.workers, proxy_headers=False, access_log=False)


if __name__ == "__main__":
    main()
