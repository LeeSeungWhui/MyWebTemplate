"""Only unavailable connections are translated at transaction acquisition."""

import asyncio
import traceback
import uuid
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest
from sqlalchemy.exc import DBAPIError, TimeoutError as PoolTimeoutError

from lib.Database import DatabaseManager, getManager, isUniqueViolationError
from lib.ServiceError import ServiceError


class PostgresFailure(Exception):
    def __init__(self, sqlstate):
        super().__init__(sqlstate)
        self.sqlstate = sqlstate


@pytest.mark.parametrize("stage", ["checkout", "begin", "savepoint"])
@pytest.mark.parametrize(
    "driverError, mapped",
    [
        (PoolTimeoutError("pool exhausted"), True),
        (OSError("unavailable socket"), True),
        (
            DBAPIError(
                None, None, OSError("connection lost"), connection_invalidated=True
            ),
            True,
        ),
        (DBAPIError(None, None, PostgresFailure("53300")), True),
        (DBAPIError(None, None, PostgresFailure("57014")), True),
        (DBAPIError(None, None, PostgresFailure("42P01")), False),
        (DBAPIError(None, None, ValueError("invalid SQL")), False),
    ],
)
def testTransactionMapsUnavailableDriverFailures(
    monkeypatch, stage, driverError, mapped
):
    manager = DatabaseManager("postgresql+asyncpg://127.0.0.1/fixture_test")
    released = []

    @asynccontextmanager
    async def begin():
        raise driverError
        yield

    connection = SimpleNamespace(begin=begin, begin_nested=begin)

    @asynccontextmanager
    async def checkout():
        if stage == "checkout":
            raise driverError
        try:
            yield connection
        finally:
            released.append(True)

    monkeypatch.setattr(
        manager, "requireEngine", lambda: SimpleNamespace(connect=checkout)
    )
    if stage == "savepoint":
        monkeypatch.setattr(manager, "activeConnection", lambda: connection)

    async def exercise():
        async with manager.transaction():
            pytest.fail("Transaction body must not run after acquisition fails.")

    with pytest.raises(ServiceError if mapped else DBAPIError) as failure:
        asyncio.run(exercise())
    if mapped:
        assert isinstance(failure.value, ServiceError)
        assert failure.value.code == "DB_503_NOT_READY"
        assert failure.value.__cause__ is driverError
    else:
        assert failure.value is driverError
    assert released == ([True] if stage == "begin" else [])


@pytest.mark.backend_integration
def testFailedRowValuesNeverReachTheTraceback():
    from server import app

    userId, passwordHash = (uuid.uuid4().hex for _ in range(2))

    async def exercise():
        async with app.router.lifespan_context(app):
            manager = getManager()
            assert manager is not None
            insert = "INSERT INTO T_USER (USER_ID, PASSWORD_HASH_TXT, USER_NM, EMAIL_TXT) VALUES (:userId, :passwordHashTxt, '시험', :userId)"
            with pytest.raises(DBAPIError) as missing:
                await manager.execute(insert, {"userId": userId, "passwordHashTxt": None})
            with pytest.raises(DBAPIError) as duplicate:
                async with manager.transaction():
                    for _ in range(2):
                        await manager.execute(insert, {"userId": userId, "passwordHashTxt": passwordHash})
        return missing.value, duplicate.value

    missing, duplicate = asyncio.run(exercise())
    assert isUniqueViolationError(duplicate) and not isUniqueViolationError(missing)
    for error in (missing, duplicate):
        logged = "".join(traceback.format_exception(error))
        assert "violates" in logged and userId not in logged and passwordHash not in logged
