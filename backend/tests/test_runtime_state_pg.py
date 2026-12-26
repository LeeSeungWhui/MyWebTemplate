"""Approved test-DB regressions for two API workers and shared refresh state."""

import asyncio
import base64
import json
import os
import secrets
import socket
import subprocess
import sys
import time
import uuid
from contextlib import ExitStack, contextmanager
from datetime import timedelta

import httpx
import pytest

from conftest import pgAppSettings, testSigningKey
from db_support import fetchRowPg
from lib.RequestTrust import canonicalHop, hopSignature
from lib.ServiceError import ServiceError

pytestmark = pytest.mark.backend_integration

WORKER = """
import os
import socket
import sys
import uvicorn
from lib.Config import getConfig

getConfig()['AUTH']['secret_key'] = os.environ.pop('MYWEB_TEST_SIGNING_KEY')
uvicorn.Server(uvicorn.Config('server:app', proxy_headers=False, access_log=False, log_level='critical')).run(
    sockets=[socket.socket(fileno=int(sys.argv[1]))]
)
"""
LOGIN = "/api/v1/auth/app/login"


@contextmanager
def apiWorker(env):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        fd, port = listener.fileno(), listener.getsockname()[1]
        process = subprocess.Popen(
            [sys.executable, "-c", WORKER, str(fd)], pass_fds=(fd,), env=env,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    try:
        with httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=2, trust_env=False) as client:
            for _ in range(100):
                if process.poll() is not None:
                    pytest.fail("isolated backend worker exited before readiness")
                try:
                    if client.get("/readyz").status_code == 200:
                        break
                except httpx.TransportError:
                    pass
                time.sleep(0.03)
            else:
                pytest.fail("isolated backend worker never reported ready")
            yield client
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)


def signedHeaders(key, method, target, ip, *, skew=0, audience="public-api"):
    requestId, nonce = str(uuid.uuid4()), secrets.token_hex(16)
    ts = int(time.time()) + skew
    signature = hopSignature(key, canonicalHop(audience, method, target, ip, requestId, ts, nonce))
    return {
        "X-Request-Id": requestId, "X-MyWeb-Client-Ip": ip, "X-MyWeb-Hop-Kid": "integration",
        "X-MyWeb-Hop-Ts": str(ts), "X-MyWeb-Hop-Nonce": nonce, "X-MyWeb-Hop-Sig": signature,
    }


def testTwoWorkersShareRateBucketsAndConsumeHopOnce():
    key = secrets.token_bytes(32)
    encoded = base64.urlsafe_b64encode(key).decode().rstrip("=")
    env = {**os.environ, "APP_ENV": "test", "MYWEB_TEST_SIGNING_KEY": testSigningKey, "AUTH_RATE_LIMIT": "1",
           "MYWEB_TRUST_LOOPBACK_PROXY": "1"}
    with ExitStack() as stack:
        first = stack.enter_context(apiWorker({**env, "MYWEB_INTERNAL_HOP_KEYS_JSON": json.dumps({"integration": encoded})}))
        fallback = {**env, "MYWEB_INTERNAL_HOP_SECRET": encoded, "MYWEB_INTERNAL_HOP_KID": "integration"}
        fallback.pop("MYWEB_INTERNAL_HOP_KEYS_JSON", None)
        second = stack.enter_context(apiWorker(fallback))
        target = "/healthz?q=%ED%95%9C+%2B%20"
        headers = signedHeaders(key, "GET", target, "192.0.2.10")
        valid = first.get(target, headers=headers)
        assert valid.status_code == 200
        assert valid.headers["X-Request-Id"] == headers["X-Request-Id"]
        assert second.get(target, headers=headers).status_code == 403
        assert first.get(target, headers={"X-MyWeb-Client-Ip": "192.0.2.10"}).status_code == 403
        invalid = signedHeaders(key, "GET", target, "192.0.2.10", audience="bff-session")
        assert second.get(target, headers=invalid).status_code == 403
        expired = signedHeaders(key, "GET", target, "192.0.2.10", skew=-31)
        assert first.get(target, headers=expired).status_code == 403
        validFallback = signedHeaders(key, "GET", target, "192.0.2.11")
        assert second.get(target, headers=validFallback).status_code == 200

        def login(client, ip, username):
            return client.post(LOGIN, json={"username": username, "password": "test-only-invalid"},
                               headers=signedHeaders(key, "POST", LOGIN, ip))

        assert login(first, "192.0.2.20", "first@example.test").status_code == 401
        sharedIp = login(second, "192.0.2.20", "second@example.test")
        assert sharedIp.status_code == 429 and int(sharedIp.headers["Retry-After"]) in range(1, 61)
        sharedAccount = login(second, "192.0.2.21", "first@example.test")
        assert sharedAccount.status_code == 429 and int(sharedAccount.headers["Retry-After"]) in range(1, 61)
        assert login(second, "192.0.2.21", "second@example.test").status_code == 401
        assert pgAppSettings is not None
        row = fetchRowPg(pgAppSettings, "SELECT COUNT(*), BOOL_AND(BUCKET_ID ~ '^[0-9a-f]{64}$') FROM T_RATE_LIMIT")
        assert row is not None and tuple(row) == (4, True)


