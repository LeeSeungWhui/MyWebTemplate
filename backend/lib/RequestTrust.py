"""
파일명: backend/lib/RequestTrust.py
작성자: LSH
갱신일: 2026-12-25
설명: 내부 Hop 서명 검증과 신뢰할 수 있는 클라이언트 주소 판정
"""

import base64
import hashlib
import hmac
import ipaddress
import json
import os
import re
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import lru_cache

from fastapi import Request

from lib import Database as DB
from lib.RuntimeState import RuntimeStateConfigurationError
from lib.ServiceError import ServiceError

HOP_HEADERS = (
    "x-myweb-client-ip", "x-myweb-hop-kid", "x-myweb-hop-ts", "x-myweb-hop-nonce", "x-myweb-hop-sig",
)
LOOPBACK_PEERS = frozenset({"127.0.0.1", "::1"})
REQUEST_ID_PATTERN = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
KID_PATTERN = re.compile(r"[A-Za-z0-9._-]{1,64}")
B64URL_PATTERN = re.compile(r"[A-Za-z0-9_-]+")


@dataclass(frozen=True)
class RequestHop:
    """설명: 서명 검증을 마쳤지만 nonce는 아직 소비하지 않은 내부 Hop. 갱신일: 2026-12-25"""

    clientIp: str
    keyId: str
    nonceId: str
    verifyDt: datetime


def canonicalIp(value: str | None) -> str | None:
    """설명: 주소를 IPv4나 RFC 5952 IPv6 표기 하나로 통일. IPv4로 매핑된 IPv6는 IPv4로 바꾸고, 주소가 아니면 None. 갱신일: 2026-12-25"""
    if not value or "%" in value:
        return None
    try:
        ip = ipaddress.ip_address(value.strip())
    except ValueError:
        return None
    return str(ip.ipv4_mapped or ip) if isinstance(ip, ipaddress.IPv6Address) else str(ip)


def peerIp(request: Request) -> str | None:
    """설명: 실제 연결 상대의 주소. 요청 헤더는 보지 않는다. 갱신일: 2026-12-25"""
    return canonicalIp(request.client.host if request.client else None)


def hasReservedHopHeaders(request: Request) -> bool:
    """설명: 내부 Hop 전용 헤더가 하나라도 있는지 확인. 있으면 서명 검증을 건너뛸 수 없다. 갱신일: 2026-12-25"""
    return any(name.lower().startswith(b"x-myweb-") for name, _ in request.scope["headers"])


def isTrustedProxyRequest(request: Request) -> bool:
    """설명: 전달 헤더를 믿어도 되는 요청인지 확인. 명시적으로 허용한 루프백 프록시만 해당. 갱신일: 2026-12-25"""
    return os.getenv("MYWEB_TRUST_LOOPBACK_PROXY") == "1" and peerIp(request) in LOOPBACK_PEERS


def getTrustedForwardedIp(request: Request) -> str | None:
    """
    설명: 신뢰 프록시가 전달한 클라이언트 주소
    처리 규칙: X-Real-IP 하나를 우선하고, 없으면 X-Forwarded-For에서 루프백이 아닌 가장 오른쪽 주소
    반환값: 신뢰할 수 없는 연결이거나 형식이 깨졌으면 None
    갱신일: 2026-12-25
    """
    trustedProxy = isTrustedProxyRequest(request)
    if hasReservedHopHeaders(request) or not trustedProxy:
        return None
    realIp = request.headers.getlist("x-real-ip")
    if realIp:
        return canonicalIp(realIp[0]) if len(realIp) == 1 else None
    forwarded = request.headers.getlist("x-forwarded-for")
    if len(forwarded) != 1:
        return None
    chain = [canonicalIp(value) for value in forwarded[0].split(",")]
    if None in chain:
        return None
    return next((ip for ip in reversed(chain) if ip not in LOOPBACK_PEERS), None)


