"""
파일명: backend/lib/Middleware.py
작성자: LSH
갱신일: 2026-12-25
설명: 요청 ID 전파, 보안 헤더, 구조화한 접근 로그 미들웨어
"""

import asyncio
import json
import ipaddress
import os
import time
import uuid
from configparser import Error as ConfigError
from typing import TypedDict, Unpack

from fastapi import Request
from starlette.responses import Response as StarletteResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from lib.Logger import logger
from .Masking import maskUserIdentifierForLog
from .Database import getSqlCount, resetSqlCount
from .Config import getConfig
from .RequestContext import resetRequestId, setRequestId
from .RequestTrust import REQUEST_ID_PATTERN, peerIp, resolveRequestClientIp
from .ServiceError import ServiceError, buildServiceErrorResponse
from .UserAccessLog import IpGeoLookup, writeUserAccessLog

SECURITY_RESPONSE_HEADERS = (
    ("X-Content-Type-Options", "nosniff"),
    ("Referrer-Policy", "same-origin"),
    ("Permissions-Policy", "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()"),
    ("X-Frame-Options", "DENY"),
)

DEFAULT_ACCESS_LOG_PENDING_TASK_CAP = 100
_pendingAccessLogTasks: set[asyncio.Task[None]] = set()


class AccessLogFields(TypedDict):
    """설명: 접근 로그 한 건에 저장할 요청 정보. 갱신일: 2026-12-25"""
    username: str
    requestId: str
    method: str
    path: str
    statusCode: int
    latencyMs: int
    sqlCount: int
    clientIp: str | None


def resolveRequestId(rawRequestId: object) -> str:
    """설명: 표준 UUIDv4 요청 ID만 그대로 쓰고, 나머지는 새로 발급. 갱신일: 2026-12-25"""
    if isinstance(rawRequestId, str) and REQUEST_ID_PATTERN.fullmatch(rawRequestId):
        return rawRequestId
    return str(uuid.uuid4())


def getAccessLogPendingTaskCap() -> int:
    """설명: 동시에 대기할 수 있는 접근 로그 작업 수. 잘못된 설정은 기본값을 쓴다. 갱신일: 2026-12-25"""
    return parsePositiveInt(os.getenv("ACCESS_LOG_PENDING_TASK_CAP")) or DEFAULT_ACCESS_LOG_PENDING_TASK_CAP


def _finishAccessLogTask(task: asyncio.Task[None]) -> None:
    """설명: 끝난 접근 로그 작업을 목록에서 빼고, 실패했으면 오류 종류만 기록. 갱신일: 2026-12-25"""
    if task not in _pendingAccessLogTasks:
        return
    _pendingAccessLogTasks.discard(task)
    if task.cancelled():
        return
    try:
        failure = task.exception()
    except asyncio.CancelledError:
        return
    if failure is not None:
        logger.error(
            json.dumps(
                {
                    "level": "ERROR",
                    "msg": "user_access_log_task_failed",
                    "errorType": type(failure).__name__,
                },
                ensure_ascii=False,
            )
        )


def scheduleUserAccessLog(ipGeoLookup: IpGeoLookup, **kwargs: Unpack[AccessLogFields]) -> bool:
    """
    설명: 접근 로그 저장을 백그라운드 작업으로 등록하고 완료까지 참조를 보관
    실패 동작: 대기 상한을 넘거나 작업을 만들 수 없으면 로그만 남기고 False. 응답은 막지 않는다
    갱신일: 2026-12-25
    """
    cap = getAccessLogPendingTaskCap()
    if len(_pendingAccessLogTasks) >= cap:
        logger.warning(
            json.dumps(
                {
                    "level": "WARNING",
                    "msg": "user_access_log_task_dropped",
                    "pending": len(_pendingAccessLogTasks),
                    "pendingCap": cap,
                    "requestId": kwargs.get("requestId"),
                },
                ensure_ascii=False,
            )
        )
        return False
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError as failure:
        logger.error(
            json.dumps(
                {
                    "level": "ERROR",
                    "msg": "user_access_log_task_create_failed",
                    "errorType": type(failure).__name__,
                    "requestId": kwargs.get("requestId"),
                },
                ensure_ascii=False,
            )
        )
        return False
    task = loop.create_task(writeUserAccessLog(ipGeoLookup=ipGeoLookup, **kwargs))
    _pendingAccessLogTasks.add(task)
    task.add_done_callback(_finishAccessLogTask)
    return True


