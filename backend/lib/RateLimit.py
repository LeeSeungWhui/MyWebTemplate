"""Atomic PostgreSQL authentication rate limits shared by all API workers."""

import hashlib
import hmac
import os
import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from math import ceil

from fastapi import Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from lib import Database as DB
from lib.I18n import detectLocale, translate as i18nTranslate
from lib.RequestTrust import getTrustedForwardedIp, peerIp
from lib.Response import errorResponse
from lib.RuntimeState import RuntimeStateConfigurationError, requireRuntimeStateConfiguration
from lib.ServiceError import SERVICE_ERROR_SPECS, ServiceError

WINDOW = timedelta(seconds=60)
NAMESPACE_PATTERN = re.compile(r"[a-z0-9][a-z0-9._-]{0,47}")


class RateLimitExceeded(Exception):
    """Roll back all bucket reservations when any single bucket is full."""


@dataclass
class Reservation:
    """One request's reserved slots, tied to each exact window generation."""

    manager: DB.DatabaseManager
    slots: tuple[tuple[str, datetime], ...]


def parseRateLimitLimit(defaultValue: int = 5) -> int:
    """Read the per-minute authentication limit from the established setting."""
    try:
        value = int(os.getenv("AUTH_RATE_LIMIT", str(defaultValue)))
    except ValueError:
        return defaultValue
    return min(value, 2_147_483_647) if value > 0 else defaultValue


def _keys(request: Request, username: str | None, namespace: str, secret: bytes) -> list[str]:
    if not NAMESPACE_PATTERN.fullmatch(namespace):
        raise ValueError("invalid rate-limit namespace")
    clientIp = getattr(request.state, "trustedClientIp", None) or getTrustedForwardedIp(request) or peerIp(request) or "unknown"
    keys = [hmac.new(secret, f"{namespace}\0ip\0{clientIp}".encode(), hashlib.sha256).hexdigest()]
    if username:
        keys.append(hmac.new(secret, f"{namespace}\0user\0{username}".encode(), hashlib.sha256).hexdigest())
    return sorted(keys)


def _unavailable(code: str = "AUTH_503_DB_NOT_READY") -> JSONResponse:
    error = SERVICE_ERROR_SPECS[code]
    return JSONResponse(
        status_code=error.statusCode, content=errorResponse(message=error.defaultMessage, code=error.responseCode),
        headers={"Cache-Control": "no-store"},
    )


async def reserveRateLimit(
    request: Request, username: str | None = None, *, namespace: str,
) -> tuple[JSONResponse | None, Reservation | None]:
    """Commit all IP/account slots together, or return a denial without partial writes."""
    manager = DB.getManager()
    try:
        secret = requireRuntimeStateConfiguration(manager.dialectName if manager is not None else None)
    except RuntimeStateConfigurationError:
        return _unavailable("AUTH_503_RUNTIME_CONFIG"), None
    if manager is None:
        return _unavailable(), None
    try:
        keys = _keys(request, username, namespace, secret)
        now = await manager.fetchOneQuery("runtimeState.now")
        if now is None:
            return _unavailable(), None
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
                    raise RateLimitExceeded(max(1, ceil((blockedExpireDt - nowDt).total_seconds())))
                slots.append((bucketId, row["windowStartDt"]))
        return None, Reservation(manager, tuple(slots))
    except RateLimitExceeded as error:
        return JSONResponse(
            status_code=429,
            content=errorResponse(
                message=i18nTranslate("error.too_many_requests", "요청이 너무 많습니다", detectLocale(request)),
                code="AUTH_429_RATE_LIMIT",
            ),
            headers={"Retry-After": str(error.args[0]), "Cache-Control": "no-store"},
        ), None
    except (ServiceError, SQLAlchemyError):
        return _unavailable(), None


async def checkRateLimit(request: Request, username: str | None = None, *, namespace: str) -> JSONResponse | None:
    """Consume a request-counted limit without refunding the admitted attempt."""
    denied, _ = await reserveRateLimit(request, username, namespace=namespace)
    return denied


async def finalizeRateLimitReservation(reservation: Reservation | None, *, keep: bool) -> None:
    """Refund the reserved slots, without changing a newer window or refunding twice."""
    if reservation is None or not reservation.slots:
        return
    slots, reservation.slots = reservation.slots, ()
    if keep:
        return
    try:
        async with reservation.manager.transaction():
            for bucketId, windowStartDt in slots:
                await reservation.manager.executeQuery(
                    "runtimeState.releaseRateLimit", {"bucketId": bucketId, "windowStartDt": windowStartDt},
                )
    except (ServiceError, SQLAlchemyError) as error:
        raise ServiceError("AUTH_503_DB_NOT_READY") from error