def canonicalHop(aud: str, method: str, target: str, clientIp: str, requestId: str, ts: int, nonce: str) -> str:
    """설명: BFF와 똑같이 만드는 Hop v1 서명 원문. 바꾸면 계약 벡터와 BFF도 함께 고친다. 갱신일: 2026-12-25"""
    return "\n".join(("v1", aud, method.upper(), target, clientIp, requestId, str(ts), nonce))


def hopSignature(key: bytes, canonical: str) -> str:
    """설명: HMAC-SHA256을 패딩 없는 base64url로 인코딩. 갱신일: 2026-12-25"""
    mac = hmac.digest(key, canonical.encode("utf-8"), hashlib.sha256)
    return base64.urlsafe_b64encode(mac).decode("ascii").rstrip("=")


def decodeHopKey(value: object) -> bytes | None:
    """설명: 패딩 없는 표준 base64url로 적은 32바이트 이상의 비밀 키를 해석. 그 밖에는 None. 갱신일: 2026-12-25"""
    if not isinstance(value, str) or not B64URL_PATTERN.fullmatch(value):
        return None
    try:
        key = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    except ValueError:
        return None
    if len(key) < 32 or base64.urlsafe_b64encode(key).decode("ascii").rstrip("=") != value:
        return None
    return key


def _parseHopKeySet(rawKeys: str) -> dict[str, object] | None:
    """설명: 키셋 JSON을 해석. JSON 객체가 아니면 None. 갱신일: 2026-12-25"""
    try:
        keys = json.loads(rawKeys)
    except (ValueError, RecursionError):
        return None
    return keys if isinstance(keys, dict) else None


@lru_cache(maxsize=1)
def _validatedHopKeyring(activeKid: str, rawKeys: str | None, singleKey: str | None) -> Mapping[str, bytes]:
    """설명: 활성 키를 포함한 모든 키를 검사하고 정상 결과를 재사용. 문제가 있으면 RuntimeStateConfigurationError. 갱신일: 2026-12-25"""
    if not KID_PATTERN.fullmatch(activeKid):
        raise RuntimeStateConfigurationError("invalid MYWEB_INTERNAL_HOP_KID")
    entries = {activeKid: singleKey} if rawKeys is None else _parseHopKeySet(rawKeys)
    if entries is None or activeKid not in entries:
        raise RuntimeStateConfigurationError("missing active key in MYWEB_INTERNAL_HOP_KEYS_JSON")
    keys = {}
    for kid, value in entries.items():
        key = decodeHopKey(value)
        if not KID_PATTERN.fullmatch(kid) or key is None:
            raise RuntimeStateConfigurationError("invalid internal hop keyring")
        keys[kid] = key
    return keys


def requireHopKeyring() -> Mapping[str, bytes]:
    """설명: 환경변수의 Hop 키를 모두 검사해 반환. 키셋이 있으면 단일 키보다 우선. 갱신일: 2026-12-25"""
    rawKeys = os.getenv("MYWEB_INTERNAL_HOP_KEYS_JSON")
    return _validatedHopKeyring(
        os.getenv("MYWEB_INTERNAL_HOP_KID", ""), rawKeys,
        os.getenv("MYWEB_INTERNAL_HOP_SECRET") if rawKeys is None else None,
    )


def _keyForKid(kid: str) -> bytes | None:
    """설명: kid에 맞는 키 하나. 전체 검사를 거치지 않은 키셋에서 읽으므로 없거나 잘못되면 None. 갱신일: 2026-12-25"""
    rawKeys = os.getenv("MYWEB_INTERNAL_HOP_KEYS_JSON")
    if rawKeys is not None:
        keys = _parseHopKeySet(rawKeys)
        return decodeHopKey(keys.get(kid)) if keys is not None else None
    if kid == os.getenv("MYWEB_INTERNAL_HOP_KID", "default"):
        return decodeHopKey(os.getenv("MYWEB_INTERNAL_HOP_SECRET"))
    return None