async def drainUserAccessLogTasks(timeout: float = 5.0) -> None:
    """설명: 종료할 때 남은 접근 로그 작업을 기다리고, 제한 시간이 지나면 취소. 갱신일: 2026-12-25"""
    pending = set(_pendingAccessLogTasks)
    if not pending:
        return
    done, stillPending = await asyncio.wait(pending, timeout=max(0.0, timeout))
    if stillPending:
        logger.warning(
            json.dumps(
                {
                    "level": "WARNING",
                    "msg": "user_access_log_task_drain_timeout",
                    "pending": len(stillPending),
                },
                ensure_ascii=False,
            )
        )
        for task in stillPending:
            task.cancel()
        await asyncio.gather(*stillPending, return_exceptions=True)
    for task in done:
        _finishAccessLogTask(task)


def parsePositiveInt(rawValue: object) -> int | None:
    """설명: 양의 정수로 해석. 그 밖의 값은 None. 갱신일: 2026-12-25"""
    if rawValue is None:
        return None
    try:
        value = int(str(rawValue).strip())
        if value <= 0:
            return None
        return value
    except ValueError:
        return None


def getSqlWarnThresholdFromConfig() -> int | None:
    """설명: config.ini에서 처음 찾은 SQL 경고 임계치. 설정을 읽을 수 없거나 값이 없으면 None. 갱신일: 2026-12-25"""
    try:
        config = getConfig()
    except (OSError, ConfigError) as exc:
        logger.warning(json.dumps({"event": "sql_warn.config_unavailable", "errorType": type(exc).__name__}))
        return None

    for sectionName in ("OBSERVABILITY", "SERVER", "DATABASE"):
        rawValue = config.get(sectionName, "sql_warn_threshold", fallback=None)
        parsed = parsePositiveInt(rawValue)
        if parsed is not None:
            return parsed
    return None


def getSqlWarnThreshold() -> int:
    """
    설명: 요청당 SQL 경고 임계치(환경변수 SQL_WARN_THRESHOLD) 조회
    처리 규칙: env 우선, 없으면 config, 둘 다 없으면 기본값 30을 사용
    갱신일: 2026-02-22
    """
    envThreshold = parsePositiveInt(os.getenv("SQL_WARN_THRESHOLD"))
    if envThreshold is not None:
        return envThreshold
    configThreshold = getSqlWarnThresholdFromConfig()
    if configThreshold is not None:
        return configThreshold
    return 30


def resolveClientIp(request: Request) -> str | None:
    """설명: 라우팅 전에 확정한 클라이언트 주소. 아직 없으면 연결 상대의 주소. 갱신일: 2026-12-25"""
    return getattr(request.state, "trustedClientIp", None) or peerIp(request)


def resolveAuthUsername(request: Request) -> str | None:
    """설명: 인증 의존성이 기록한 사용자 식별자. 없거나 공백이면 None. 갱신일: 2026-12-25"""
    raw = getattr(request.state, "authUsername", None)
    if isinstance(raw, str) and raw.strip():
        return raw
    return None


def maskClientIpForLog(clientIp: str | None) -> str | None:
    """
    설명: 로그 출력용 클라이언트 IP 마스킹
    처리 규칙: IPv4는 마지막 octet을 `*`, IPv6는 앞 4블록만 남기고 나머지는 `*`로 마스킹
    갱신일: 2026-02-22
    """
    value = (clientIp or "").strip()
    if not value:
        return None
    try:
        parsedIp = ipaddress.ip_address(value)
    except Exception:
        return "***"
    if isinstance(parsedIp, ipaddress.IPv4Address):
        octets = value.split(".")
        if len(octets) == 4:
            return f"{octets[0]}.{octets[1]}.{octets[2]}.*"
        return "***"
    hextets = parsedIp.exploded.split(":")
    return ":".join(hextets[:4] + ["*"])


