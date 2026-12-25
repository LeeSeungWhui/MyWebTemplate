"""
파일명: backend/tests/test_task_service.py
작성자: LSH
갱신일: 2026-12-25
설명: 업무 서비스의 금액·정렬·태그 변환과 공개 결과 검사
"""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

import pytest

from lib.ServiceError import ServiceError
from service import TaskService

ITEM = {
    "taskId": 1, "taskNm": "업무", "taskDesc": "", "taskSt": "ready", "taskAmt": 1.5, "tagJson": ["qa"],
    "insertDt": "2026-12-24T14:30:00.000+00:00", "updateDt": "2026-12-24T14:30:00.000+00:00",
}


@pytest.mark.parametrize(("field", "value"), [
    ("taskId", 0),
    ("taskSt", "x"),
    ("taskDesc", None),
    ("taskAmt", float("nan")),
    ("taskAmt", float("inf")),
    ("taskAmt", Decimal("1.5")),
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


@pytest.mark.parametrize(("rawAmount", "stored", "wire"), [
    (None, "0", 0), (0.1, "0.1", 0.1), (3, "3", 3), (3.0, "3", 3), (-0.0, "0", 0), (-12.5, "-12.5", -12.5),
    (9007199254740993, "9007199254740993", 9007199254740993), (1e22, "10000000000000000000000", 10**22),
])
def testAmountKeepsItsExactDecimalValue(rawAmount: Any, stored: str, wire: int | float):
    amount = TaskService.normalizeAmount(rawAmount)
    assert str(amount) == stored
    converted = TaskService.convertAmount(amount)
    assert converted == wire and type(converted) is type(wire)


@pytest.mark.parametrize("rawAmount", [float("nan"), float("inf"), float("-inf"), 10**400, True, "1"])
def testAmountRejectsUnstorableValues(rawAmount: Any):
    with pytest.raises(ServiceError) as amountError:
        TaskService.normalizeAmount(rawAmount)
    assert amountError.value.code == "TASK_422_INVALID_INPUT"


def testDateTextKeepsZoneAndSortsByTime():
    start = datetime(2026, 12, 24, 14, 30, tzinfo=timezone.utc)
    texts = [TaskService.convertDt(start + timedelta(milliseconds=step)) for step in (0, 1, 500)]
    assert texts[0] == "2026-12-24T14:30:00.000+00:00"
    assert texts == sorted(texts)