def _readSignedHop(request: Request, aud: str, nowDt: datetime, keyring: Mapping[str, bytes] | None) -> RequestHop | None:
    """
    설명: 루프백 연결, 헤더 형식, 허용 시각, 서명을 차례로 확인
    반환값: 하나라도 맞지 않으면 이유 없이 None
    갱신일: 2026-12-25
    """
    if peerIp(request) not in LOOPBACK_PEERS:
        return None
    fields = [request.headers.getlist(name) for name in (*HOP_HEADERS, "x-request-id")]
    if any(len(values) != 1 for values in fields):
        return None
    rawIp, kid, ts, nonce, signature, requestId = (values[0] for values in fields)
    clientIp = canonicalIp(rawIp)
    if not (
        clientIp and KID_PATTERN.fullmatch(kid) and REQUEST_ID_PATTERN.fullmatch(requestId)
        and re.fullmatch(r"[0-9]{1,12}", ts) and re.fullmatch(r"[0-9a-f]{32}", nonce)
        and re.fullmatch(r"[A-Za-z0-9_-]{43}", signature)
    ):
        return None
    timestamp = int(ts)
    if str(timestamp) != ts or abs(int(nowDt.timestamp()) - timestamp) > 30:
        return None
    key = keyring.get(kid) if keyring is not None else _keyForKid(kid)
    rawPath = request.scope.get("raw_path")
    if key is None or not rawPath:
        return None
    rawQuery = request.scope["query_string"]
    target = rawPath + b"?" + rawQuery if rawQuery else rawPath
    if not target.isascii() or any(byte < 33 or byte == 127 for byte in target):
        return None
    canonical = canonicalHop(aud, request.method, target.decode("ascii"), clientIp, requestId, timestamp, nonce)
    if not hmac.compare_digest(signature, hopSignature(key, canonical)):
        return None
    return RequestHop(clientIp, kid, nonce, nowDt)


def verifyRequestHop(request: Request, *, aud: str, nowDt: datetime) -> RequestHop:
    """
    설명: Hop 서명을 저장소 접근 없이 검증
    실패 동작: 헤더·시각·서명이 하나라도 맞지 않으면 AUTH_403_FORBIDDEN
    갱신일: 2026-12-25
    """
    hop = _readSignedHop(request, aud, nowDt, requireHopKeyring() if aud == "bff-session" else None)
    if hop is None:
        raise ServiceError("AUTH_403_FORBIDDEN")
    return hop


async def consumeHopNonce(hop: RequestHop) -> None:
    """
    설명: 검증한 Hop의 nonce를 PostgreSQL에 한 번만 기록해 재전송을 차단
    실패 동작: 이미 쓴 nonce는 AUTH_403_FORBIDDEN, DB 장애는 DB_503_NOT_READY
    갱신일: 2026-12-25
    """
    manager = DB.requireManager()
    await manager.executeQuery("runtimeState.pruneHopNonces", {"nowDt": hop.verifyDt})
    consumed = await manager.fetchOneQuery("runtimeState.consumeHopNonce", {
        "keyId": hop.keyId, "nonceId": hop.nonceId, "expireDt": hop.verifyDt + timedelta(seconds=90),
    })
    if consumed is None:
        raise ServiceError("AUTH_403_FORBIDDEN")


async def resolveRequestClientIp(request: Request) -> str | None:
    """
    설명: 공개 API의 클라이언트 주소 확정
    처리 규칙: Hop 헤더가 하나라도 있으면 서명을 검증하고 nonce를 소비. 없으면 신뢰 프록시 또는 직접 연결 주소
    갱신일: 2026-12-25
    """
    if not hasReservedHopHeaders(request):
        return getTrustedForwardedIp(request) or peerIp(request)
    hop = verifyRequestHop(request, aud="public-api", nowDt=datetime.now(timezone.utc))
    await consumeHopNonce(hop)
    return hop.clientIp