def applyDefaultSecurityHeaders(response: StarletteResponse) -> StarletteResponse:
    """
    설명: 응답에 공통 보안 헤더 기본값을 추가
    처리 규칙: 기존 헤더가 이미 있으면 존중하고, Cache-Control 등 기존 캐시 정책은 변경하지 않음
    반환값: 보안 헤더가 반영된 동일 response 객체
    갱신일: 2026-06-24
    """
    headers = response.headers
    for headerName, headerValue in SECURITY_RESPONSE_HEADERS:
        headers.setdefault(headerName, headerValue)
    return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """설명: 모든 HTTP 응답에 기본 보안 헤더를 붙이는 미들웨어. 갱신일: 2026-12-25"""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> StarletteResponse:
        """설명: 다음 처리의 응답에 보안 헤더 기본값을 추가. 갱신일: 2026-12-25"""
        response = await call_next(request)
        return applyDefaultSecurityHeaders(response)


class RequestLogMiddleware:
    """설명: 요청 ID와 클라이언트 주소를 확정하고 접근 로그를 남기는 미들웨어. 갱신일: 2026-12-25"""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """
        설명: 요청 ID와 클라이언트 주소를 정하고, 요청이 끝나면 접근 로그를 한 줄 기록
        실패 동작: 클라이언트 주소나 내부 Hop을 신뢰할 수 없으면 라우팅하지 않고 오류를 응답
        부작용: 응답에 X-Request-Id를 붙이고, 인증된 요청은 T_USER_LOG 저장 작업을 등록
        갱신일: 2026-12-25
        """
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request = Request(scope, receive=receive)
        started = time.perf_counter()
        reqId = resolveRequestId(request.headers.get("X-Request-Id"))
        scope["requestId"] = reqId
        scope.setdefault("state", {})["requestId"] = reqId
        token = setRequestId(reqId)
        resetSqlCount()
        statusCode = 500

        async def sendWithRequestId(message: Message) -> None:
            nonlocal statusCode
            if message["type"] == "http.response.start":
                statusCode = int(message["status"])
                headers = list(message.get("headers", []))
                headers = [(name, value) for name, value in headers if name.lower() != b"x-request-id"]
                headers.append((b"x-request-id", reqId.encode("ascii")))
                message = {**message, "headers": headers}
            await send(message)

        try:
            try:
                request.state.trustedClientIp = await resolveRequestClientIp(request)
            except ServiceError as error:
                await buildServiceErrorResponse(request, error)(scope, receive, sendWithRequestId)
            else:
                await self.app(scope, receive, sendWithRequestId)
        except Exception:
            statusCode = 500
            raise
        finally:
            try:
                elapsedMs = int((time.perf_counter() - started) * 1000)
                sqlCount = getSqlCount()
                username = resolveAuthUsername(request)
                clientIp = resolveClientIp(request)
                maskedUsername = maskUserIdentifierForLog(username)
                maskedClientIp = maskClientIpForLog(clientIp)
                logObj = {
                    "ts": int(time.time() * 1000),
                    "level": "INFO",
                    "requestId": reqId,
                    "method": request.method,
                    "path": request.url.path,
                    "status": statusCode,
                    "latency_ms": elapsedMs,
                    "sql_count": sqlCount,
                    "is_authenticated": bool(username),
                    "msg": "access",
                }
                if maskedUsername:
                    logObj["usernameMasked"] = maskedUsername
                if maskedClientIp:
                    logObj["clientIpMasked"] = maskedClientIp

                logger.info(json.dumps(logObj, ensure_ascii=False))
                threshold = getSqlWarnThreshold()
                if sqlCount >= threshold:
                    warnObj = {
                        "ts": int(time.time() * 1000),
                        "level": "WARNING",
                        "requestId": reqId,
                        "path": request.url.path,
                        "method": request.method,
                        "status": statusCode,
                        "sql_count": sqlCount,
                        "sql_warn_threshold": threshold,
                        "msg": "sql_count_high",
                    }
                    logger.warning(json.dumps(warnObj, ensure_ascii=False))
                if username:
                    scheduleUserAccessLog(
                        ipGeoLookup=request.app.state.ipGeoLookup,
                        username=username,
                        requestId=reqId,
                        method=request.method,
                        path=request.url.path,
                        statusCode=statusCode,
                        latencyMs=elapsedMs,
                        sqlCount=sqlCount,
                        clientIp=clientIp,
                    )
            finally:
                resetRequestId(token)
                resetSqlCount()
