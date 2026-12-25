import os
import sys
from pathlib import Path


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def testPartialUpdatePayloadUsesPresenceFlags():
    from service import TaskService

    statusPatch = TaskService.buildUpdatePayload({"taskSt": "done"})
    titlePatch = TaskService.buildUpdatePayload({"taskNm": "새 제목"})

    assert statusPatch == {
        "setTaskNm": False,
        "taskNm": None,
        "setTaskDesc": False,
        "taskDesc": None,
        "setTaskSt": True,
        "taskSt": "done",
        "setTaskAmt": False,
        "taskAmt": None,
        "setTagJson": False,
        "tagJson": None,
    }
    assert titlePatch["setTaskNm"] is True
    assert titlePatch["taskNm"] == "새 제목"
    assert titlePatch["setTaskSt"] is False
    assert titlePatch["taskSt"] is None


def testUpdateSqlKeepsOmittedColumnsAndOwnerScope():
    queryText = (Path(baseDir) / "query" / "task.sql").read_text(encoding="utf-8")

    assert "CASE WHEN :setTaskNm THEN :taskNm ELSE TASK_NM END" in queryText
    assert "CASE WHEN :setTaskSt THEN :taskSt ELSE TASK_ST END" in queryText
    assert "CASE WHEN :setTagJson THEN :tagJson ELSE TAG_JSON END" in queryText
    assert "AND USER_ID = :userId" in queryText
    assert "UPDATE_DT = CURRENT_TIMESTAMP" in queryText
    assert 'RETURNING TASK_ID AS "taskId"' in queryText
    assert 'task.deleteReturning' in queryText
