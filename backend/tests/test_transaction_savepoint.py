"""PostgreSQL에서 중첩 트랜잭션과 격리 수준을 확인한다."""

import asyncio

import pytest
from sqlalchemy.exc import IntegrityError

from lib import Database as DB
from lib.Transaction import transaction

INSERT_NONCE = """
    INSERT INTO T_HOP_NONCE (KEY_ID, NONCE_ID, EXPIRE_DT)
    VALUES (:keyId, :nonceId, CURRENT_TIMESTAMP)
"""


def testNestedTransactionRollsBackOnlyItsOwnWritesOnTheSameConnection():
    from server import app

    async def runScenario():
        async with app.router.lifespan_context(app):
            db = DB.requireManager()
            sessions = []

            async def insert(nonceId):
                sessions.append(await db.fetchOne("SELECT PG_BACKEND_PID() AS pid"))
                await db.execute(INSERT_NONCE, {"keyId": "savepoint", "nonceId": nonceId})

            @transaction()
            async def rejected():
                await insert("dup")
                await insert("dup")

            @transaction()
            async def outer():
                await insert("keep1")
                with pytest.raises(IntegrityError):
                    await rejected()
                await insert("keep2")

            await outer()
            assert all(session == sessions[0] for session in sessions)
            return await db.fetchAll("SELECT NONCE_ID AS value FROM T_HOP_NONCE ORDER BY NONCE_ID")

    assert asyncio.run(runScenario()) == [{"value": "keep1"}, {"value": "keep2"}]


def testIsolationAppliesToTheOuterTransactionOnly():
    from server import app

    async def readIsolation():
        return await DB.requireManager().fetchOne("SELECT CURRENT_SETTING('transaction_isolation') AS level")

    async def runScenario():
        async with app.router.lifespan_context(app):
            serializable = transaction(isolation="SERIALIZABLE")(readIsolation)
            assert await serializable() == {"level": "serializable"}
            assert await transaction()(readIsolation)() == {"level": "read committed"}
            with pytest.raises(ValueError, match="isolation"):
                await transaction()(serializable)()

    asyncio.run(runScenario())
