"""
파일명: backend/server.py
작성자: LSH
갱신일: 2026-12-13
설명: FastAPI 서버 기동, DB/CORS/라우터 전체 초기화 담당
"""

import importlib
import json
import os
import pkgutil
import re
from collections.abc import Sequence
from configparser import ConfigParser
from contextlib import AsyncExitStack, asynccontextmanager
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError, ResponseValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

import router
from lib import Database as DB
from dto.Common import RequestValidationResult, ValidationIssue
from lib.Config import (
    configureAuth,
    getConfig,
    getDatabaseTargets,
    getDatabasePoolSettings,
    getOpenApiServers,
    isApiDocsEnabled,
    resolveRuntimeMode,
)
from lib.Database import (
    DatabaseManager,
    loadQueries,
    startWatchingQueryFolder,
    setQueryConfig,
)
from lib.Logger import logger
from lib.Middleware import (
    RequestLogMiddleware,
    SecurityHeadersMiddleware,
    applyDefaultSecurityHeaders,
    drainUserAccessLogTasks,
    resolveRequestId,
)
from lib.PasswordResetMail import configurePasswordResetMail
from lib.Project import runtimeProject
from lib.Response import DEFAULT_ERROR_MESSAGE, errorResponse
from lib.RuntimeState import requireRuntimeStateConfiguration
from lib.ServiceError import SERVICE_ERROR_SPECS, ServiceError, buildMappedErrorResponse
from lib.UserAccessLog import IpGeoLookup

sqlObserver = None

# ---------------------------------------------------------------------------
# 설정 관련 헬퍼
# ---------------------------------------------------------------------------


def validateCorsOriginRegex(value: str):
    """
    설명: CORS origin 정규식 문법과 과도하게 넓은 허용 패턴을 검증
    처리 규칙: 임의의 HTTP(S) origin을 포괄하는 패턴과 null origin 허용을 거부
    반환값: 빈 값은 None, 유효한 정규식은 원문 문자열을 반환
    갱신일: 2026-07-10
    """
    if not value:
        return None

    try:
        pattern = re.compile(value)
    except re.error as exc:
        raise ValueError(
            f"CORS misconfig: invalid allow_origin_regex: {exc}"
        ) from exc

    commonPublicSuffixes = ("com", "net", "org", "io", "dev", "app", "co.kr")
    broadOriginProbeGroups = tuple(
        (
            f"{scheme}://cors-probe-a.{suffix}{port}",
            f"{scheme}://unrelated-probe-b.{suffix}{port}",
        )
        for scheme in ("https", "http")
        for suffix in commonPublicSuffixes
        for port in ("", ":49152")
    )
    matchesBroadOriginGroup = any(
        all(pattern.fullmatch(origin) for origin in probeGroup)
        for probeGroup in broadOriginProbeGroups
    )
    if matchesBroadOriginGroup or pattern.fullmatch("null"):
        raise ValueError(
            "CORS misconfig: allow_origin_regex is too broad. "
            "Use a regex restricted to trusted hosts instead."
        )

    return value


async def onShutdown():
    """
    설명: 애플리케이션 종료 시 DB 연결과 쿼리 워처 리소스 정리
    처리 규칙: 등록된 DB 매니저마다 disconnect를 호출하고, 워처 스레드는 stop/join으로 종료
    부작용: 전역 DB 커넥션과 파일 감시 스레드를 해제
    갱신일: 2026-02-24
    """
    global sqlObserver

    await DB.dbManagers.close()

    if sqlObserver:
        try:
            sqlObserver.stop()
        except Exception:
            logger.exception("query observer stop failed during shutdown")
        try:
            sqlObserver.join()
        except Exception:
            logger.exception("query observer join failed during shutdown")
        sqlObserver = None

# ---------------------------------------------------------------------------
# 스타트업 작업
# ---------------------------------------------------------------------------


