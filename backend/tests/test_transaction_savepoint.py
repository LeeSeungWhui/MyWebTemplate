import os
import sys
import pytest


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


@pytest.mark.parametrize("nestedApi", ["savepoint", "decorator"])
def testSavepointPartialRollback(nestedApi):
    from lib import Database as DB
    from lib.Transaction import transaction, savepoint
    from server import app
    from sqlalchemy.exc import IntegrityError
    import anyio

    async def runScenario():
        async with app.router.lifespan_context(app):
            db = DB.dbManagers["main_db"]
            nestedConnection = None
            insertNonce = """
                INSERT INTO T_HOP_NONCE (KEY_ID, NONCE_ID, EXPIRE_DT)
                VALUES (:keyId, :nonceId, CURRENT_TIMESTAMP)
            """

            async def insertDuplicate():
                nonlocal nestedConnection
                nestedConnection = await db.fetchOne("SELECT pg_backend_pid() AS pid")
                await db.execute(insertNonce, {"keyId": "savepoint", "nonceId": "dup"})
                await db.execute(insertNonce, {"keyId": "savepoint", "nonceId": "dup"})

            @transaction("main_db")
            async def doOps():
                outerConnection = await db.fetchOne("SELECT pg_backend_pid() AS pid")
                assert outerConnection is not None
                await db.execute(insertNonce, {"keyId": "savepoint", "nonceId": "keep1"})
                if nestedApi == "decorator":
                    with pytest.raises(IntegrityError):
                        await transaction("main_db")(insertDuplicate)()
                else:
                    async with savepoint("main_db", "sp1"):
                        await insertDuplicate()
                assert nestedConnection == outerConnection
                await db.execute(insertNonce, {"keyId": "savepoint", "nonceId": "keep2"})

            await doOps()
            rows = await db.fetchAll("SELECT NONCE_ID AS value FROM T_HOP_NONCE")
            return [row["value"] for row in (rows or [])]

    assert sorted(anyio.run(runScenario)) == ["keep1", "keep2"]


@pytest.mark.backend_db_free
def testSavepointNameValidation():
    from lib.Transaction import savepoint, TransactionError

    with pytest.raises(TransactionError):
        savepoint("main_db", "sp1; DROP TABLE T_USER;")

    with pytest.raises(TransactionError):
        savepoint("main_db", "1bad")

    sp = savepoint("main_db", "sp_valid_1")
    assert sp.name == "sp_valid_1"
