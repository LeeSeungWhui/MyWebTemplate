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
    from service.TransactionService import ensureTables
    import anyio

    async def runScenario():
        async with app.router.lifespan_context(app):
            db = DB.dbManagers["main_db"]
            nestedConnection = None

            async def insertDuplicate():
                nonlocal nestedConnection
                nestedConnection = await db.fetchOne("SELECT pg_backend_pid() AS pid")
                await db.execute("INSERT INTO T_TEST_TRANSACTION (VALUE) VALUES (:val)", {"val": "dup"})
                await db.execute("INSERT INTO T_TEST_TRANSACTION (VALUE) VALUES (:val)", {"val": "dup"})

            @transaction("main_db")
            async def doOps():
                await ensureTables()
                outerConnection = await db.fetchOne("SELECT pg_backend_pid() AS pid")
                assert outerConnection is not None
                await db.execute("INSERT INTO T_TEST_TRANSACTION (VALUE) VALUES (:val)", {"val": "keep1"})
                if nestedApi == "decorator":
                    with pytest.raises(IntegrityError):
                        await transaction("main_db")(insertDuplicate)()
                else:
                    async with savepoint("main_db", "sp1"):
                        await insertDuplicate()
                assert nestedConnection == outerConnection
                await db.execute("INSERT INTO T_TEST_TRANSACTION (VALUE) VALUES (:val)", {"val": "keep2"})

            await doOps()
            rows = await db.fetchAll("SELECT VALUE AS value, COUNT(*) as cnt FROM T_TEST_TRANSACTION GROUP BY VALUE")
            return {row["value"]: row["cnt"] for row in (rows or [])}

    countsByValue = anyio.run(runScenario)
    assert countsByValue.get("keep1") == 1
    assert countsByValue.get("keep2") == 1
    assert "dup" not in countsByValue


@pytest.mark.backend_db_free
def testSavepointNameValidation():
    from lib.Transaction import savepoint, TransactionError

    with pytest.raises(TransactionError):
        savepoint("main_db", "sp1; DROP TABLE T_USER;")

    with pytest.raises(TransactionError):
        savepoint("main_db", "1bad")

    sp = savepoint("main_db", "sp_valid_1")
    assert sp.name == "sp_valid_1"