async def onStartup(config: ConfigParser, dbTargets: dict[str, str]) -> None:
    """Initialize validated DB clients, query watching and legacy authentication."""
    logger.info("database connect start")
    global sqlObserver

    DB.setPrimaryDbName(config.get("DATABASE", "name", fallback="main_db"))
    sectionByName = {
        config.get(section, "name", fallback=section.lower()): section
        for section in config.sections()
        if section.startswith("DATABASE") and section != "DATABASE_MIGRATOR"
    }
    poolByName = {name: getDatabasePoolSettings(config, sectionByName[name]) for name in dbTargets}
    for dbName, dbUrl in dbTargets.items():
        if dbUrl.startswith("sqlite:///") and dbUrl != "sqlite:///:memory:":
            Path(dbUrl[len("sqlite:///"):]).parent.mkdir(parents=True, exist_ok=True)
        try:
            manager = DatabaseManager(dbUrl, poolSettings=poolByName[dbName])
            await DB.dbManagers.start(dbName, manager)
            logger.info(f"database connected: {dbName}")
        except Exception as exc:
            logger.error(f"database connect failed ({dbName}): {type(exc).__name__}")

    logger.info("database connect done")
    logger.info("query load start")

    baseDir = os.path.dirname(__file__)
    repoRoot = os.path.dirname(baseDir)
    queryDirRaw = config.get("DATABASE", "query_dir", fallback="query") or "query"
    if not os.path.isabs(queryDirRaw):
        norm = queryDirRaw.replace("\\", "/")
        if norm.startswith("backend/"):
            queryDirAbs = os.path.join(repoRoot, queryDirRaw)
        else:
            queryDirAbs = os.path.join(baseDir, queryDirRaw)
    else:
        queryDirAbs = queryDirRaw

    try:
        queryWatch = config.getboolean("DATABASE", "query_watch", fallback=True)
        queryWatchDebounceMs = config.getint("DATABASE", "query_watch_debounce_ms", fallback=150)
    except ValueError:
        raise RuntimeError("Invalid DATABASE query watcher settings.") from None

    setQueryConfig(queryDirAbs, queryWatch, queryWatchDebounceMs)

    loadQueries()
    logger.info("query load done")
    sqlObserver = startWatchingQueryFolder()
    if sqlObserver:
        logger.info("query watcher started")
    configureAuth(config)
    runtime = resolveRuntimeMode(config)

    try:
        configurePasswordResetMail(config, runtime=runtime)
    except (TypeError, ValueError) as error:
        raise RuntimeError(f"invalid PASSWORD_RESET configuration: {error}") from error

    # 사용자 테이블 생성/시드는 스크립트나 AuthService가 담당하므로 여기서는 건드리지 않는다.
    # 외부 DB를 존중하기 위해 스타트업 단계에서 묵시적 DDL/DML을 수행하지 않는다.


@asynccontextmanager
async def lifespan(application: FastAPI):
    """Preflight all DB targets and clean up in dependency order, even if startup fails."""
    runtimeConfig = getConfig()
    dbTargets = getDatabaseTargets(runtimeConfig)
    if resolveRuntimeMode(runtimeConfig) == "PROD":
        primaryName = runtimeConfig.get("DATABASE", "name", fallback="main_db")
        primaryScheme = urlsplit(dbTargets.get(primaryName, "")).scheme
        requireRuntimeStateConfiguration(primaryScheme.partition("+")[0])
    ipGeoLookup = IpGeoLookup()
    application.state.ipGeoLookup = ipGeoLookup
    async with AsyncExitStack() as cleanup:
        cleanup.push_async_callback(onShutdown)
        cleanup.push_async_callback(ipGeoLookup.close)
        cleanup.push_async_callback(drainUserAccessLogTasks)
        await onStartup(runtimeConfig, dbTargets)
        yield

# ---------------------------------------------------------------------------
# 애플리케이션 설정
# ---------------------------------------------------------------------------

# 설정은 한 번만 로드해 재사용
config = getConfig()

docsEnabled = isApiDocsEnabled(config)
runtimeMode = resolveRuntimeMode(config)
app = FastAPI(
    title=f"{runtimeProject()['name']} API",
    version=os.getenv("APP_VERSION", "dev"),
    description="API for Web/App backend.",
    servers=getOpenApiServers(config),
    lifespan=lifespan,
    docs_url="/docs" if docsEnabled else None,
    redoc_url="/redoc" if docsEnabled else None,
    openapi_url="/openapi.json" if docsEnabled else None,
)

# CORS 설정
corsConfig = config["CORS"]
originsRaw = corsConfig.get("allow_origins", "").strip()
originRegexRaw = corsConfig.get("allow_origin_regex", "").strip()
try:
    allowCredentials = corsConfig.getboolean("allow_credentials", True)
except ValueError:
    raise ValueError("Invalid CORS allow_credentials setting.") from None

# 공통 규칙: CORS는 와일드카드('*')를 허용하지 않는다(환경별 allowlist 강제).
if originsRaw == "*":
    raise ValueError(
        "CORS misconfig: allow_origins='*' is forbidden. "
        "Use explicit allowlist origins instead."
    )
