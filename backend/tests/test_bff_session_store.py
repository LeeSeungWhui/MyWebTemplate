"""Exercise the private session contract across real loopback processes and PostgreSQL locks."""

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
from configparser import ConfigParser
from contextlib import ExitStack, contextmanager
from datetime import datetime, timezone
from pathlib import Path

import httpx
import jwt
import pytest
from fastapi.testclient import TestClient

from conftest import pgAppSettings, pgTestSettings
from db_support import connectPg
from lib.BffSessionStore import SessionKeys, sessionAad
from lib.RequestTrust import canonicalHop, hopSignature

PREFIX = "/internal/bff-session"
DEMO = {"username": "demo@demo.demo", "password": "password123"}
CONTROL = {"username": "bff-control@example.test", "password": "different-control-password"}


def b64(raw):
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def signed(key, path, *, aud="bff-session", ip="198.51.100.1", tsOffset=0):
    requestId, nonce = str(uuid.uuid4()), secrets.token_hex(16)
    timestamp = int(time.time()) + tsOffset
    return {
        "X-Request-Id": requestId, "X-MyWeb-Client-Ip": ip, "X-MyWeb-Hop-Kid": "smoke",
        "X-MyWeb-Hop-Ts": str(timestamp), "X-MyWeb-Hop-Nonce": nonce,
        "X-MyWeb-Hop-Sig": hopSignature(key, canonicalHop(aud, "POST", path, ip, requestId, timestamp, nonce)),
    }


@pytest.fixture
def privatePreflightConfig(monkeypatch):
    from internal import session_router

    config = ConfigParser()
    config.read_dict({"SERVER": {"runtime": "TEST"}, "AUTH": {"secret_key": "Private-test-1:" + secrets.token_hex(32)}})
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("ALLOW_WEAK_AUTH_SECRET", raising=False)
    monkeypatch.setenv("MYWEB_STATE_TAG_SECRET", secrets.token_hex(32))
    monkeypatch.setenv("MYWEB_SESSION_AEAD_KID", "smoke")
    monkeypatch.setenv("MYWEB_SESSION_AEAD_KEY", b64(secrets.token_bytes(32)))
    monkeypatch.setenv("MYWEB_INTERNAL_HOP_KID", "smoke")
    monkeypatch.setenv("MYWEB_INTERNAL_HOP_SECRET", b64(secrets.token_bytes(32)))
    monkeypatch.delenv("MYWEB_INTERNAL_HOP_KEYS_JSON", raising=False)
    monkeypatch.setattr(session_router, "getConfig", lambda: config)
    monkeypatch.setattr(session_router, "getDatabaseTargets", lambda _: {"main_db": "postgresql:///session_test"})
    monkeypatch.setattr(session_router.DB, "DatabaseManager", lambda *a, **kw: pytest.fail("opened a DB pool"))
    return config


@pytest.mark.parametrize("failure", ("tag", "kid", "aead", "same-key", "dialect"))
def testProdStartupPreflightRejectsBeforeOpeningAnyPool(monkeypatch, privatePreflightConfig, failure):
    from internal import session_router
    from lib.RuntimeState import RuntimeStateConfigurationError

    monkeypatch.setenv("APP_ENV", "prod")
    if failure == "tag":
        monkeypatch.delenv("MYWEB_STATE_TAG_SECRET")
    elif failure == "kid":
        monkeypatch.setenv("MYWEB_SESSION_AEAD_KID", "!")
    elif failure == "aead":
        monkeypatch.setenv("MYWEB_SESSION_AEAD_KEY", b64(secrets.token_bytes(31)))
    elif failure == "same-key":
        sharedKey = b64(secrets.token_bytes(32))
        privatePreflightConfig["AUTH"]["secret_key"] = sharedKey
        monkeypatch.setenv("MYWEB_SESSION_AEAD_KEY", sharedKey)
    else:
        monkeypatch.setattr(session_router, "getDatabaseTargets", lambda _: {"main_db": "sqlite:///session_test"})
    with pytest.raises(RuntimeStateConfigurationError), TestClient(session_router.app):
        pytest.fail("invalid configuration started")


