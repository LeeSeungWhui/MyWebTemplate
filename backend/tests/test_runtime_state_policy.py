"""Regression coverage for runtime-store policy and malformed Argon2id records."""

import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from lib import Database as DB
from lib.Auth import verifyPassword
from lib.Idempotency import runIdempotentWrite
from lib.ServiceError import ServiceError

DAMAGED_ARGON2 = (
    pytest.param("$argon2id$v=19$m=65536,t=3,p=4$!salt$YWJj", id="bad-salt"),
    pytest.param("$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRmb3J0ZXN0cw$!digest", id="bad-digest"),
    pytest.param("$argon2id$v=19$m=broken,t=3,p=4$c29tZXNhbHRmb3J0ZXN0cw$YWJj", id="invalid-parameter"),
    pytest.param("$argon2id$v=19$m=0,t=0,p=0$c29tZXNhbHRmb3J0ZXN0cw$YWJj", id="zero-parameters"),
)
LOGIN = "/api/v1/auth/app/login"
DEMO_USER = "demo@demo.demo"
SYNTHETIC_PASSWORD = "synthetic-test-password"


@pytest.mark.parametrize(("secret", "dbType", "reason"), (
    pytest.param(None, "postgresql", "MYWEB_STATE_TAG_SECRET", id="missing-key"),
    pytest.param("한" * 10, "postgresql", "MYWEB_STATE_TAG_SECRET", id="short-utf8-key"),
    pytest.param("한" * 10 + "ab", "sqlite", "SQLite requires APP_ENV=test", id="non-postgres"),
))
def test_production_startup_rejects_invalid_runtime_state_before_connection(monkeypatch, secret, dbType, reason):
    import server
    from lib.RuntimeState import RuntimeStateConfigurationError

    monkeypatch.setenv("APP_ENV", "prod")
    if secret is None:
        monkeypatch.delenv("MYWEB_STATE_TAG_SECRET", raising=False)
    else:
        monkeypatch.setenv("MYWEB_STATE_TAG_SECRET", secret)
    primary = server.getConfig()["DATABASE"]
    if dbType == "sqlite":
        monkeypatch.setitem(primary, "type", "sqlite")
        monkeypatch.setitem(primary, "database", ":memory:")
    monkeypatch.setattr(server, "DatabaseManager", lambda _url: pytest.fail("invalid runtime policy attempted a connection"))
    expected = RuntimeError if dbType == "sqlite" else RuntimeStateConfigurationError
    with pytest.raises(expected, match=reason) as caught:
        with TestClient(server.app):
            pytest.fail("invalid production runtime state unexpectedly started")
    assert secret is None or secret not in str(caught.value)


@pytest.mark.backend_integration
def test_missing_state_key_distinguishes_readyz_and_auth_from_database_failure(monkeypatch, caplog):
    from server import app

    async def verify():
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver",
        ) as client:
            manager = DB.getManager()
            assert manager is not None
            assert (await client.get("/readyz")).status_code == 200
            monkeypatch.delenv("MYWEB_STATE_TAG_SECRET", raising=False)
            notReady = await client.get("/readyz")
            assert notReady.status_code == 503 and notReady.json()["code"] == "OBS_503_NOT_READY"
            assert notReady.json()["result"]["db"] == "skipped"
            assert notReady.headers["Cache-Control"] == "no-store"
            payload = {"username": DEMO_USER, "password": SYNTHETIC_PASSWORD}
            invalid = await client.post(LOGIN, json=payload)
            assert invalid.status_code == 503 and invalid.json()["code"] == "AUTH_503_RUNTIME_CONFIG"
            assert invalid.json()["message"] == "서버 설정이 올바르지 않습니다"

            async def mustNotWrite():
                pytest.fail("invalid idempotency configuration attempted a write")

            with pytest.raises(ServiceError, match="IDEMPOTENCY_503_RUNTIME_CONFIG"):
                await runIdempotentWrite("test.config", "test-state-config", {}, mustNotWrite, accept=lambda result: None, sensitive=True)
            assert any("invalid runtime state configuration: MYWEB_STATE_TAG_SECRET" in r.getMessage() for r in caplog.records)
            monkeypatch.setenv("MYWEB_STATE_TAG_SECRET", "한" * 10 + "ab")  # exactly 32 UTF-8 bytes
            assert (await client.get("/readyz")).status_code == 200
            await manager.disconnect()
            unavailable = await client.post(LOGIN, json=payload)
            assert unavailable.status_code == 503 and unavailable.json()["code"] == "DB_503_NOT_READY"

    asyncio.run(verify())


@pytest.mark.parametrize("damagedHash", DAMAGED_ARGON2)
def test_pwdlib_invalid_argon2_returns_false_without_logging_input(damagedHash, caplog):
    assert asyncio.run(verifyPassword(SYNTHETIC_PASSWORD, damagedHash)) is False
    assert any("password hash verification failed:" in message for message in caplog.messages)
    leaked = damagedHash in caplog.text or SYNTHETIC_PASSWORD in caplog.text
    assert not leaked


@pytest.mark.backend_integration
@pytest.mark.parametrize("damagedHash", DAMAGED_ARGON2)
def test_login_keeps_failed_reservation_on_invalid_argon2(monkeypatch, damagedHash):
    from server import app

    async def verify():
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver",
        ) as client:
            manager = DB.getManager()
            assert manager is not None
            await manager.execute(
                "UPDATE T_USER SET USER_PW = :userPw WHERE USER_ID = :userId",
                {"userPw": damagedHash, "userId": DEMO_USER},
            )
            payload = {"username": DEMO_USER, "password": SYNTHETIC_PASSWORD}
            denied = await client.post(LOGIN, json=payload)
            assert denied.status_code == 401 and denied.json()["code"] == "AUTH_401_INVALID"
            limited = await client.post(LOGIN, json=payload)
            assert limited.status_code == 429 and int(limited.headers["Retry-After"]) > 0
            counts = await manager.fetchOne('SELECT COUNT(*) AS "n", SUM(HIT_CNT) AS "hitCnt" FROM T_RATE_LIMIT')
            assert counts == {"n": 2, "hitCnt": 2}

    monkeypatch.setenv("AUTH_RATE_LIMIT", "1")
    asyncio.run(verify())
