"""
파일명: backend/tests/test_task_service.py
작성자: LSH
갱신일: 2026-12-25
설명: 업무 서비스의 금액·정렬·태그 변환과 공개 결과 검사
"""

import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock

import pytest

from lib.ServiceError import ServiceError
from service import TaskService

ITEM = {
    "taskId": 1, "taskNm": "업무", "taskDesc": "", "taskSt": "ready", "taskAmt": "1.5", "tagJson": ["qa"],
    "insertDt": "2026-12-24T14:30:00.000+00:00", "updateDt": "2026-12-24T14:30:00.000+00:00",
}


@pytest.mark.parametrize(("field", "value"), [
    ("taskId", 0),
    ("taskSt", "x"),
    ("taskDesc", None),
    *(("taskAmt", value) for value in (1, 1.5, Decimal("1.5"), None, "", "-0", "01", "1.50", "1.", ".5", "+1", "1e3", "NaN", "1\n")),
    ("insertDt", None),
    ("updateDt", 1),
    ("tagJson", [1]),
    ("tagJson", '["qa"]'),
])
def testCheckTaskItemRejectsInvalidValues(field: str, value: Any):
    TaskService.checkTaskItem(ITEM)
    with pytest.raises(ValueError) as caught:
        TaskService.checkTaskItem({**ITEM, field: value})
    assert caught.value.args == ("Invalid task item",)


@pytest.mark.parametrize(("rawAmount", "wire"), [
    (None, "0"), ("0", "0"), ("-0", "0"), ("-0.00", "0"), ("05000", "5000"), ("1.50", "1.5"), ("0.1", "0.1"), ("-12.5", "-12.5"),
    ("100", "100"), ("9" * 30 + "." + "1" * 20, "9" * 30 + "." + "1" * 20),
])
def testAmountInputKeepsItsExactDecimalValue(rawAmount: str | None, wire: str):
    amount = TaskService.normalizeAmount(rawAmount)
    assert amount == Decimal(rawAmount or 0) and TaskService.convertAmount(amount) == wire


@pytest.mark.parametrize(("stored", "wire"), [
    # The former numeric API could store these; the output has no digit limit.
    (Decimal(int(1e40)), "10000000000000000303786028427003666890752"), (Decimal("1E+40"), "1" + "0" * 40),
    (Decimal("1E-30"), "0." + "0" * 29 + "1"), (Decimal("0.300"), "0.3"), (Decimal("-0.0"), "0"),
])
def testStoredAmountIsWrittenWithoutExponentOrRounding(stored: Decimal, wire: str):
    assert TaskService.convertAmount(stored) == wire
    TaskService.checkTaskItem({**ITEM, "taskAmt": wire})


@pytest.mark.parametrize("rawAmount", [
    "", " ", " 1", "1 ", "1\n", "5000-", "1e", "1e3", "1-2", ".", ".5", "5.", "+1", "--1", "-", "1,000", "１２", "1_000", "NaN",
    "Infinity", "9" * 31, "9" * 50, "0." + "1" * 21,
])
def testAmountRejectsEverythingButPlainDecimals(rawAmount: str):
    with pytest.raises(ServiceError) as amountError:
        TaskService.normalizeAmount(rawAmount)
    assert amountError.value.code == "TASK_422_INVALID_INPUT"


def testStatsAddAmountsWithoutContextRounding(monkeypatch):
    # The former numeric API could store any double, so a sum can be far longer than an input may be.
    longAmount = int(1e300)
    rows = [{"taskSt": "ready", "taskCnt": 1, "taskAmtSum": Decimal(longAmount)},
            {"taskSt": "done", "taskCnt": 2, "taskAmtSum": Decimal("0.10")}]
    monkeypatch.setattr(TaskService.DB, "requireManager", lambda: SimpleNamespace(fetchAllQuery=AsyncMock(return_value=rows)))
    stats = asyncio.run(TaskService.getTaskStats("user"))
    assert stats == {
        "totalCount": 3, "totalTaskAmt": f"{longAmount}.1",
        "taskStSummaryList": [
            {"taskSt": "ready", "taskCnt": 1, "taskAmtSum": str(longAmount)},
            {"taskSt": "done", "taskCnt": 2, "taskAmtSum": "0.1"},
        ],
    }
    rows[1]["taskAmtSum"] = Decimal("NaN")
    with pytest.raises(ValueError):
        asyncio.run(TaskService.getTaskStats("user"))


def testDateTextKeepsZoneAndSortsByTime():
    start = datetime(2026, 12, 24, 14, 30, tzinfo=timezone.utc)
    texts = [TaskService.convertDt(start + timedelta(milliseconds=step)) for step in (0, 1, 500)]
    assert texts[0] == "2026-12-24T14:30:00.000+00:00"
    assert texts == sorted(texts)