@pytest.mark.parametrize(("failure", "message"), (
    ("hop-missing", "hop keyring"),
    ("hop-keyset-no-active", "missing active key"),
    ("hop-keyset-malformed", "invalid internal hop keyring"),
    ("jwt-short", "AUTH secret_key is too weak"),
))
def testProdMultiprocessRejectsMisconfiguredKeysBeforeBinding(monkeypatch, privatePreflightConfig, failure, message):
    from internal import session_router

    monkeypatch.setenv("APP_ENV", "prod")
    monkeypatch.setattr(sys, "argv", ["session_router", "--workers", "2"])
    monkeypatch.setattr(session_router.uvicorn, "run", lambda *a, **kw: pytest.fail("Uvicorn would bind the listener"))
    if failure == "hop-missing":
        monkeypatch.delenv("MYWEB_INTERNAL_HOP_SECRET")
    elif failure == "hop-keyset-no-active":
        monkeypatch.setenv("MYWEB_INTERNAL_HOP_KEYS_JSON", json.dumps({"prior": b64(secrets.token_bytes(32))}))
    elif failure == "hop-keyset-malformed":
        monkeypatch.setenv("MYWEB_INTERNAL_HOP_KEYS_JSON", json.dumps({"smoke": b64(secrets.token_bytes(32)), "prior": "short"}))
    else:
        privatePreflightConfig["AUTH"]["secret_key"] = "too short"
    with pytest.raises(RuntimeError, match=message):
        session_router.main()


@pytest.mark.parametrize("setting", ("MYWEB_INTERNAL_HOP_SECRET", "MYWEB_SESSION_AEAD_KEY"))
def testPrivateDevWithMissingKeyIsUnreadyAndDoesNotDiscardSid(monkeypatch, privatePreflightConfig, setting):
    from internal import session_router

    monkeypatch.delenv(setting)
    with TestClient(session_router.app, client=("127.0.0.1", 52000)) as client:
        expect(client.get("/healthz"), 200)
        expect(client.get("/readyz"), 503, "AUTH_503_RUNTIME_CONFIG")
        expect(client.post(PREFIX + "/authorize", json={"sid": "A" * 43}), 503, "AUTH_503_RUNTIME_CONFIG")


def testPrivateProdLaunchesOnlyAfterCheckingKeys(monkeypatch, privatePreflightConfig):
    from internal import session_router
    from lib.Auth import AuthConfig

    monkeypatch.setenv("APP_ENV", "prod")
    monkeypatch.setattr(sys, "argv", ["session_router", "--workers", "2"])
    # Exercise the same active-key selection used by readiness and inbound hops.
    monkeypatch.setenv("MYWEB_INTERNAL_HOP_KEYS_JSON", json.dumps({
        kid: b64(secrets.token_bytes(32)) for kid in ("smoke", "prior")
    }))
    # Restore the shared JWT settings after exercising successful supervisor preflight.
    for setting in ("secretKey", "runtime", "strictSecretValidation", "tokenEnable", "accessTokenExpireMinutes",
                    "refreshTokenExpireMinutes", "refreshGraceMs", "accessCookieName", "refreshCookieName"):
        monkeypatch.setattr(AuthConfig, setting, getattr(AuthConfig, setting))
    launches = []

    def launch(app, **kwargs):
        assert AuthConfig.strictSecretValidation and AuthConfig.runtime == "PROD"
        launches.append((app, kwargs))

    monkeypatch.setattr(session_router.uvicorn, "run", launch)
    session_router.main()
    assert launches == [("internal.session_router:app", {
        "host": "127.0.0.1", "port": 4002, "workers": 2, "proxy_headers": False, "access_log": False,
    })]


def testPrivateEntrypointRejectsNonLoopbackBind(monkeypatch):
    from internal.session_router import main

    monkeypatch.setattr(sys, "argv", ["session_router", "--host", "0.0.0.0"])
    with pytest.raises(SystemExit, match="2"):
        main()


def testPrivateSignedRequestFailsClosedWithoutPostgres(monkeypatch):
    from internal import session_router

    key = secrets.token_bytes(32)
    monkeypatch.setenv("MYWEB_INTERNAL_HOP_KID", "smoke")
    monkeypatch.setenv("MYWEB_INTERNAL_HOP_SECRET", b64(key))
    monkeypatch.delenv("MYWEB_INTERNAL_HOP_KEYS_JSON", raising=False)
    monkeypatch.setattr(session_router.DB, "getManager", lambda: None)
    client = TestClient(session_router.app, client=("127.0.0.1", 52000))
    try:
        path = PREFIX + "/authorize"
        response = client.post(path, headers=signed(key, path), json={"sid": "A" * 43})
        assert response.status_code == 503
        assert response.headers["Cache-Control"] == "no-store"
        assert response.json()["code"] == "AUTH_503_DB_NOT_READY"
    finally:
        client.close()