else:
    origins = [o.strip() for o in originsRaw.split(",") if o.strip()]

if "*" in origins:
    raise ValueError(
        "CORS misconfig: wildcard '*' token is forbidden in allow_origins list. "
        "Use explicit allowlist origins instead."
    )

allowOriginRegex = validateCorsOriginRegex(originRegexRaw)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=allowOriginRegex,
    allow_credentials=allowCredentials,
    allow_methods=["GET", "POST"],
    allow_headers=["*"]
)

# 요청 로그 및 request id 전파 미들웨어
app.add_middleware(RequestLogMiddleware)
app.add_middleware(SecurityHeadersMiddleware)

# 라우터 로딩
logger.info("router load start")

# 설정값에 따라 레거시 demo/sample/transaction 라우터를 개별 비활성화할 수 있음
try:
    disableDemoRoutes = config.getboolean("SERVER", "disable_demo_routes", fallback=True)
except ValueError:
    disableDemoRoutes = True

if runtimeMode == "PROD":
    disableSampleRoutes = os.getenv("MYWEB_ENABLE_SAMPLE_ROUTES") != "1"
else:
    try:
        disableSampleRoutes = config.getboolean("SERVER", "disable_sample_routes", fallback=disableDemoRoutes)
    except ValueError:
        disableSampleRoutes = True

try:
    disableTransactionRoutes = config.getboolean("SERVER", "disable_transaction_routes", fallback=disableDemoRoutes)
except ValueError:
    disableTransactionRoutes = disableDemoRoutes

for _, moduleName, _ in pkgutil.iter_modules(router.__path__, router.__name__ + "."):

    if moduleName.endswith(".SampleRouter") and (disableSampleRoutes or runtimeMode == "PROD"):
        continue
    if moduleName.endswith(".SampleReadOnlyRouter") and (disableSampleRoutes or runtimeMode != "PROD"):
        continue
    if disableTransactionRoutes and moduleName.endswith(".TransactionRouter"):
        continue
    module = importlib.import_module(moduleName)
    if hasattr(module, "router"):
        app.include_router(module.router)
logger.info("router load done")


@app.exception_handler(ServiceError)
async def serviceExceptionHandler(request: Request, exc: ServiceError):
    """Return mapped service errors; unknown codes stay sanitized."""
    response = buildMappedErrorResponse(exc, includeNoStore=True)
    if response is not None:
        return response
    logger.error(json.dumps({
        "msg": "unmapped_service_error",
        "requestId": getattr(request.state, "requestId", None),
        "path": request.url.path,
    }, ensure_ascii=False))
    return internalErrorResponse(request)


@app.exception_handler(Exception)
async def globalExceptionHandler(request: Request, exc: Exception):
    """
    설명: 처리되지 않은 예외를 표준 에러 응답(JSON)으로 변환
    처리 규칙: 내부 예외 상세는 응답에서 숨기고 path/code만 포함한 500 응답을 반환
    반환값: status=500 표준 JSONResponse
    갱신일: 2026-02-28
    """
    requestId = getattr(request.state, "requestId", None)
    logger.exception(json.dumps({
        "level": "ERROR",
        "msg": "unhandled_exception",
        "path": request.url.path,
        "requestId": requestId,
        "errorType": type(exc).__name__,
    }, ensure_ascii=False))
    return internalErrorResponse(request)


@app.exception_handler(ResponseValidationError)
async def responseValidationExceptionHandler(request: Request, exc: ResponseValidationError):
    """Log schema-owned locations and error types, not validator input or a traceback."""
    envelopeFields = ("status", "message", "result", "count", "code", "requestId")
    issues = []
    for issue in exc.errors():
        location = issue["loc"]
        # Nested locations can contain dynamic object keys and therefore values from the response.
        field = location[1] if len(location) > 1 and location[0] == "response" else None
        issues.append({
            "loc": ["response", field] if field in envelopeFields else ["response"],
            "type": issue["type"],
        })
    logger.error(json.dumps({
        "msg": "response_validation_failed",
        "requestId": getattr(request.state, "requestId", None),
        "errors": issues,
    }, ensure_ascii=False))
    return internalErrorResponse(request)


