"""Validate signed internal hops before trusting forwarded client identity."""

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
    """A verified signature whose nonce still has to be consumed."""

    clientIp: str
    keyId: str
    nonceId: str
    verifyDt: datetime


def canonicalIp(value: str | None) -> str | None:
    """Return IPv4 or RFC 5952 IPv6, with mapped IPv4 unwrapped."""
    if not value or "%" in value:
        return None
    try:
        ip = ipaddress.ip_address(value.strip())
    except ValueError:
        return None
    return str(ip.ipv4_mapped or ip) if isinstance(ip, ipaddress.IPv6Address) else str(ip)


def peerIp(request: Request) -> str | None:
    """Read the transport peer, never an application header."""
    return canonicalIp(request.client.host if request.client else None)


def hasReservedHopHeaders(request: Request) -> bool:
    """Select the strict signature path for any header in the reserved namespace."""
    return any(name.lower().startswith(b"x-myweb-") for name, _ in request.scope["headers"])


def isTrustedProxyRequest(request: Request) -> bool:
    """Trust ordinary forwarding only from an explicitly enabled loopback proxy."""
    return os.getenv("MYWEB_TRUST_LOOPBACK_PROXY") == "1" and peerIp(request) in LOOPBACK_PEERS


def getTrustedForwardedIp(request: Request) -> str | None:
    """Prefer one valid X-Real-IP; otherwise select the rightmost non-loopback XFF entry."""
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
    """Build the interoperable v1 UTF-8 signature input."""
    return "\n".join(("v1", aud, method.upper(), target, clientIp, requestId, str(ts), nonce))


def hopSignature(key: bytes, canonical: str) -> str:
    """Encode the SHA-256 HMAC in unpadded base64url."""
    mac = hmac.digest(key, canonical.encode("utf-8"), hashlib.sha256)
    return base64.urlsafe_b64encode(mac).decode("ascii").rstrip("=")


def decodeHopKey(value: object) -> bytes | None:
    """Accept only canonical unpadded base64url secrets with 256 bits or more."""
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
    try:
        keys = json.loads(rawKeys)
    except (ValueError, RecursionError):
        return None
    return keys if isinstance(keys, dict) else None


@lru_cache(maxsize=1)
def _validatedHopKeyring(activeKid: str, rawKeys: str | None, singleKey: str | None) -> Mapping[str, bytes]:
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
    """Require the active BFF signing key and validate every accepted keyring entry."""
    rawKeys = os.getenv("MYWEB_INTERNAL_HOP_KEYS_JSON")
    return _validatedHopKeyring(
        os.getenv("MYWEB_INTERNAL_HOP_KID", ""), rawKeys,
        os.getenv("MYWEB_INTERNAL_HOP_SECRET") if rawKeys is None else None,
    )


def _keyForKid(kid: str) -> bytes | None:
    rawKeys = os.getenv("MYWEB_INTERNAL_HOP_KEYS_JSON")
    if rawKeys is not None:
        keys = _parseHopKeySet(rawKeys)
        return decodeHopKey(keys.get(kid)) if keys is not None else None
    if kid == os.getenv("MYWEB_INTERNAL_HOP_KID", "default"):
        return decodeHopKey(os.getenv("MYWEB_INTERNAL_HOP_SECRET"))
    return None


def _readSignedHop(request: Request, aud: str, nowDt: datetime, keyring: Mapping[str, bytes] | None) -> RequestHop | None:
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