def testConcurrentRefreshReplaysOneRotationAndLogoutIsIdempotent(monkeypatch):
    from lib import Database as DB
    from lib.Auth import createRefreshToken
    from server import app
    from service import AuthService

    async def verify():
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver",
        ) as client:
            manager = DB.getManager()
            assert manager is not None
            fetch = manager.fetchOneQuery
            claims = asyncio.Barrier(2)
            claimPids: set[int] = set()
            claimResults: list[bool] = []

            async def waitAtClaim(queryName, values=None):
                if queryName != "auth.claimRefresh":
                    return await fetch(queryName, values)
                session = await manager.fetchOne('SELECT PG_BACKEND_PID() AS "pid"')
                assert session is not None
                pid = session["pid"]
                claimPids.add(pid)
                await claims.wait()
                assert len(claimPids) == 2
                row = await fetch(queryName, values)
                claimResults.append(row is not None)
                if row is not None:
                    peerPid, = claimPids - {pid}
                    # Leave the winning row uncommitted until PostgreSQL reports the loser waiting on it.
                    async with asyncio.timeout(5):
                        while True:
                            locked = await manager.fetchOne(
                                'SELECT PG_BACKEND_PID() = ANY(PG_BLOCKING_PIDS(:peerPid)) AS "blocked"',
                                {"peerPid": peerPid},
                            )
                            if locked and locked["blocked"]:
                                break
                            await asyncio.sleep(0.01)
                return row

            monkeypatch.setattr(manager, "fetchOneQuery", waitAtClaim)
            original = createRefreshToken({"sub": "demo@demo.demo", "remember": True}).accessToken
            payload = {"refreshToken": original}
            path = "/api/v1/auth/app/refresh"
            async with asyncio.timeout(8), asyncio.TaskGroup() as group:
                first = group.create_task(client.post(path, json=payload))
                second = group.create_task(client.post(path, json=payload))
            monkeypatch.setattr(manager, "fetchOneQuery", fetch)
            responses = [first.result(), second.result()]
            assert claimResults == [True, False]
            assert [response.status_code for response in responses] == [200, 200]
            same = responses[0].json()["result"] == responses[1].json()["result"]
            assert same
            assert await manager.fetchOne("SELECT COUNT(*) AS n FROM T_TOKEN_REVOCATION") == {"n": 1}
            assert await manager.fetchOne("SELECT COUNT(*) AS n FROM T_REFRESH_GRACE") == {"n": 1}
            grace = await manager.fetchOne('SELECT ISSUE_DT AS "issueDt" FROM T_REFRESH_GRACE')
            assert grace is not None and grace["issueDt"].utcoffset().total_seconds() == 0
            assert grace["issueDt"].microsecond == 0
            logout = "/api/v1/auth/app/logout"
            revoked = await asyncio.gather(client.post(logout, json=payload), client.post(logout, json=payload))
            assert [response.status_code for response in revoked] == [204, 204]
            assert (await client.post(path, json=payload)).status_code == 401
            assert await manager.fetchOne("SELECT COUNT(*) AS n FROM T_REFRESH_GRACE") == {"n": 0}
            assert await manager.fetchOne("SELECT COUNT(*) AS n FROM T_TOKEN_REVOCATION") == {"n": 1}
            with pytest.raises(ServiceError, match="AUTH_401_REFRESH_INVALID"):
                await AuthService.refresh(original)

    asyncio.run(verify())


@pytest.mark.parametrize("presented", ["original", "rotated"])
def testLogoutEndsThePreviousRotationGrace(presented):
    from lib import Database as DB
    from lib.Auth import createRefreshToken
    from server import app

    async def verify():
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver",
        ) as client:
            manager = DB.getManager()
            assert manager is not None

            async def refresh(token):
                return await client.post("/api/v1/auth/app/refresh", json={"refreshToken": token})

            original, other = (createRefreshToken({"sub": "demo@demo.demo"}).accessToken for _ in range(2))
            rotated = (await refresh(original)).json()["result"]
            otherRotated = (await refresh(other)).json()["result"]
            assert (await refresh(original)).json()["result"] == rotated

            token = {"original": original, "rotated": rotated["refreshToken"]}[presented]
            assert (await client.post("/api/v1/auth/app/logout", json={"refreshToken": token})).status_code == 204

            replay = await refresh(original)
            assert replay.status_code == 401 and replay.json()["code"] == "AUTH_401_REFRESH_INVALID"
            if presented == "rotated":
                assert (await refresh(rotated["refreshToken"])).status_code == 401
            # Another device's rotation keeps its own grace.
            assert await manager.fetchOne("SELECT COUNT(*) AS n FROM T_REFRESH_GRACE") == {"n": 1}
            assert (await refresh(other)).json()["result"] == otherRotated

    asyncio.run(verify())


