"""커밋이 끝나야만 성공으로 보고하는 @transaction() 계약."""

import asyncio
import logging
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest

from lib import Transaction
from lib.ServiceError import ServiceError


@pytest.fixture
def database(monkeypatch):
    """DB 없이 커밋과 롤백의 순서만 기록한다."""
    db = SimpleNamespace(events=[], commitError=None)

    @asynccontextmanager
    async def scope(*, isolation=None):
        db.events.append("begin")
        try:
            yield
        except BaseException:
            db.events.append("rollback")
            raise
        if db.commitError:
            raise db.commitError
        db.events.append("commit")

    db.transaction = scope
    monkeypatch.setattr(Transaction.DB, "requireManager", lambda: db)
    return db


def testResultIsReturnedOnlyAfterCommit(database):
    @Transaction.transaction()
    async def operation(value, *, suffix):
        database.events.append("write")
        return value + suffix

    assert asyncio.run(operation("saved", suffix="!")) == "saved!"
    assert database.events == ["begin", "write", "commit"]


def testCommitFailurePropagatesWithoutRetryOrSuccessLog(database, caplog):
    @Transaction.transaction()
    async def operation():
        database.events.append("write")
        return "must-not-return"

    database.commitError = RuntimeError("commit failed")
    with caplog.at_level(logging.INFO), pytest.raises(RuntimeError, match="commit failed"):
        asyncio.run(operation())
    assert database.events == ["begin", "write"]
    assert "tx.commit" not in caplog.text and "tx.rollback" in caplog.text


@pytest.mark.parametrize(("error", "level"), [
    (ServiceError("DASH_404_NOT_FOUND"), logging.INFO),
    (ServiceError("DB_503_NOT_READY"), logging.ERROR),
    (ServiceError("UNREGISTERED"), logging.ERROR),
    (ValueError("private-value"), logging.ERROR),
    (asyncio.CancelledError(), logging.ERROR),
])
def testRollbackKeepsTheErrorAndAlertsOnlyOnFailures(database, caplog, error, level):
    @Transaction.transaction()
    async def operation():
        raise error

    with caplog.at_level(logging.INFO), pytest.raises(type(error)):
        asyncio.run(operation())
    assert database.events == ["begin", "rollback"]
    records = [record for record in caplog.records if "tx.rollback" in record.message]
    assert [record.levelno for record in records] == [level]
    assert "private-value" not in records[0].message


def testDatabaseIsResolvedWhenTheFunctionRuns(monkeypatch):
    monkeypatch.setattr(Transaction.DB, "getManager", lambda: None)

    @Transaction.transaction()
    async def operation():
        pytest.fail("ran without a database")

    with pytest.raises(ServiceError, match="DB_503_NOT_READY"):
        asyncio.run(operation())
