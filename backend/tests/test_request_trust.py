"""Regression tests for the v1 signing contract and trusted proxy decision."""

import asyncio
import json
from pathlib import Path

import pytest
from starlette.requests import Request

from lib.Middleware import resolveRequestId
from lib.RequestTrust import _verifyHop, canonicalHop, canonicalIp, decodeHopKey, hopSignature, resolveRequestClientIp
from lib.ServiceError import ServiceError

VECTORS = Path(__file__).resolve().parents[2] / "docs/contracts/hop-signature-v1-vectors.json"


@pytest.mark.parametrize("vector", json.loads(VECTORS.read_text(encoding="utf-8"))["vectors"], ids=lambda v: v["name"])
def test_shared_hop_signature_vectors(vector):
    value = vector["input"]
    assert resolveRequestId(value["requestId"]) == value["requestId"]
    ip = canonicalIp(value["clientIp"])
    assert ip is not None
    canonical = canonicalHop(value["aud"], value["method"], value["pathWithQuery"], ip,
                             value["requestId"], value["tsUnixSec"], value["nonceHex"])
    key = decodeHopKey(vector["secretBase64url"])
    assert key is not None
    assert (ip, canonical, hopSignature(key, canonical)) == (
        vector["canonicalClientIp"], vector["canonicalUtf8"], vector["signature"],
    )


def request(peer, headers):
    return Request({"type": "http", "method": "GET", "path": "/healthz", "raw_path": b"/healthz",
                    "query_string": b"", "headers": headers, "client": (peer, 1)})


def test_forwarding_requires_enabled_loopback_and_prefers_valid_real_ip(monkeypatch):
    headers = [(b"x-real-ip", b"::ffff:198.51.100.20"), (b"x-forwarded-for", b"192.0.2.101")]
    monkeypatch.delenv("MYWEB_TRUST_LOOPBACK_PROXY", raising=False)
    assert asyncio.run(resolveRequestClientIp(request("127.0.0.1", headers))) == "127.0.0.1"
    monkeypatch.setenv("MYWEB_TRUST_LOOPBACK_PROXY", "1")
    assert asyncio.run(resolveRequestClientIp(request("192.0.2.7", headers))) == "192.0.2.7"
    assert asyncio.run(resolveRequestClientIp(request("::1", headers))) == "198.51.100.20"
    xff = [(b"x-forwarded-for", b"192.0.2.1, 198.51.100.20, ::1")]
    assert asyncio.run(resolveRequestClientIp(request("127.0.0.1", xff))) == "198.51.100.20"
    bad = [(b"x-forwarded-for", b"invalid, 198.51.100.20")]
    assert asyncio.run(resolveRequestClientIp(request("127.0.0.1", bad))) == "127.0.0.1"


@pytest.mark.parametrize("name", [b"x-myweb-client-ip", b"x-myweb-unknown"])
def test_any_reserved_hop_header_requires_full_signature_even_on_trusted_proxy(monkeypatch, name):
    monkeypatch.setenv("MYWEB_TRUST_LOOPBACK_PROXY", "1")
    headers = [(name, b"192.0.2.7"), (b"x-real-ip", b"192.0.2.7")]
    with pytest.raises(ServiceError) as caught:
        asyncio.run(resolveRequestClientIp(request("127.0.0.1", headers)))
    assert caught.value.code == "AUTH_403_FORBIDDEN"


@pytest.mark.parametrize(("offset", "accepted"), [(-31, False), (-30, True), (30, True), (31, False)])
def test_hop_timestamp_allows_exactly_thirty_seconds_of_skew(offset, accepted):
    nowSec, key, nonce = 1_796_691_600, b"k" * 32, "0" * 32
    ip, requestId = "192.0.2.10", "123e4567-e89b-42d3-a456-426614174000"
    timestamp = nowSec + offset
    signature = hopSignature(key, canonicalHop("public-api", "GET", "/healthz", ip, requestId, timestamp, nonce))
    headers = [
        (b"x-request-id", requestId.encode()), (b"x-myweb-client-ip", ip.encode()), (b"x-myweb-hop-kid", b"unit"),
        (b"x-myweb-hop-ts", str(timestamp).encode()), (b"x-myweb-hop-nonce", nonce.encode()),
        (b"x-myweb-hop-sig", signature.encode()),
    ]
    verified = _verifyHop(request("127.0.0.1", headers), nowSec, "public-api", {"unit": key})
    assert verified == ((ip, "unit", nonce) if accepted else None)


def test_canonical_v4_request_id_is_preserved_and_other_ids_replaced():
    valid = "123e4567-e89b-42d3-a456-426614174000"
    assert resolveRequestId(valid) == valid
    for invalid in (valid.upper(), valid.replace("-4", "-7"), "not-a-uuid", None):
        replacement = resolveRequestId(invalid)
        assert replacement != invalid and resolveRequestId(replacement) == replacement


def test_forwarded_proto_is_ignored_from_non_loopback_peer(monkeypatch):
    from lib.Auth import AuthConfig
    from router.AuthRouter import isSecureRequest

    monkeypatch.setenv("MYWEB_TRUST_LOOPBACK_PROXY", "1")
    monkeypatch.setattr(AuthConfig, "runtime", "TEST")
    proxyHeaders = [(b"x-forwarded-proto", b"https")]
    assert isSecureRequest(request("192.0.2.7", proxyHeaders)) is False
    assert isSecureRequest(request("::1", proxyHeaders)) is True