# Secondary listeners use inherited loopback sockets so requests deterministically hit separate processes.
LISTENER_TEST_RUNNER = """
import os
import sys
import uvicorn
from lib.Config import getConfig
kind, *bind = sys.argv[1:]
config = getConfig()
config['AUTH']['secret_key'] = os.environ.pop('MYWEB_TEST_SIGNING_KEY')
if kind == 'private':
    config['DATABASE'].update(pool_size='1', max_overflow='0', pool_timeout='0.25')
    if not bind:
        from internal.session_router import main
        sys.argv = sys.argv[:1]
        main()
    else:
        uvicorn.run('internal.session_router:app', fd=int(bind[0]), proxy_headers=False, access_log=False)
else:
    args = {'host': '127.0.0.1', 'port': int(bind[0])} if len(bind) == 1 else {'fd': int(bind[1])}
    uvicorn.run('server:app', **args, proxy_headers=False, access_log=False)
"""


@contextmanager
def listener(kind, env, fixedPort=None):
    backend = Path(__file__).resolve().parents[1]
    with ExitStack() as stack:
        passFds = ()
        if fixedPort is None:
            sock = stack.enter_context(socket.socket())
            sock.bind(("127.0.0.1", 0))
            sock.listen()
            port = sock.getsockname()[1]
            passFds = (sock.fileno(),)
            bind = [str(sock.fileno())] if kind == "private" else ["fd", str(sock.fileno())]
        else:
            with socket.socket() as probe:
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                probe.bind(("127.0.0.1", fixedPort))
            port = fixedPort
            bind = [] if kind == "private" else [str(port)]
        command = [sys.executable, "-c", LISTENER_TEST_RUNNER, kind, *bind]
        child = stack.enter_context(subprocess.Popen(
            command, cwd=backend, env=env, pass_fds=passFds, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        ))
        url = f"http://127.0.0.1:{port}"
        try:
            deadline = time.monotonic() + 12
            with httpx.Client(base_url=url, timeout=0.3, trust_env=False) as probeClient:
                while time.monotonic() < deadline and child.poll() is None:
                    try:
                        if probeClient.get("/readyz").status_code == 200:
                            break
                    except httpx.TransportError:
                        pass
                    time.sleep(0.05)
                else:
                    pytest.fail(f"{kind} listener did not become ready (exit={child.poll()})")
            yield url, child.pid
        finally:
            if child.poll() is None:
                child.terminate()
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait(timeout=5)


async def waitForLocks(db, *queryMarkers):
    """Prove the queries reached PostgreSQL and blocked before releasing the barrier."""
    async with asyncio.timeout(4):
        while True:
            queries = await db.fetch("""
                SELECT PID, QUERY FROM PG_STAT_ACTIVITY
                 WHERE DATNAME = CURRENT_DATABASE() AND USENAME = CURRENT_USER AND WAIT_EVENT_TYPE = 'Lock'
            """)
            matching = {row["pid"] for row in queries if any(marker in row["query"] for marker in queryMarkers)}
            if len(matching) >= len(queryMarkers) and all(
                any(marker in row["query"] for row in queries) for marker in queryMarkers
            ):
                return
            await asyncio.sleep(0.02)


def unpack(keys, row):
    aad = sessionAad(row["session_id"], row["user_id"], row["family_id"], row["generation_cnt"])
    raw = base64.urlsafe_b64decode(row["ciphertext_txt"])
    return json.loads(keys.cipher.decrypt(raw[:12], raw[12:], aad))


def repack(keys, row, payload):
    aad = sessionAad(row["session_id"], row["user_id"], row["family_id"], row["generation_cnt"])
    nonce = secrets.token_bytes(12)
    return base64.urlsafe_b64encode(nonce + keys.cipher.encrypt(nonce, json.dumps(payload).encode(), aad)).decode()


def expect(response, status, code=None):
    assert response.status_code == status
    assert response.headers["Cache-Control"] == "no-store"
    assert not response.headers.get_list("Set-Cookie")
    if code:
        assert response.json()["code"] == code
    if status == 204:
        assert response.content == b""


