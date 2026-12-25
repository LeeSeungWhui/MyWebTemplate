"""
파일명: backend/lib/RateLimit.py
작성자: LSH
갱신일: 2026-12-25
설명: 모든 API 워커가 함께 쓰는 PostgreSQL 인증 요청 한도
"""

import hashlib
import hmac
import os
import re
from collections.abc import AsyncGenerator, Collection
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from math import ceil

from fastapi import Request
from sqlalchemy.exc import SQLAlchemyError

from lib import Database as DB
from lib.Logger import logger
from lib.RequestTrust import getTrustedForwardedIp, peerIp
from lib.RuntimeState import RuntimeStateConfigurationError, requireRuntimeStateConfiguration
from lib.ServiceError import ServiceError

WINDOW = timedelta(seconds=60)
NAMESPACE_PATTERN = re.compile(r"[a-z0-9][a-z0-9._-]{0,47}")


def parseRateLimitLimit(defaultValue: int = 5) -> int:
    """설명: AUTH_RATE_LIMIT로 정한 허용 횟수. 잘못된 값은 defaultValue. 갱신일: 2026-12-25"""
    try:
        value = int(os.getenv("AUTH_RATE_LIMIT", str(defaultValue)))
    except ValueError:
        return defaultValue
    return min(value, 2_147_483_647) if value > 0 else defaultValue


def _keys(request: Request, username: str | None, namespace: str, secret: bytes) -> list[str]:
    """설명: IP와 계정을 원문 대신 저장할 HMAC 버킷 이름으로 변환. 행을 항상 같은 순서로 잠그도록 정렬한다. 갱신일: 2026-12-25"""
    if not NAMESPACE_PATTERN.fullmatch(namespace):
        raise ValueError("invalid rate-limit namespace")
    clientIp = getattr(request.state, "trustedClientIp", None) or getTrustedForwardedIp(request) or peerIp(request) or "unknown"
    keys = [hmac.new(secret, f"{namespace}\0ip\0{clientIp}".encode(), hashlib.sha256).hexdigest()]
    if username:
        keys.append(hmac.new(secret, f"{namespace}\0user\0{username}".encode(), hashlib.sha256).hexdigest())
    return sorted(keys)


async def consumeRateLimit(
    request: Request, username: str | None, namespace: str,
) -> tuple[tuple[str, datetime], ...]:
    """
    설명: IP와 계정 한도를 한 트랜잭션에서 함께 차감
    실패 동작: 하나라도 한도를 넘으면 모두 롤백하고 Retry-After를 담은 429. 설정 오류와 DB 장애는 503
    반환값: 차감한 버킷과 창 시작 시각. 정확히 그 창만 환불하는 데 쓴다
    갱신일: 2026-12-25
    """
    manager = DB.requireManager()
    try:
        secret = requireRuntimeStateConfiguration()
    except RuntimeStateConfigurationError as error:
        raise ServiceError("AUTH_503_RUNTIME_CONFIG") from error
    keys = _keys(request, username, namespace, secret)
    now = await manager.fetchOneQuery("runtimeState.now")
    if now is None:
        raise ServiceError("DB_503_NOT_READY")
    nowDt = now["nowDt"]
    expireDt = nowDt + WINDOW
    await manager.executeQuery("runtimeState.pruneRateLimits", {"nowDt": nowDt})
    slots = []
    hitLimitCnt = parseRateLimitLimit()
    blockExpireDt = expireDt if hitLimitCnt == 1 else None
    async with manager.transaction():
        for bucketId in keys:
            row = await manager.fetchOneQuery("runtimeState.reserveRateLimit", {
                "bucketId": bucketId, "nowDt": nowDt, "expireDt": expireDt,
                "blockExpireDt": blockExpireDt, "hitLimitCnt": hitLimitCnt,
            })
            if row is None:
                expiry = await manager.fetchOneQuery("runtimeState.rateLimitExpiry", {"bucketId": bucketId})
                blockedExpireDt = expiry["expireDt"] if expiry else expireDt
                retryAfterSec = max(1, ceil((blockedExpireDt - nowDt).total_seconds()))
                raise ServiceError("AUTH_429_RATE_LIMIT", headers={"Retry-After": str(retryAfterSec)})
            slots.append((bucketId, row["windowStartDt"]))
    return tuple(slots)


async def refundRateLimit(slots: tuple[tuple[str, datetime], ...]) -> None:
    """설명: 차감한 창이 그대로일 때만 되돌림. 새 창의 횟수는 바꾸지 않는다. 갱신일: 2026-12-25"""
    manager = DB.requireManager()
    async with manager.transaction():
        for bucketId, windowStartDt in slots:
            await manager.executeQuery(
                "runtimeState.releaseRateLimit", {"bucketId": bucketId, "windowStartDt": windowStartDt},
            )


@asynccontextmanager
async def reserveRateLimit(
    request: Request, username: str | None, namespace: str, *, keepCodeList: Collection[str] = (),
) -> AsyncGenerator[None]:
    """
    설명: 본문을 실행하는 동안 한도를 예약하고, 자격 증명 실패만 횟수로 남김
    처리 규칙: 본문이 keepCodeList의 ServiceError로 끝나면 유지. 성공과 그 밖의 실패는 환불
    실패 동작: 환불이 DB 장애로 실패하면 로그만 남긴다. 차감은 창이 끝날 때 사라지고 본문 결과는 바뀌지 않는다
    갱신일: 2026-12-25
    """
    slots = await consumeRateLimit(request, username, namespace)
    keep = False
    try:
        yield
    except ServiceError as error:
        keep = error.code in keepCodeList
        raise
    finally:
        if not keep:
            try:
                await refundRateLimit(slots)
            except (ServiceError, SQLAlchemyError) as error:
                logger.error("rate limit refund failed: namespace=%s error=%s", namespace, type(error).__name__)
