"""Exercise statement binding, scoped savepoints, and pool shutdown without PostgreSQL."""

import asyncio

import pytest
from sqlalchemy.exc import IntegrityError

from lib.Database import DatabaseManager, dbManagers
from lib.ServiceError import ServiceError
from lib.Transaction import transaction


def testSqliteReturningWritesPersistAndBindsIgnoreLookalikes():
    async def exercise():
        manager = DatabaseManager("sqlite+aiosqlite:///:memory:")
        await manager.connect()
        try:
            await manager.execute(
                "CREATE TABLE scratch (id INTEGER PRIMARY KEY, label TEXT)"
            )
            row = await manager.fetchOne(
                "INSERT INTO scratch (label) VALUES (:label) RETURNING id, ':fake' AS marker /* :ignored */",
                {"label": "expected"},
            )
            assert row == {"id": 1, "marker": ":fake"}
            assert await manager.fetchAll("SELECT label FROM scratch") == [
                {"label": "expected"}
            ]
        finally:
            await manager.disconnect()
        with pytest.raises(ServiceError) as error:
            await manager.fetchOne("SELECT 1")
        assert error.value.code == "DB_503_NOT_READY"

    asyncio.run(exercise())


def testNestedDecoratorRollsBackOnlyItsOwnWrites(monkeypatch):
    manager = DatabaseManager("sqlite+aiosqlite:///:memory:")
    monkeypatch.setitem(dbManagers, "nested_test", manager)

    async def insert(value: str):
        await manager.execute(
            "INSERT INTO scratch (label) VALUES (:label)", {"label": value}
        )

    @transaction("nested_test")
    async def nested():
        await insert("rejected")
        await insert("rejected")

    @transaction("nested_test")
    async def outer():
        await insert("first")
        with pytest.raises(IntegrityError):
            await nested()
        await insert("last")

    @transaction("nested_test")
    async def successfulNested():
        await insert("must-roll-back")

    @transaction("nested_test")
    async def failingOuter():
        await successfulNested()
        raise RuntimeError("outer rollback")

    async def exercise():
        await manager.connect()
        try:
            await manager.execute("CREATE TABLE scratch (label TEXT UNIQUE)")
            await outer()
            with pytest.raises(RuntimeError, match="outer rollback"):
                await failingOuter()
            assert await manager.fetchAll(
                "SELECT label FROM scratch ORDER BY ROWID"
            ) == [{"label": "first"}, {"label": "last"}]
        finally:
            await manager.disconnect()

    asyncio.run(exercise())
