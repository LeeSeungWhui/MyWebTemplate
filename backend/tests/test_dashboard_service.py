import os
import sys

import pytest


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def testParseTagListTreatsExcessivelyNestedJsonAsText():
    from service.DashboardService import parseTagList

    tag = "[" * 100_000
    assert parseTagList(tag) == [tag]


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
