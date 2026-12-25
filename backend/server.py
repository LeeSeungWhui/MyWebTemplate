"""
파일명: backend/server.py
작성자: LSH
갱신일: 2026-12-25
설명: FastAPI 서버 기동, DB/CORS/라우터 전체 초기화 담당
"""

import importlib
import json
import os
import pkgutil
from collections.abc import Sequence
from configparser import ConfigParser
from contextlib import AsyncExitStack, asynccontextmanager
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

import router
from lib import Database as DB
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
)
from lib.OriginPolicy import getOriginPolicy
from lib.PasswordResetMail import configurePasswordResetMail
from lib.Project import runtimeProject
from lib.RequestContext import resetRequestId, setRequestId
from lib.RuntimeState import requireRuntimeStateConfiguration
from lib.ServiceError import INTERNAL_ERROR_CODE, ServiceError, buildServiceErrorResponse, httpErrorCode
from lib.UserAccessLog import IpGeoLookup

sqlObserver = None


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

originPolicy = getOriginPolicy()
app.add_middleware(
    CORSMiddleware,
    allow_origins=originPolicy.originList,
    allow_origin_regex=originPolicy.originRegex,
    allow_credentials=originPolicy.allowCredentials,
    allow_methods=["GET", "POST"],
    allow_headers=["*"]
)

# 요청 로그 및 request id 전파 미들웨어
app.add_middleware(RequestLogMiddleware)
app.add_middleware(SecurityHeadersMiddleware)

# 라우터 로딩
logger.info("router load start")

for _, moduleName, _ in pkgutil.iter_modules(router.__path__, router.__name__ + "."):
    module = importlib.import_module(moduleName)
    if hasattr(module, "router"):
        app.include_router(module.router)
logger.info("router load done")


@app.exception_handler(ServiceError)
async def serviceExceptionHandler(request: Request, exc: ServiceError):
    """설명: 의존성·라우터·서비스가 던진 오류 코드를 표준 오류 응답으로 변환. 갱신일: 2026-12-25"""
    return buildServiceErrorResponse(request, exc)


@app.exception_handler(Exception)
async def globalExceptionHandler(request: Request, exc: Exception):
    """
    설명: 처리되지 않은 예외를 상세 없이 HTTP_500_INTERNAL로 변환
    처리 규칙: 요청 미들웨어 바깥에서 실행되므로 요청 ID와 보안 헤더를 직접 붙인다
    갱신일: 2026-12-25
    """
    requestId = request.state.requestId
    logger.exception(json.dumps({
        "level": "ERROR",
        "msg": "unhandled_exception",
        "path": request.url.path,
        "requestId": requestId,
        "errorType": type(exc).__name__,
    }, ensure_ascii=False))
    context = setRequestId(requestId)
    try:
        response = buildServiceErrorResponse(request, ServiceError(
            INTERNAL_ERROR_CODE, headers={"X-Request-Id": requestId}, result={"path": request.url.path},
        ))
    finally:
        resetRequestId(context)
    return applyDefaultSecurityHeaders(response)


def sanitizeValidationErrors(errors: Sequence[dict]) -> list[dict[str, Any]]:
    """Expose only structural diagnostics; body field names can be input too."""
    return [
        {"loc": ["body"], "msg": "Invalid request body", "type": error["type"]}
        if error["loc"] and error["loc"][0] == "body"
        else {"loc": list(error["loc"]), "msg": error["msg"], "type": error["type"]}
        for error in errors
    ]


@app.exception_handler(RequestValidationError)
async def requestValidationExceptionHandler(request: Request, exc: RequestValidationError):
    """
    설명: 경로·쿼리·헤더 형식 오류를 VALID_422_REQUEST로 변환
    처리 규칙: 검증 오류 detail에서 loc/msg/type 최소 필드만 노출
    갱신일: 2026-12-25
    """
    result = {"path": request.url.path, "detail": sanitizeValidationErrors(exc.errors())}
    return buildServiceErrorResponse(request, ServiceError("VALID_422_REQUEST", result=result))


@app.exception_handler(StarletteHTTPException)
async def httpExceptionHandler(request: Request, exc: StarletteHTTPException):
    """
    설명: 프레임워크의 HTTP 오류를 공개 코드로 변환. detail은 응답에 쓰지 않는다
    처리 규칙: Allow 같은 프로토콜 헤더는 보존
    갱신일: 2026-12-25
    """
    return buildServiceErrorResponse(request, ServiceError(
        httpErrorCode(exc.status_code), headers=exc.headers, result={"path": request.url.path},
    ))