@pytest.mark.backend_integration
def testLoopbackListenersUseEncryptedSessionsAndOnePgRotation(monkeypatch):
    assert pgTestSettings is not None and pgAppSettings is not None
    appSettings, migratorSettings = pgAppSettings, pgTestSettings
    assert pgAppSettings["database"] == pgTestSettings["database"] == "mywebtemplate_test"
    key = secrets.token_bytes(32)
    monkeypatch.setenv("MYWEB_SESSION_AEAD_KEY", b64(secrets.token_bytes(32)))
    monkeypatch.setenv("MYWEB_SESSION_AEAD_KID", "smoke")
    monkeypatch.setenv("MYWEB_INTERNAL_HOP_SECRET", b64(key))
    monkeypatch.setenv("MYWEB_INTERNAL_HOP_KID", "smoke")
    monkeypatch.delenv("MYWEB_INTERNAL_HOP_KEYS_JSON", raising=False)
    monkeypatch.setenv("AUTH_RATE_LIMIT", "2")
    jwtSecret = secrets.token_hex(32)
    keys = SessionKeys.fromEnvironment("postgresql", jwtSecret)
    env = dict(os.environ, BACKEND_CONFIG="config.test.ini", APP_ENV="test", MYWEB_TEST_SIGNING_KEY=jwtSecret)
    env.pop("ENV", None)
    env.pop("MYWEB_ALLOW_NON_TEST_DB", None)

    async def scenario(webUrl, webWorkerUrl, privateUrl, privateWorkerUrl):
        async with (
            httpx.AsyncClient(timeout=8, trust_env=False) as http,
            connectPg(appSettings) as inspect,
            connectPg(migratorSettings) as controlDb,
        ):
            async def private(operation, payload, *, base=privateUrl, headers=None):
                path = f"{PREFIX}/{operation}"
                return await http.post(base + path, headers=signed(key, path) if headers is None else headers, json=payload)

            async def login(credentials=DEMO, *, remember=False, base=privateUrl):
                reply = await private("login", {**credentials, "rememberMe": remember}, base=base)
                expect(reply, 200)
                result = reply.json()["result"]
                assert set(result) == {"sid", "expiresIn"}
                assert result["expiresIn"] == (604800 if remember else 28800)
                return result["sid"]

            version = await inspect.fetchval("SHOW server_version_num")
            assert int(version) // 10_000 == 17
            for operation in ("login", "authorize", "logout", "revoke-all"):
                expect(await http.post(webUrl + f"{PREFIX}/{operation}"), 404)
            for operation in ("login", "refresh", "logout"):
                expect(await http.post(webUrl + f"/api/v1/auth/{operation}", json=DEMO), 410, "AUTH_410_WEB_COOKIE_RETIRED")
            schema = (await http.get(webUrl + "/openapi.json")).json()
            assert all(not path.startswith("/internal/") for path in schema["paths"])
            assert (await http.get(privateUrl + "/openapi.json")).status_code == 404
            print("TC-BFFSID-001: public 4101 internal 404; retired 410/no-store/no cookie; OpenAPI private paths 0")

            path = PREFIX + "/login"
            forged = signed(key, path)
            forged["X-MyWeb-Hop-Sig"] = "A" * 43
            for headers in ({}, forged, signed(key, path, aud="public-api"), signed(key, path, tsOffset=120)):
                expect(await private("login", {}, headers=headers), 403, "AUTH_403_FORBIDDEN")
            replay = signed(key, path)
            expect(await private("login", {}, headers=replay), 422, "AUTH_422_INVALID_INPUT")
            expect(await private("login", {}, headers=replay, base=privateWorkerUrl), 403, "AUTH_403_FORBIDDEN")
            for offset in (2, 3):
                expect(await private("login", {**DEMO, "password": "invalid-pass"},
                                     headers=signed(key, path, ip=f"198.51.100.{offset}")), 401)
            denied = await private("login", DEMO, headers=signed(key, path, ip="198.51.100.4"))
            expect(denied, 429, "AUTH_429_RATE_LIMIT")
            assert int(denied.headers["Retry-After"]) > 0
            for suffix in ("a", "b"):
                expect(await private("login", {**DEMO, "username": f"absent-{suffix}@example.test"},
                                     headers=signed(key, path, ip="198.51.100.5")), 401)
            denied = await private("login", {**DEMO, "username": "absent-c@example.test"},
                                   headers=signed(key, path, ip="198.51.100.5"))
            expect(denied, 429, "AUTH_429_RATE_LIMIT")
            assert int(denied.headers["Retry-After"]) > 0
            await controlDb.execute("DELETE FROM T_RATE_LIMIT")
            print("TC-BFFSID-001: missing/forged/audience/skew/replay 403; signed-IP and account limits independently 429")

            controlSignup = await http.post(webUrl + "/api/v1/auth/signup", json={
                "name": "Control Account", "email": CONTROL["username"], "password": CONTROL["password"],
            })
            assert controlSignup.status_code == 201
            sidB = await login(CONTROL, remember=True, base=privateWorkerUrl)
            sid = await login()
            ordinary = await login()
            corruptedSid = await login()
            row = await inspect.fetchrow("SELECT * FROM T_BFF_SESSION WHERE SESSION_ID = $1", keys.sessionId(sid))
            assert row is not None and len(row["session_id"]) == 64 and row["aead_key_id"] == "smoke"
            tokens = unpack(keys, row)
            if any(value in row["ciphertext_txt"] for value in (sid, *tokens.values())):
                pytest.fail("session credential present in ciphertext storage")
            assert abs((row["expire_dt"] - row["insert_dt"]).total_seconds() - 28800) < 1
            assert abs((row["idle_expire_dt"] - row["insert_dt"]).total_seconds() - 1800) < 1
            assert int((row["expire_dt"] - row["idle_expire_dt"]).total_seconds()) == 27000
            remembered = await inspect.fetchrow("SELECT EXPIRE_DT, IDLE_EXPIRE_DT FROM T_BFF_SESSION WHERE SESSION_ID = $1", keys.sessionId(sidB))
            assert remembered and (remembered["expire_dt"] - remembered["idle_expire_dt"]).days == 6
            # Copying a valid ciphertext verbatim to another live row cannot authenticate it.
            corruptedId = keys.sessionId(corruptedSid)
            await controlDb.execute(
                "UPDATE T_BFF_SESSION SET CIPHERTEXT_TXT = $1 WHERE SESSION_ID = $2", row["ciphertext_txt"], corruptedId,
            )
            expect(await private("authorize", {"sid": corruptedSid}), 401)
            assert not await inspect.fetchval("SELECT EXISTS (SELECT 1 FROM T_BFF_SESSION WHERE SESSION_ID = $1)", corruptedId)
            assert await inspect.fetchval(
                "SELECT REASON_CD FROM T_BFF_SESSION_REVOCATION WHERE SCOPE_CD = 'SESSION' AND TARGET_ID = $1",
                corruptedId,
            ) == "SESSION_UNREADABLE"
            print("TC-BFFSID-001: HMAC SID, AES-GCM ciphertext, row-substitution rejection, normal/remember deadlines")

            for deadlineQuery in (
                "UPDATE T_BFF_SESSION SET IDLE_EXPIRE_DT = CLOCK_TIMESTAMP() WHERE SESSION_ID = $1",
                "UPDATE T_BFF_SESSION SET EXPIRE_DT = CLOCK_TIMESTAMP() WHERE SESSION_ID = $1",
            ):
                expiredSid = await login()
                await controlDb.execute(deadlineQuery, keys.sessionId(expiredSid))
                expect(await private("authorize", {"sid": expiredSid}), 401)

            initial = await private("authorize", {"sid": sid})
            expect(initial, 200)
            assert initial.json()["result"]["expiresIn"] > 30
            assert await inspect.fetchval("SELECT GENERATION_CNT FROM T_BFF_SESSION WHERE SESSION_ID = $1", row["session_id"]) == 0
            deadline = await controlDb.fetchval("""
                UPDATE T_BFF_SESSION SET EXPIRE_DT = CLOCK_TIMESTAMP() + INTERVAL '50 seconds'
                 WHERE SESSION_ID = $1 RETURNING EXPIRE_DT
            """, row["session_id"])
            seedPruneLedger = """
                INSERT INTO T_BFF_SESSION_REVOCATION (SCOPE_CD, TARGET_ID, REASON_CD, EXPIRE_DT)
                SELECT 'REFRESH_JTI', 'r2-prune-' || N::TEXT, 'ROTATED', CLOCK_TIMESTAMP() - INTERVAL '1 second'
                  FROM GENERATE_SERIES(1, $1::INTEGER) AS SERIES(N)
            """
            countPruneLedger = "SELECT COUNT(*) FROM T_BFF_SESSION_REVOCATION WHERE TARGET_ID LIKE 'r2-prune-%'"
            await controlDb.execute(seedPruneLedger, 65)
            oldClaims = jwt.decode(tokens["refreshToken"], jwtSecret, algorithms=["HS256"])
            oldClaims["exp"] = int(deadline.timestamp())
            oldRefresh = tokens["refreshToken"] = jwt.encode(oldClaims, jwtSecret, algorithm="HS256")

            async def ageAccess(sessionRow, sessionTokens, remaining):
                claims = jwt.decode(sessionTokens["accessToken"], jwtSecret, algorithms=["HS256"])
                claims["exp"] = int(time.time()) + remaining
                await controlDb.execute(
                    "UPDATE T_BFF_SESSION SET CIPHERTEXT_TXT = $1 WHERE SESSION_ID = $2",
                    repack(keys, sessionRow, {**sessionTokens, "accessToken": jwt.encode(claims, jwtSecret, algorithm="HS256")}),
                    sessionRow["session_id"],
                )

            await ageAccess(row, tokens, 15)
            async with asyncio.TaskGroup() as requests:
                async with controlDb.transaction():
                    await controlDb.fetchrow(
                        "SELECT SESSION_ID FROM T_BFF_SESSION WHERE SESSION_ID = $1 FOR UPDATE", row["session_id"],
                    )
                    first = requests.create_task(private("authorize", {"sid": sid}))
                    second = requests.create_task(private("authorize", {"sid": sid}, base=privateWorkerUrl))
                    await waitForLocks(inspect, 'SELECT SESSION_ID AS "sessionId"', "WHERE USER_ID = (SELECT USER_ID")
            for response in (first.result(), second.result()):
                expect(response, 200)
                result = response.json()["result"]
                assert set(result) == {"accessToken", "tokenType", "expiresIn"}
                assert result["tokenType"] == "bearer" and 30 < result["expiresIn"] <= 300
            if not secrets.compare_digest(first.result().json()["result"]["accessToken"], second.result().json()["result"]["accessToken"]):
                pytest.fail("BFF workers returned different rotated access credentials")
            assert await inspect.fetchval("SELECT GENERATION_CNT FROM T_BFF_SESSION WHERE SESSION_ID = $1", row["session_id"]) == 1
            assert await inspect.fetchval(countPruneLedger) == 33
            for remainingExpiredCount in (1, 0):
                rotated = await inspect.fetchrow("SELECT * FROM T_BFF_SESSION WHERE SESSION_ID = $1", row["session_id"])
                assert rotated is not None
                pair = unpack(keys, rotated)
                consumed = jwt.decode(pair["refreshToken"], jwtSecret, algorithms=["HS256"])
                assert consumed["exp"] <= int(rotated["expire_dt"].timestamp())
                await ageAccess(rotated, pair, -1)
                expect(await private("authorize", {"sid": sid}), 200)
                assert await inspect.fetchval(countPruneLedger) == remainingExpiredCount
                ledgerDeadline = await inspect.fetchval(
                    "SELECT EXPIRE_DT FROM T_BFF_SESSION_REVOCATION WHERE SCOPE_CD = 'REFRESH_JTI' AND TARGET_ID = $1",
                    consumed["jti"],
                )
                assert ledgerDeadline.timestamp() == consumed["exp"] <= deadline.timestamp()
            finalRow = await inspect.fetchrow("SELECT * FROM T_BFF_SESSION WHERE SESSION_ID = $1", row["session_id"])
            assert finalRow is not None and finalRow["generation_cnt"] == 3
            last = jwt.decode(unpack(keys, finalRow)["refreshToken"], jwtSecret, algorithms=["HS256"])
            assert last["exp"] <= int(deadline.timestamp())
            firstLedger = await inspect.fetchrow(
                "SELECT REASON_CD, EXPIRE_DT FROM T_BFF_SESSION_REVOCATION WHERE SCOPE_CD = 'REFRESH_JTI' AND TARGET_ID = $1",
                oldClaims["jti"],
            )
            assert firstLedger and firstLedger["reason_cd"] == "ROTATED"
            assert firstLedger["expire_dt"].timestamp() == oldClaims["exp"] <= deadline.timestamp()
            print("R2 P2-3/P2-4: 15s access rotated once under two-worker PG contention; JWT and ledger capped; prune 65→33→1→0")
            # A second row with the same family exercises full-family rather than SID-only deletion.
            siblingId = keys.sessionId(secrets.token_urlsafe(32))
            await controlDb.execute("""
                INSERT INTO T_BFF_SESSION (SESSION_ID, USER_ID, FAMILY_ID, GENERATION_CNT, CIPHERTEXT_TXT,
                    AEAD_KEY_ID, IDLE_EXPIRE_DT, EXPIRE_DT)
                SELECT $1, USER_ID, FAMILY_ID, GENERATION_CNT, CIPHERTEXT_TXT, AEAD_KEY_ID, IDLE_EXPIRE_DT, EXPIRE_DT
                  FROM T_BFF_SESSION WHERE SESSION_ID = $2
            """, siblingId, row["session_id"])
            expect(await http.post(webUrl + "/api/v1/auth/app/refresh", json={"refreshToken": oldRefresh}), 401)
            assert not await inspect.fetchval("SELECT EXISTS (SELECT 1 FROM T_BFF_SESSION WHERE FAMILY_ID = $1)", row["family_id"])
            assert await inspect.fetchval("SELECT REASON_CD FROM T_BFF_SESSION_REVOCATION WHERE SCOPE_CD = 'FAMILY' AND TARGET_ID = $1", row["family_id"]) == "REFRESH_REUSED"
            expect(await private("authorize", {"sid": sid}), 401)
            expect(await private("authorize", {"sid": ordinary}), 200)
            print("TC-BFFSID-002: two private OS workers blocked in PG; generation 0→1, one consumed JTI; reuse removed whole family")

            appLogin = await http.post(webUrl + "/api/v1/auth/app/login", json=DEMO)
            expect(appLogin, 200)
            appRefresh = {"refreshToken": appLogin.json()["result"]["refreshToken"]}
            async with asyncio.TaskGroup() as requests:
                async with controlDb.transaction():
                    await controlDb.execute("SELECT PG_ADVISORY_XACT_LOCK(2074196001)")
                    one = requests.create_task(http.post(webUrl + "/api/v1/auth/app/refresh", json=appRefresh))
                    two = requests.create_task(http.post(webWorkerUrl + "/api/v1/auth/app/refresh", json=appRefresh))
                    await waitForLocks(inspect, "PG_ADVISORY_XACT_LOCK", "INSERT INTO T_TOKEN")
            for response in (one.result(), two.result()):
                expect(response, 200)
            for tokenName in ("accessToken", "refreshToken"):
                if not secrets.compare_digest(one.result().json()["result"][tokenName], two.result().json()["result"][tokenName]):
                    pytest.fail("App workers returned different rotated credentials")
            assert await inspect.fetchval("SELECT COUNT(*) FROM T_REFRESH_GRACE") == 1
            assert await inspect.fetchval("SELECT COUNT(*) FROM T_TOKEN") == 1
            nextRefresh = one.result().json()["result"]["refreshToken"]
            assert (await http.post(webUrl + "/api/v1/auth/app/logout", json={"refreshToken": nextRefresh})).status_code == 204
            expect(await http.post(webWorkerUrl + "/api/v1/auth/app/refresh", json={"refreshToken": nextRefresh}), 401)
            print("TC-BFFSID-002: two public OS workers blocked in PG; App JSON single-flight one pair/claim/grace; logout rejected reuse")

            async def versionA():
                return await inspect.fetchval("SELECT AUTH_VERSION FROM T_USER WHERE USER_ID = $1", DEMO["username"])

            beforeVersion = await versionA()
            await controlDb.execute(seedPruneLedger, 1)
            expect(await private("logout", {"sid": ordinary}), 204)
            assert await inspect.fetchval(countPruneLedger) == 0
            expect(await private("authorize", {"sid": ordinary}, base=privateWorkerUrl), 401)
            assert await versionA() == beforeVersion
            assert await inspect.fetchval("SELECT COUNT(*) FROM T_BFF_SESSION_REVOCATION WHERE SCOPE_CD = 'SESSION' AND TARGET_ID = $1", keys.sessionId(ordinary)) == 1

            sid1, sid2 = await login(), await login()
            await controlDb.execute(seedPruneLedger, 1)
            expect(await private("revoke-all", {"sid": sid1}), 204)
            assert await inspect.fetchval(countPruneLedger) == 0
            for revoked in (sid1, sid2):
                expect(await private("authorize", {"sid": revoked}, base=privateWorkerUrl), 401)
            assert await versionA() == beforeVersion + 1
            expect(await private("authorize", {"sid": sidB}), 200)

            sid1, sid2 = await login(), await login()
            bearer = (await private("authorize", {"sid": sid1})).json()["result"]["accessToken"]
            changedPassword = "password-after-change"
            changed = await http.post(webUrl + "/api/v1/auth/password-change", headers={
                "Authorization": f"Bearer {bearer}", "Origin": "https://web.localhost:4443",
            }, json={"currentPassword": DEMO["password"], "newPassword": changedPassword})
            assert changed.status_code == 200
            for revoked in (sid1, sid2):
                expect(await private("authorize", {"sid": revoked}, base=privateWorkerUrl), 401)
            assert await versionA() == beforeVersion + 2
            expect(await private("authorize", {"sid": sidB}), 200)

            sid1 = await login({**DEMO, "password": changedPassword})
            sid2 = await login({**DEMO, "password": changedPassword})
            from hashlib import sha256

            resetToken = secrets.token_urlsafe(32)
            nowMs = int(datetime.now(timezone.utc).timestamp() * 1000)
            await controlDb.execute("""
                INSERT INTO T_PASSWORD_RESET_TOKEN (TOKEN_HASH, USER_ID, CREATED_AT_MS, EXPIRES_AT_MS)
                VALUES ($1, $2, $3, $4)
            """, sha256(resetToken.encode()).hexdigest(), DEMO["username"], nowMs, nowMs + 300_000)
            reset = await http.post(webUrl + "/api/v1/auth/password-reset/complete", json={
                "token": resetToken, "newPassword": "password-after-reset",
            })
            assert reset.status_code == 200
            for revoked in (sid1, sid2):
                expect(await private("authorize", {"sid": revoked}, base=privateWorkerUrl), 401)
            assert await versionA() == beforeVersion + 3
            assert await inspect.fetchval("SELECT COUNT(*) FROM T_BFF_SESSION WHERE USER_ID = $1", DEMO["username"]) == 0
            assert await inspect.fetchval("SELECT REASON_CD FROM T_BFF_SESSION_REVOCATION WHERE SCOPE_CD = 'USER' AND USER_ID = $1", DEMO["username"]) == "PASSWORD_RESET"
            expect(await private("authorize", {"sid": sidB}), 200)
            print("TC-BFFSID-002: logout, revoke-all, public change and reset persisted; other account still valid")

            async with asyncio.TaskGroup() as requests:
                async with controlDb.transaction():
                    await controlDb.execute("LOCK TABLE T_HOP_NONCE IN ACCESS EXCLUSIVE MODE")
                    waiting = requests.create_task(private("authorize", {"sid": sidB}))
                    await waitForLocks(inspect, "DELETE FROM T_HOP_NONCE")
                    expect(await private("authorize", {"sid": sid1}), 503, "AUTH_503_DB_NOT_READY")
            expect(waiting.result(), 200)
            expect(await private("authorize", {"sid": sid1}), 401)
            expect(await private("authorize", {"sid": sidB}), 200)
            print("TC-BFFSID-002: real pool exhaustion 503/no-store; restored pool retained revocation and control session")

            # Rotate the actual process key and leave old rows in place for the new listener.
            target = {**DEMO, "password": "password-after-reset"}
            oldAuthorize, oldLogout, oldRevokeAll = await login(target), await login(target), await login(target)
            rotatedEnv = dict(env, MYWEB_SESSION_AEAD_KID="smoke-next", MYWEB_SESSION_AEAD_KEY=b64(secrets.token_bytes(32)))
            with listener("private", rotatedEnv) as (newUrl, _):
                newControl = await login(CONTROL, base=newUrl)
                newTarget = await login(target, base=newUrl)
                beforeRotationRevoke = await versionA()
                for operation, oldSid, status, reason in (
                    ("authorize", oldAuthorize, 401, "SESSION_UNREADABLE"),
                    ("logout", oldLogout, 204, "LOGOUT"),
                ):
                    oldId = keys.sessionId(oldSid)
                    assert await inspect.fetchval("SELECT AEAD_KEY_ID FROM T_BFF_SESSION WHERE SESSION_ID = $1", oldId) == "smoke"
                    expect(await private(operation, {"sid": oldSid}, base=newUrl), status)
                    assert not await inspect.fetchval("SELECT EXISTS (SELECT 1 FROM T_BFF_SESSION WHERE SESSION_ID = $1)", oldId)
                    assert await inspect.fetchval(
                        "SELECT REASON_CD FROM T_BFF_SESSION_REVOCATION WHERE SCOPE_CD = 'SESSION' AND TARGET_ID = $1", oldId,
                    ) == reason
                assert await versionA() == beforeRotationRevoke
                expect(await private("revoke-all", {"sid": oldRevokeAll}, base=newUrl), 204)
                assert await versionA() == beforeRotationRevoke + 1
                assert await inspect.fetchval("SELECT COUNT(*) FROM T_BFF_SESSION WHERE USER_ID = $1", DEMO["username"]) == 0
                expect(await private("authorize", {"sid": newTarget}, base=newUrl), 401)
                expect(await private("authorize", {"sid": newControl}, base=newUrl), 200)
                expect(await private("authorize", {"sid": sidB}), 200)
            print("R2 P2-1: actual AEAD key replacement; old-row authorize 401, logout 204, revoke-all 204; control sessions preserved")

    with (
        listener("public", env, 4101) as web,
        listener("public", env) as webWorker,
        listener("private", env, 4102) as private,
        listener("private", env) as privateWorker,
    ):
        assert len({web[1], webWorker[1], private[1], privateWorker[1]}) == 4
        asyncio.run(scenario(web[0], webWorker[0], private[0], privateWorker[0]))