def testRefreshGraceHasGlobalCapAndExactExpiry(monkeypatch):
    from lib import Database as DB, RefreshGraceStore
    from lib.Auth import AuthConfig, createRefreshToken
    from server import app
    from service import AuthService

    async def verify():
        async with app.router.lifespan_context(app):
            manager = DB.getManager()
            assert manager is not None
            monkeypatch.setattr(AuthConfig, "refreshGraceMs", 100)
            monkeypatch.setattr(RefreshGraceStore, "MAX_REFRESH_GRACE_ENTRIES", 2)
            now = AuthService.readCurrentDt()
            monkeypatch.setattr(AuthService, "readCurrentDt", lambda: now)
            tokens = [createRefreshToken({"sub": "demo@demo.demo"}).accessToken for _ in range(3)]
            for token in tokens:
                await AuthService.refresh(token)
                now += timedelta(milliseconds=1)
            assert await manager.fetchOne("SELECT COUNT(*) AS n FROM T_REFRESH_GRACE") == {"n": 2}
            with pytest.raises(ServiceError, match="AUTH_401_REFRESH_INVALID"):
                await AuthService.refresh(tokens[0])
            now += timedelta(milliseconds=98)
            with pytest.raises(ServiceError, match="AUTH_401_REFRESH_INVALID"):
                await AuthService.refresh(tokens[1])
            await AuthService.refresh(tokens[2])

    asyncio.run(verify())


def testRateLimitReleaseCannotRefundANewWindow(monkeypatch):
    from lib import Database as DB
    from lib.RateLimit import consumeRateLimit, reserveRateLimit
    from server import app
    from starlette.requests import Request

    async def verify():
        async with app.router.lifespan_context(app):
            manager = DB.getManager()
            assert manager is not None
            monkeypatch.setenv("AUTH_RATE_LIMIT", "1")
            request = Request({"type": "http", "client": ("192.0.2.80", 1), "headers": []})
            attempt = request, "internal@example.test", "auth.password_change"
            async with reserveRateLimit(*attempt):
                clock = await manager.fetchOneQuery("runtimeState.now")
                assert clock is not None
                await manager.execute("UPDATE T_RATE_LIMIT SET EXPIRE_DT = :expireDt", {"expireDt": clock["nowDt"]})
                await consumeRateLimit(*attempt)
            with pytest.raises(ServiceError, match="AUTH_429_RATE_LIMIT") as denied:
                await consumeRateLimit(*attempt)
            assert denied.value.headers is not None and 1 <= int(denied.value.headers["Retry-After"]) <= 60

    asyncio.run(verify())


def testPasswordChangeRateLimitDeniesBeforeSecondServiceCall(monkeypatch):
    from lib.Auth import createAccessToken
    from server import app
    from service import AuthService

    attempts = 0

    async def rejectChange(_username, _payload):
        nonlocal attempts
        attempts += 1
        raise ServiceError("AUTH_400_CURRENT_PASSWORD_INVALID")

    async def verify():
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver",
        ) as client:
            access = createAccessToken({"sub": "demo@demo.demo"}).accessToken
            headers = {"Origin": "https://web.localhost:4443", "Authorization": f"Bearer {access}"}
            payload = {"currentPassword": "synthetic-current", "newPassword": "synthetic-new"}
            path = "/api/v1/auth/password-change"
            first = await client.post(path, json=payload, headers=headers)
            assert first.status_code == 400 and first.json()["code"] == "AUTH_400_CURRENT_PASSWORD_INVALID"
            limited = await client.post(path, json=payload, headers=headers)
            assert limited.status_code == 429 and limited.json()["code"] == "AUTH_429_RATE_LIMIT"
            assert 1 <= int(limited.headers["Retry-After"]) <= 60
            assert limited.headers["Cache-Control"] == "no-store"
            assert attempts == 1

    monkeypatch.setenv("AUTH_RATE_LIMIT", "1")
    monkeypatch.setattr(AuthService, "changePassword", rejectChange)
    asyncio.run(verify())


