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
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import URL
from starlette.exceptions import HTTPException as StarletteHTTPException

import router
from db.target import configuredDatabaseUrl
from lib import Database as DB
from lib.Auth import configureAuth
from lib.Config import (
    getConfig,
    getDatabasePoolSettings,
    getOpenApiServers,
    getQueryDir,
    isApiDocsEnabled,
    resolveRuntimeMode,
)
from lib.Database import DatabaseManager
from lib.Logger import configureLogger, logger
from lib.Middleware import (
    RequestLogMiddleware,
    SecurityHeadersMiddleware,
    applyDefaultSecurityHeaders,
    drainUserAccessLogTasks,
)
from lib.OriginPolicy import getOriginPolicy
from lib.PasswordResetMail import configurePasswordResetMail
from lib.Project import runtimeProject
from lib.QueryRegistry import loadQueries
from lib.QueryWatcher import QueryWatcher
from lib.RequestContext import resetRequestId, setRequestId
from lib.RuntimeState import requireRuntimeStateConfiguration
from lib.ServiceError import INTERNAL_ERROR_CODE, ServiceError, buildServiceErrorResponse, httpErrorCode
from lib.UserAccessLog import IpGeoLookup

queryWatcher: QueryWatcher | None = None


async def onShutdown():
    """
    설명: 애플리케이션 종료 시 DB 연결과 쿼리 워처 리소스 정리
    처리 규칙: 기본 DB 풀을 닫고 쿼리 감시 스레드가 끝날 때까지 대기
    부작용: 전역 DB 커넥션과 파일 감시 스레드를 해제
    갱신일: 2026-02-24
    """
    global queryWatcher

    await DB.closeManager()

    if queryWatcher is not None:
        try:
            queryWatcher.close()
        except Exception:
            logger.exception("query watcher close failed during shutdown")
        queryWatcher = None

# ---------------------------------------------------------------------------
# 스타트업 작업
# ---------------------------------------------------------------------------


async def onStartup(config: ConfigParser, dbUrl: URL) -> None:
    """설명: 기본 DB, 쿼리 등록부, 인증과 메일 설정을 순서대로 준비. DB 연결 실패는 readiness가 알린다. 갱신일: 2026-12-25"""
    logger.info("database connect start")
    global queryWatcher

    manager = DatabaseManager(dbUrl, poolSettings=getDatabasePoolSettings(config, "DATABASE"))
    try:
        await DB.startManager(manager)
        logger.info("database connected")
    except Exception as exc:
        logger.error(f"database connect failed: {type(exc).__name__}")

    try:
        watch = config.getboolean("DATABASE", "query_watch", fallback=True)
        debounceMs = config.getint("DATABASE", "query_watch_debounce_ms", fallback=150)
    except ValueError:
        raise RuntimeError("Invalid DATABASE query watcher settings.") from None
    queryDir = getQueryDir(config)
    loadQueries(queryDir)
    if watch:
        queryWatcher = QueryWatcher(queryDir, debounceMs)
        queryWatcher.start()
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
    """설명: 연결 전에 DB 대상과 비밀값을 검사하고, 기동에 실패해도 의존 순서대로 정리. 갱신일: 2026-12-25"""
    configureLogger()
    runtimeConfig = getConfig()
    dbUrl = configuredDatabaseUrl(runtimeConfig["DATABASE"])
    if resolveRuntimeMode(runtimeConfig) == "PROD":
        requireRuntimeStateConfiguration()
    ipGeoLookup = IpGeoLookup()
    application.state.ipGeoLookup = ipGeoLookup
    async with AsyncExitStack() as cleanup:
        cleanup.push_async_callback(onShutdown)
        cleanup.push_async_callback(ipGeoLookup.close)
        cleanup.push_async_callback(drainUserAccessLogTasks)
        await onStartup(runtimeConfig, dbUrl)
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
for _, moduleName, _ in pkgutil.iter_modules(router.__path__, router.__name__ + "."):
    module = importlib.import_module(moduleName)
    if hasattr(module, "router"):
        app.include_router(module.router)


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