PUBLIC_STATUS_CODES = {
    401: "AUTH_401_UNAUTHORIZED",
    403: "AUTH_403_FORBIDDEN",
    404: "HTTP_404_NOT_FOUND",
    405: "HTTP_405_METHOD_NOT_ALLOWED",
    500: "HTTP_500_INTERNAL",
}
PUBLIC_STATUS_MESSAGES = {
    400: "요청이 올바르지 않습니다",
    401: "인증이 필요합니다",
    403: "접근 권한이 없습니다",
    404: "요청한 리소스를 찾을 수 없습니다",
    405: "허용되지 않은 요청 방식입니다",
    409: "요청이 현재 상태와 충돌합니다",
    410: "지원하지 않는 기능입니다",
    413: "요청 본문이 너무 큽니다",
    415: "지원하지 않는 요청 형식입니다",
    422: "요청 형식이 올바르지 않습니다",
    429: "요청이 너무 많습니다",
    500: "서버 오류가 발생했습니다",
    503: "서비스를 일시적으로 사용할 수 없습니다",
}


def publicStatusDefaults(statusCode: int) -> tuple[str, str]:
    """Resolve the controlled code and message for an HTTP status."""
    code = PUBLIC_STATUS_CODES.get(statusCode, f"HTTP_{statusCode}")
    return code, PUBLIC_STATUS_MESSAGES.get(statusCode, DEFAULT_ERROR_MESSAGE)


def errorJsonResponse(
    request: Request,
    statusCode: int,
    content: dict[str, Any],
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    """Deliver one error with its canonical request identity and no-store policy."""
    requestId = getattr(request.state, "requestId", None)
    if not isinstance(requestId, str) or not requestId:
        requestId = resolveRequestId(request.headers.get("X-Request-Id"))
    content["requestId"] = requestId
    response = JSONResponse(
        status_code=statusCode,
        content=content,
        headers={**(headers or {}), "Cache-Control": "no-store", "X-Request-Id": requestId},
    )
    applyDefaultSecurityHeaders(response)
    return response


def internalErrorResponse(request: Request):
    """Return the shared 500 envelope without exception detail."""
    return errorJsonResponse(
        request,
        500,
        errorResponse(
            message="서버 오류가 발생했습니다",
            result={"path": request.url.path},
            code="HTTP_500_INTERNAL",
        ),
    )


def sanitizeValidationErrors(errors: Sequence[dict]) -> list[ValidationIssue]:
    """Expose only structural diagnostics; body field names can be input too."""
    return [
        ValidationIssue(loc=["body"], msg="Invalid request body", type=error["type"])
        if error["loc"] and error["loc"][0] == "body"
        else ValidationIssue(loc=list(error["loc"]), msg=error["msg"], type=error["type"])
        for error in errors
    ]


@app.exception_handler(RequestValidationError)
async def requestValidationExceptionHandler(request: Request, exc: RequestValidationError):
    """
    설명: 요청 바디/파라미터 검증 실패를 표준 422 응답으로 변환
    처리 규칙: 검증 오류 detail에서 loc/msg/type 최소 필드만 노출
    반환값: status=422 표준 JSONResponse
    갱신일: 2026-02-28
    """
    content = errorResponse(
        message="요청 형식이 올바르지 않습니다",
        result=RequestValidationResult(
            path=request.url.path,
            detail=sanitizeValidationErrors(exc.errors()),
        ),
        code="VALID_422_REQUEST",
    )
    return errorJsonResponse(request, 422, content)


@app.exception_handler(StarletteHTTPException)
async def httpExceptionHandler(request: Request, exc: StarletteHTTPException):
    """
    설명: HTTPException을 통제된 공개 상태/코드/메시지로 변환하고 401 헤더 보강
    처리 규칙: 등록된 서비스 코드만 채택하고 임의 detail/내부 문자열은 상태 기본값으로 대체
    반환값: Allow/WWW-Authenticate/Retry-After를 보존한 표준 JSONResponse
    갱신일: 2026-12-12
    """
    statusCode = int(getattr(exc, "status_code", 500) or 500)
    if statusCode < 400:
        statusCode = 500
    code, message = publicStatusDefaults(statusCode)
    detail = getattr(exc, "detail", None)
    if isinstance(detail, dict):
        spec = SERVICE_ERROR_SPECS.get(detail.get("code") if isinstance(detail.get("code"), str) else "")
        if spec is not None and spec.statusCode == statusCode:
            code, message = spec.responseCode, spec.defaultMessage

    headers = dict(getattr(exc, "headers", None) or {})
    if statusCode == 401:
        headers.setdefault("WWW-Authenticate", "Bearer")
    content = errorResponse(message=message, result={"path": request.url.path}, code=code)
    return errorJsonResponse(request, statusCode, content, headers)
