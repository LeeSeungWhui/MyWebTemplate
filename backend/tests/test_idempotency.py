"""Regression tests for atomic business writes, journal replay and rollback."""

import asyncio

import httpx
import pytest

from lib import Database as DB
from lib.Idempotency import buildIdempotencyPayloadDigest, normalizeIdempotencyKey
from lib.ServiceError import ServiceError


def test_key_validation():
    assert normalizeIdempotencyKey(None) is None
    assert normalizeIdempotencyKey("  idem-key:1234  ") == "idem-key:1234"
    with pytest.raises(ServiceError, match="IDEMPOTENCY_422_INVALID_INPUT"):
        normalizeIdempotencyKey("short")


def test_digest_compares_normalized_payload_and_scope():
    left = buildIdempotencyPayloadDigest("scopeA", {"b": 2, "a": 1})
    assert left == buildIdempotencyPayloadDigest("scopeA", {"a": 1, "b": 2})
    assert left != buildIdempotencyPayloadDigest("scopeB", {"a": 1, "b": 2})


@pytest.mark.backend_integration
def test_postgres_concurrent_signup_replays_one_committed_write(monkeypatch):
    from server import app
    from service import AuthService

    async def verify():
        entered, release = asyncio.Event(), asyncio.Event()
        write = AuthService.signupInTransaction
        writes = 0

        async def holdFirstWrite(*args):
            nonlocal writes
            writes += 1
            entered.set()
            await release.wait()
            return await write(*args)

        monkeypatch.setattr(AuthService, "signupInTransaction", holdFirstWrite)
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver",
        ) as client:
            path = "/api/v1/auth/signup"
            payload = {"email": "journal@example.test", "name": "Journal", "password": "합성암호-테스트"}
            headers = {"Idempotency-Key": "journal-concurrency"}
            async with asyncio.TaskGroup() as group:
                first = group.create_task(client.post(path, json=payload, headers=headers))
                await asyncio.wait_for(entered.wait(), 5)
                second = group.create_task(client.post(path, json=payload, headers=headers))
                release.set()
            firstResponse, secondResponse = first.result(), second.result()
            assert firstResponse.status_code == secondResponse.status_code == 201
            assert firstResponse.json()["result"] == secondResponse.json()["result"]
            assert (await client.post(path, json=payload, headers=headers)).status_code == 201
            mismatch = await client.post(path, json={**payload, "password": "다른합성암호-테스트"}, headers=headers)
            assert mismatch.status_code == 409
            assert mismatch.json()["code"] == "IDEMPOTENCY_409_PAYLOAD_MISMATCH"
            assert writes == 1
            manager = DB.getManager()
            assert manager is not None
            assert await manager.fetchOne("SELECT COUNT(*) AS count FROM T_USER WHERE USER_ID = :id", {"id": payload["email"]}) == {"count": 1}
            state = await manager.fetchOne(
                "SELECT COUNT(*) AS count FROM T_REQUEST_IDEMPOTENCY WHERE STATUS_CD = :status", {"status": "done"},
            )
            assert state == {"count": 1}

    asyncio.run(verify())


@pytest.mark.backend_integration
def test_postgres_journal_completion_failure_rolls_back_signup(monkeypatch):
    from server import app
    from service import AuthService

    async def verify():
        async with app.router.lifespan_context(app):
            manager = DB.getManager()
            assert manager is not None
            execute = manager.executeQuery

            async def failCompletion(query, values=None):
                if query == "idempotency.completeEntry":
                    raise ServiceError("DB_503_NOT_READY")
                return await execute(query, values)

            payload = {"email": "journal-rollback@example.test", "name": "Rollback", "password": "test-only-password"}
            with monkeypatch.context() as patch:
                patch.setattr(manager, "executeQuery", failCompletion)
                with pytest.raises(ServiceError, match="DB_503_NOT_READY"):
                    await AuthService.signup(payload, "journal-rollback")
            assert await manager.fetchOneQuery("auth.userByUsername", {"u": payload["email"]}) is None
            assert await manager.fetchOne("SELECT COUNT(*) AS count FROM T_REQUEST_IDEMPOTENCY") == {"count": 0}
            assert (await AuthService.signup(payload, "journal-rollback"))["userId"] == payload["email"]

    asyncio.run(verify())
