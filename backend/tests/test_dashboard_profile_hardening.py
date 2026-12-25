import math
import os
import sys
from pathlib import Path

import pytest


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def testDashboardPartialUpdatePayloadUsesPresenceFlags():
    from service import DashboardService

    statusPatch = DashboardService.buildUpdatePayload({"statCd": "done"})
    titlePatch = DashboardService.buildUpdatePayload({"dataNm": "새 제목"})

    assert statusPatch == {
        "setDataNm": False,
        "dataNm": None,
        "setDataDesc": False,
        "dataDesc": None,
        "setStatCd": True,
        "statCd": "done",
        "setAmt": False,
        "amt": None,
        "setTagJson": False,
        "tagJson": None,
    }
    assert titlePatch["setDataNm"] is True
    assert titlePatch["dataNm"] == "새 제목"
    assert titlePatch["setStatCd"] is False
    assert titlePatch["statCd"] is None


def testDashboardUpdateSqlKeepsOmittedColumnsAndOwnerScope():
    queryText = (Path(baseDir) / "query" / "dashboard.sql").read_text(encoding="utf-8")

    assert "CASE WHEN :setDataNm THEN :dataNm ELSE DATA_NM END" in queryText
    assert "CASE WHEN :setStatCd THEN :statCd ELSE STAT_CD END" in queryText
    assert "CASE WHEN :setTagJson THEN :tagJson ELSE TAG_JSON END" in queryText
    assert "AND USER_ID = :userId" in queryText
    assert "dashboard.findCreatedCandidate" not in queryText
    assert 'RETURNING DATA_NO AS "dataNo"' in queryText
    assert 'dashboard.deleteReturning' in queryText


def testProfileNotificationPayloadUsesIndependentPresenceFlags():
    from service import ProfileService

    emailPatch = ProfileService.buildProfileUpdatePayload(
        "demo@demo.demo",
        {"notifyEmail": True},
    )
    smsPatch = ProfileService.buildProfileUpdatePayload(
        "demo@demo.demo",
        {"notifySms": True},
    )

    assert emailPatch["setNotifyEmail"] is True
    assert emailPatch["notifyEmail"] == 1
    assert emailPatch["setNotifySms"] is False
    assert emailPatch["notifySms"] is None
    assert smsPatch["setNotifyEmail"] is False
    assert smsPatch["notifyEmail"] is None
    assert smsPatch["setNotifySms"] is True
    assert smsPatch["notifySms"] == 1


def testProfileUpdateSqlKeepsOmittedNotificationColumns():
    queryText = (Path(baseDir) / "query" / "profile.sql").read_text(encoding="utf-8")

    assert "CASE WHEN :setNotifyEmail THEN :notifyEmail ELSE NOTIFY_EMAIL END" in queryText
    assert "CASE WHEN :setNotifySms THEN :notifySms ELSE NOTIFY_SMS END" in queryText
    assert "CASE WHEN :setNotifyPush THEN :notifyPush ELSE NOTIFY_PUSH END" in queryText
    assert "WHERE USER_ID = :userId" in queryText


def testDashboardRowNormalizesNullableContractFields():
    from service import DashboardService

    result = DashboardService.convertDashboardRow(
        {
            "dataNo": 9,
            "dataNm": "nullable row",
            "dataDesc": None,
            "statCd": "ready",
            "amt": None,
            "tagJson": None,
            "regDt": None,
        }
    )

    assert result["dataDesc"] == ""
    assert result["amt"] == 0
    assert result["tagJson"] == "[]"


@pytest.mark.parametrize("rawAmount", [float("nan"), float("inf"), float("-inf")])
def testDashboardAmountRejectsNonFiniteValues(rawAmount):
    from lib.ServiceError import ServiceError
    from service import DashboardService

    assert not math.isfinite(rawAmount)
    with pytest.raises(ServiceError) as amountError:
        DashboardService.normalizeAmount(rawAmount)
    assert amountError.value.code == "DASH_422_INVALID_INPUT"
