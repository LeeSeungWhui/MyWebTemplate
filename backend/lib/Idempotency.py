"""Journal idempotent service writes and replay responses in PostgreSQL."""

import hashlib
import hmac
import json
import re
import time
from collections.abc import Awaitable, Callable
from contextlib import AsyncExitStack, nullcontext
from typing import Any

from lib import Database as DB
from lib.RuntimeState import RuntimeStateConfigurationError, requireRuntimeStateConfiguration
from lib.ServiceError import ServiceError

IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000
IDEMPOTENCY_KEY_PATTERN = re.compile(r"[A-Za-z0-9._:-]{8,120}")


def normalizeIdempotencyKey(rawValue: str | None) -> str | None:
    """Reject malformed idempotency keys before opening a transaction."""
    if rawValue is None:
        return None
    if not isinstance(rawValue, str) or not IDEMPOTENCY_KEY_PATTERN.fullmatch(rawValue.strip()):
        raise ServiceError("IDEMPOTENCY_422_INVALID_INPUT")
    return rawValue.strip()


def _json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def buildIdempotencyPayloadDigest(scopeType: str, payload: dict[str, Any], *, secret: bytes | None = None) -> str:
    """Use a keyed digest when the payload contains a password or other secret."""
    raw = f"{scopeType}:{_json(payload)}".encode("utf-8")
    if secret is None:
        return hashlib.sha256(raw).hexdigest()
    return hmac.new(secret, raw, hashlib.sha256).hexdigest()


async def runIdempotentWrite(
    scopeType: str,
    idempotencyKey: str | None,
    payload: dict[str, Any],
    write: Callable[[], Awaitable[dict[str, Any]]],
    *,
    sensitive: bool = False,
    dashboardScope: AsyncExitStack | None = None,
) -> dict[str, Any]:
    """Commit the business write and completed journal row together, or replay the winner.

    대시보드는 응답 직렬화 뒤에 서비스가 커밋한다. 만료 정리는 기존처럼 선점 트랜잭션 밖에서 끝낸다.
    """
    key = normalizeIdempotencyKey(idempotencyKey)
    if key is None:
        if dashboardScope is not None:
            await dashboardScope.enter_async_context(DB.requireManager().transaction())
        return await write()
    manager = DB.getManager()
    try:
        secret = requireRuntimeStateConfiguration(manager.dialectName if manager is not None else None)
    except RuntimeStateConfigurationError as error:
        raise ServiceError("IDEMPOTENCY_503_RUNTIME_CONFIG") from error
    if manager is None:
        raise ServiceError("DB_NOT_READY")
    digest = buildIdempotencyPayloadDigest(scopeType, payload, secret=secret if sensitive else None)
    nowMs = time.time_ns() // 1_000_000
    keyParams = {"scopeType": scopeType, "idempotencyKey": key}
    await manager.executeQuery("idempotency.deleteExpired", {"nowMs": nowMs})
    if dashboardScope is None:
        transaction = manager.transaction()
    else:
        await dashboardScope.enter_async_context(manager.transaction())
        transaction = nullcontext()
    async with transaction:
        claimed = await manager.fetchOneQuery("idempotency.claimEntry", {
            **keyParams, "payloadDigest": digest, "expiresAtMs": nowMs + IDEMPOTENCY_TTL_MS,
        })
        if claimed is None:
            stored = await manager.fetchOneQuery("idempotency.getEntry", keyParams)
            if stored is not None:
                if stored["payloadDigest"] != digest:
                    raise ServiceError("IDEMPOTENCY_409_PAYLOAD_MISMATCH")
                response = stored["responseJson"]
                if stored["statusCd"] == "done" and response is not None:
                    return json.loads(response)
            raise ServiceError("IDEMPOTENCY_409_IN_PROGRESS")
        result = await write()
        await manager.executeQuery("idempotency.completeEntry", {**keyParams, "responseJson": _json(result)})
        return result
