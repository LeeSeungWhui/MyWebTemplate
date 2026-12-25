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
            payload = {"emailTxt": "journal@example.test", "userNm": "Journal", "password": "합성암호-테스트"}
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
            assert await manager.fetchOne("SELECT COUNT(*) AS count FROM T_USER WHERE USER_ID = :id", {"id": payload["emailTxt"]}) == {"count": 1}
            state = await manager.fetchOne(
                "SELECT COUNT(*) AS count FROM T_REQUEST_IDEMPOTENCY WHERE REQUEST_ST = :status", {"status": "done"},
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

            payload = {"emailTxt": "journal-rollback@example.test", "userNm": "Rollback", "password": "test-only-password"}
            with monkeypatch.context() as patch:
                patch.setattr(manager, "executeQuery", failCompletion)
                with pytest.raises(ServiceError, match="DB_503_NOT_READY"):
                    await AuthService.signup(payload, "journal-rollback")
            assert await manager.fetchOneQuery("auth.userByUsername", {"u": payload["emailTxt"]}) is None
            assert await manager.fetchOne("SELECT COUNT(*) AS count FROM T_REQUEST_IDEMPOTENCY") == {"count": 0}
            assert (await AuthService.signup(payload, "journal-rollback"))["userId"] == payload["emailTxt"]

    asyncio.run(verify())


@pytest.mark.backend_integration
def test_postgres_task_write_commits_all_or_nothing(monkeypatch):
    from lib.Auth import createAccessToken
    from server import app
    from service import DashboardService

    async def verify():
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, raise_app_exceptions=False), base_url="http://testserver",
        ) as client:
            manager = DB.requireManager()
            headers = {"Idempotency-Key": "task-all-or-nothing",
                       "Authorization": f"Bearer {createAccessToken({'sub': 'demo@demo.demo'}).accessToken}"}

            async def create():
                response = await client.post("/api/v1/dashboard", json={"dataNm": "원자성", "statCd": "ready"}, headers=headers)
                rows = await manager.fetchOne(
                    "SELECT (SELECT COUNT(*) FROM T_DATA) AS tasks, (SELECT COUNT(*) FROM T_REQUEST_IDEMPOTENCY) AS entries",
                )
                return response, rows

            def reject(item):
                raise ValueError("Invalid dashboard item")

            with monkeypatch.context() as patch:
                patch.setattr(DashboardService, "checkDashboardItem", reject)
                rejected, rows = await create()
            assert rejected.status_code == 500 and rows == {"tasks": 0, "entries": 0}

            execute = manager.executeQuery

            async def loseConnectionBeforeCommit(query, values=None):
                result = await execute(query, values)
                if query == "idempotency.completeEntry":
                    session = await manager.fetchOne("SELECT PG_BACKEND_PID() AS pid")
                    assert session is not None
                    async with manager.requireEngine().connect() as other:
                        await other.exec_driver_sql(f"SELECT PG_TERMINATE_BACKEND({session['pid']}, 5000)")
                return result

            with monkeypatch.context() as patch:
                patch.setattr(manager, "executeQuery", loseConnectionBeforeCommit)
                lost, rows = await create()
            assert lost.status_code == 503 and lost.json()["code"] == "DB_503_NOT_READY"
            assert rows == {"tasks": 0, "entries": 0}

            created, rows = await create()
            assert created.status_code == 201 and rows == {"tasks": 1, "entries": 1}
            replayed, rows = await create()
            assert replayed.json()["result"] == created.json()["result"] and rows == {"tasks": 1, "entries": 1}
            await manager.execute("UPDATE T_REQUEST_IDEMPOTENCY SET RESPONSE_JSON = :damaged", {"damaged": '{"dataNo": 1}'})
            damaged, rows = await create()
            assert damaged.status_code == 500 and damaged.json()["code"] == "HTTP_500_INTERNAL"
            assert rows == {"tasks": 1, "entries": 1}

    asyncio.run(verify())
