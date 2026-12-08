"""Only unavailable connections are translated at transaction acquisition."""

import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest
from sqlalchemy.exc import DBAPIError, TimeoutError as PoolTimeoutError

from lib.Database import DatabaseManager
from lib.ServiceError import ServiceError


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
        assert failure.value.code == "DB_NOT_READY"
        assert failure.value.__cause__ is driverError
    else:
        assert failure.value is driverError
    assert released == ([True] if stage == "begin" else [])
