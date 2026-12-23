import asyncio
import os
import sys
from contextlib import AsyncExitStack

import pytest

from lib.ServiceError import ServiceError


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def testParseTagListTreatsExcessivelyNestedJsonAsText():
    from service.DashboardService import parseTagList

    tag = "[" * 100_000
    assert parseTagList(tag) == [tag]


def testCreateDataTemplateFailsClosedWhenInsertIdMissing(monkeypatch):
    from service import DashboardService
    from lib import Database as DB

    class FakeManager:
        dialectName = "sqlite"

        class _FakeTxContext:
            async def __aenter__(self):
                return self

            async def __aexit__(self, exc_type, exc, tb):
                return False

        def transaction(self, **kwargs):
            return self._FakeTxContext()

        def __init__(self):
            self.fetchQueryCalls = []

        async def executeQuery(self, queryName, binds):
            assert queryName == "dashboard.create"
            return None

        async def fetchOneQuery(self, queryName, binds):
            self.fetchQueryCalls.append((queryName, dict(binds)))
            return None

    fakeDb = FakeManager()
    monkeypatch.setattr(DB, "getManager", lambda _name=None: fakeDb)
    monkeypatch.setitem(DB.dbManagers, "main_db", fakeDb)

    async def create():
        async with AsyncExitStack() as scope:
            await DashboardService.createDataTemplate(
                {
                    "dataNm": "후보 조회 테스트",
                    "dataDesc": "insert id 없음 fallback",
                    "statCd": "ready",
                    "amt": 1000,
                    "tagJson": ["qa", "fallback"],
                },
                userId="demo@demo.demo",
                scope=scope,
            )

    with pytest.raises(ServiceError) as createError:
        asyncio.run(create())

    assert createError.value.code == "DASH_500_CREATE_FAILED"
    queryNameList = [call[0] for call in fakeDb.fetchQueryCalls]
    assert "dashboard.findCreatedCandidate" not in queryNameList


@pytest.mark.parametrize(("field", "value"), [
    ("statCd", "x"),
    ("amt", float("nan")),
    ("amt", float("inf")),
    ("regDt", 1),
    ("tagJson", [1]),
])
def testCheckDashboardItemRejectsInvalidValues(field, value):
    from service.DashboardService import checkDashboardItem

    item = {
        "dataNo": 1,
        "dataNm": "업무",
        "dataDesc": "",
        "statCd": "ready",
        "amt": 1.5,
        "tagJson": ["qa"],
        "regDt": None,
    }
    item[field] = value
    with pytest.raises(ValueError) as caught:
        checkDashboardItem(item)
    assert caught.value.args == ("Invalid dashboard item",)
