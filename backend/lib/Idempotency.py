"""
파일명: backend/lib/Idempotency.py
작성자: LSH
갱신일: 2026-12-25
설명: 쓰기를 한 번만 실행하고 같은 요청에는 저장한 결과를 재생하는 PostgreSQL 멱등 원장
"""

import hashlib
import hmac
import json
import re
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta, timezone
from typing import Any

from lib import Database as DB
from lib.RuntimeState import RuntimeStateConfigurationError, requireRuntimeStateConfiguration
from lib.ServiceError import ServiceError
from lib.Transaction import transaction

IDEMPOTENCY_TTL = timedelta(hours=24)
IDEMPOTENCY_KEY_PATTERN = re.compile(r"[A-Za-z0-9._:-]{8,120}")


def normalizeIdempotencyKey(rawValue: str | None) -> str | None:
    """설명: 멱등성 키의 앞뒤 공백을 제거하고 형식을 검사. 잘못된 키는 트랜잭션을 열기 전에 IDEMPOTENCY_422_INVALID_INPUT. 갱신일: 2026-12-25"""
    if rawValue is None:
        return None
    if not isinstance(rawValue, str) or not IDEMPOTENCY_KEY_PATTERN.fullmatch(rawValue.strip()):
        raise ServiceError("IDEMPOTENCY_422_INVALID_INPUT")
    return rawValue.strip()


def _json(payload: dict[str, Any]) -> str:
    """설명: 키 순서와 관계없이 같은 값이면 같은 문자열이 되는 JSON 직렬화. 갱신일: 2026-12-25"""
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def buildIdempotencyPayloadDigest(scopeId: str, payload: dict[str, Any], *, secret: bytes | None = None) -> str:
    """설명: 같은 키로 온 두 요청의 본문이 같은지 비교할 다이제스트. 비밀번호가 든 본문은 secret으로 HMAC을 만든다. 갱신일: 2026-12-25"""
    raw = f"{scopeId}:{_json(payload)}".encode("utf-8")
    if secret is None:
        return hashlib.sha256(raw).hexdigest()
    return hmac.new(secret, raw, hashlib.sha256).hexdigest()


async def runIdempotentWrite(
    scopeId: str,
    key: str | None,
    payload: dict[str, Any],
    write: Callable[[], Awaitable[dict[str, Any]]],
    *,
    accept: Callable[[dict[str, Any]], None],
    sensitive: bool = False,
) -> dict[str, Any]:
    """
    설명: 업무 쓰기와 완료 원장을 한 트랜잭션으로 커밋하거나, 먼저 끝난 같은 요청의 결과를 재생
    처리 규칙: 트랜잭션은 이 함수가 연다. write는 그 안에서 실행되므로 따로 열지 않는다.
              만료 원장 정리는 선점보다 먼저 따로 커밋해 업무가 롤백되어도 되살아나지 않는다
    실패 동작: accept는 새 결과와 재생 결과를 모두 커밋 전에 검사하고, 예외를 던지면 업무와 원장을 함께 롤백
    갱신일: 2026-12-25
    """
    idempotencyKey = normalizeIdempotencyKey(key)
    if idempotencyKey is None:
        return await _writeOnce(write, accept)
    manager = DB.requireManager()
    try:
        secret = requireRuntimeStateConfiguration()
    except RuntimeStateConfigurationError as error:
        raise ServiceError("IDEMPOTENCY_503_RUNTIME_CONFIG") from error
    digest = buildIdempotencyPayloadDigest(scopeId, payload, secret=secret if sensitive else None)
    nowDt = datetime.now(timezone.utc)
    await manager.executeQuery("idempotency.deleteExpired", {"nowDt": nowDt})
    entry = {
        "scopeId": scopeId, "idempotencyId": idempotencyKey,
        "payloadDigestTxt": digest, "expireDt": nowDt + IDEMPOTENCY_TTL,
    }
    return await _claimAndWrite(entry, write, accept)


@transaction()
async def _writeOnce(
    write: Callable[[], Awaitable[dict[str, Any]]], accept: Callable[[dict[str, Any]], None],
) -> dict[str, Any]:
    """설명: 멱등성 키가 없는 쓰기도 커밋 전에 같은 검사를 거친다. 갱신일: 2026-12-25"""
    result = await write()
    accept(result)
    return result


@transaction()
async def _claimAndWrite(
    entry: dict[str, Any], write: Callable[[], Awaitable[dict[str, Any]]], accept: Callable[[dict[str, Any]], None],
) -> dict[str, Any]:
    """
    설명: 원장 행을 선점하면 업무를 쓰고, 선점하지 못하면 끝난 결과를 재생
    실패 동작: 본문이 다른 재사용과 아직 끝나지 않은 요청은 각각 409
    갱신일: 2026-12-25
    """
    manager = DB.requireManager()
    keyParams = {"scopeId": entry["scopeId"], "idempotencyId": entry["idempotencyId"]}
    if await manager.fetchOneQuery("idempotency.claimEntry", entry) is None:
        stored = await manager.fetchOneQuery("idempotency.getEntry", keyParams)
        if stored is not None and stored["payloadDigestTxt"] != entry["payloadDigestTxt"]:
            raise ServiceError("IDEMPOTENCY_409_PAYLOAD_MISMATCH")
        if stored is None or stored["requestSt"] != "done" or stored["responseJson"] is None:
            raise ServiceError("IDEMPOTENCY_409_IN_PROGRESS")
        result = json.loads(stored["responseJson"])
        accept(result)
        return result
    result = await write()
    accept(result)
    await manager.executeQuery("idempotency.completeEntry", {**keyParams, "responseJson": _json(result)})
    return result