def testRateLimitNamespacesUseDisjointHmacBuckets(monkeypatch):
    from lib import Database as DB
    from lib.RateLimit import consumeRateLimit
    from server import app
    from starlette.requests import Request

    async def verify():
        async with app.router.lifespan_context(app):
            manager = DB.getManager()
            assert manager is not None
            request = Request({"type": "http", "client": ("192.0.2.81", 1), "headers": []})
            identity = "namespace@example.test"
            await consumeRateLimit(request, identity, "auth.signup")
            signupRows = await manager.fetchAll('SELECT BUCKET_ID AS "bucketId" FROM T_RATE_LIMIT')
            assert len(signupRows) == 2
            await consumeRateLimit(request, identity, "auth.password_reset")
            buckets = await manager.fetchAll('SELECT BUCKET_ID AS "bucketId", HIT_CNT AS "hitCnt" FROM T_RATE_LIMIT')
            assert len(buckets) == 4
            assert all(len(row["bucketId"]) == 64 and row["hitCnt"] == 1 for row in buckets)
            for namespace in ("auth.signup", "auth.password_reset"):
                with pytest.raises(ServiceError, match="AUTH_429_RATE_LIMIT"):
                    await consumeRateLimit(request, identity, namespace)

    monkeypatch.setenv("AUTH_RATE_LIMIT", "1")
    asyncio.run(verify())


def testSignedHopNonceUnavailableReturns503AndRecovers(monkeypatch):
    from lib import Database as DB
    from server import app

    async def verify():
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, client=("127.0.0.1", 1)), base_url="http://testserver",
        ) as client:
            manager = DB.getManager()
            assert manager is not None
            fetch = manager.fetchOneQuery

            async def failNonceStore(queryName, values=None):
                if queryName == "runtimeState.consumeHopNonce":
                    raise ServiceError("DB_503_NOT_READY")
                return await fetch(queryName, values)

            key = secrets.token_bytes(32)
            encoded = base64.urlsafe_b64encode(key).decode().rstrip("=")
            monkeypatch.setenv("MYWEB_INTERNAL_HOP_KEYS_JSON", json.dumps({"integration": encoded}))
            headers = signedHeaders(key, "GET", "/healthz", "192.0.2.82")
            with monkeypatch.context() as patch:
                patch.setattr(manager, "fetchOneQuery", failNonceStore)
                unavailable = await client.get("/healthz", headers=headers)
            assert unavailable.status_code == 503 and unavailable.json()["code"] == "DB_503_NOT_READY"
            assert (await client.get("/healthz", headers=headers)).status_code == 200

    asyncio.run(verify())


def testRateLimitRejectionOfSecondBucketRollsBackFirst(monkeypatch):
    from lib import Database as DB
    from lib.RateLimit import consumeRateLimit
    from server import app
    from starlette.requests import Request

    async def verify():
        async with app.router.lifespan_context(app):
            manager = DB.getManager()
            assert manager is not None
            request = Request({"type": "http", "client": ("192.0.2.83", 1), "headers": []})
            identity = "rollback@example.test"
            namespace = "auth.password_change"
            (firstId, _), (secondId, _) = await consumeRateLimit(request, identity, namespace)
            assert firstId < secondId
            readBucket = ('SELECT HIT_CNT AS "hitCnt", BLOCK_EXPIRE_DT AS "blockExpireDt"'
                          ' FROM T_RATE_LIMIT WHERE BUCKET_ID = :bucketId')
            await manager.execute(
                "UPDATE T_RATE_LIMIT SET HIT_CNT = 0, BLOCK_EXPIRE_DT = NULL WHERE BUCKET_ID = :bucketId",
                {"bucketId": firstId},
            )
            before = await manager.fetchOne(readBucket, {"bucketId": firstId})
            blocked = await manager.fetchOne(readBucket, {"bucketId": secondId})
            assert before == {"hitCnt": 0, "blockExpireDt": None}
            assert blocked is not None and blocked["hitCnt"] == 1 and blocked["blockExpireDt"] is not None
            fetch = manager.fetchOneQuery
            admissions = []

            async def observeAdmission(queryName, values=None):
                row = await fetch(queryName, values)
                if queryName == "runtimeState.reserveRateLimit":
                    assert values is not None
                    admissions.append((values["bucketId"], row is not None))
                return row

            with monkeypatch.context() as patch:
                patch.setattr(manager, "fetchOneQuery", observeAdmission)
                with pytest.raises(ServiceError, match="AUTH_429_RATE_LIMIT"):
                    await consumeRateLimit(request, identity, namespace)
            assert admissions == [(firstId, True), (secondId, False)]
            assert await manager.fetchOne(readBucket, {"bucketId": firstId}) == before
            assert await manager.fetchOne(readBucket, {"bucketId": secondId}) == blocked

    monkeypatch.setenv("AUTH_RATE_LIMIT", "1")
    asyncio.run(verify())
