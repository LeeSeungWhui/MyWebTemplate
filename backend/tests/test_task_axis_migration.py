"""
파일명: backend/tests/test_task_axis_migration.py
작성자: LSH
갱신일: 2026-12-25
설명: 0007_task_axis가 0006 상태의 업무 번호·금액·태그·등록 시각을 잃거나 바꾸지 않고 옮기는지 검증
"""

import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy import text

from conftest import pgTestSettings
from lib import Database as DB
from lib.Config import getConfig, getQueryDir
from lib.QueryRegistry import loadQueries
from lib.ServiceError import ServiceError
from migration_support import SCRIPTS, migrationManager, schemaDrift, upgrade
from service import TaskService

pytestmark = pytest.mark.backend_integration

OWNER = "demo@demo.demo"
# REG_DT는 시간대 없는 KST다. UTC로는 전날이므로 시간대를 잘못 읽으면 날짜까지 바뀐다.
REG_DT = datetime(2026, 12, 25, 0, 30, 0, 123_456)
INSERT_DT = datetime(2026, 12, 24, 15, 30, 0, 123_456, tzinfo=timezone.utc)
EXACT_AMT = Decimal("12345678901234567890.123456789")
# (DATA_NO, DATA_NM, DATA_DESC, STAT_CD, AMT, TAG_JSON) → (TASK_DESC, TASK_AMT, TAG_JSON)
LEGACY_TASKS = [
    ((1, "API가 저장한 태그", " 앞뒤 공백 ", "ready", Decimal("0.10"), '["qa", "쉼표, 포함", "따옴표 \\""]'),
     (" 앞뒤 공백 ", Decimal("0.10"), '["qa", "쉼표, 포함", "따옴표 \\""]')),
    ((2, "모두 NULL", None, "pending", None, None), ("", Decimal(0), "[]")),
    ((3, "빈 값", "", "running", Decimal(-5), "  "), ("", Decimal(-5), "[]")),
    ((5, "쉼표 태그", "설명", "done", EXACT_AMT, " ops, , night "), ("설명", EXACT_AMT, '["ops", "night"]')),
    ((8, "붙여 쓴 배열", "설명", "failed", Decimal(0), '["ops","night\\u0000"]'), ("설명", Decimal(0), '["ops", "night\\u0000"]')),
    ((9, "문자열이 아닌 원소", "설명", "ready", Decimal(1), '[1, null, "a"]'), ("설명", Decimal(1), '["1", "null", "a"]')),
    ((10, "빈 배열", "설명", "ready", Decimal(1), "[]"), ("설명", Decimal(1), "[]")),
]


def testTaskAxisUpgradeKeepsEveryTask(monkeypatch):
    loadQueries(getQueryDir(getConfig()))

    async def verify():
        async with migrationManager(pgTestSettings) as manager:
            engine = manager.requireEngine()
            async with engine.begin() as connection:
                await connection.run_sync(upgrade, "base", "0006_user_axis")
                await connection.execute(text("""
                    INSERT INTO T_DATA (DATA_NO, USER_ID, DATA_NM, DATA_DESC, STAT_CD, AMT, TAG_JSON, REG_DT)
                    VALUES (:dataNo, :userId, :dataNm, :dataDesc, :statCd, :amt, :tagJson, :regDt)
                """), [
                    dict(zip(("dataNo", "dataNm", "dataDesc", "statCd", "amt", "tagJson"), before, strict=True))
                    | {"userId": OWNER, "regDt": REG_DT} for before, _ in LEGACY_TASKS
                ])
                # 등록 시각이 없는 다른 사용자의 업무와, 발급 후 지워 최대 번호보다 앞선 시퀀스.
                await connection.execute(text("""
                    INSERT INTO T_DATA (DATA_NO, USER_ID, DATA_NM, STAT_CD, REG_DT)
                    VALUES (11, 'other@example.test', '시각 없음', 'ready', NULL)
                """))
                await connection.execute(text("SELECT SETVAL('t_data_data_no_seq', 40)"))

            startedDt = datetime.now(timezone.utc)
            async with engine.begin() as connection:
                await connection.run_sync(upgrade, "0006_user_axis", "0007_task_axis")
                assert await connection.run_sync(schemaDrift) == []
                rows = [tuple(row) for row in await connection.execute(text("""
                    SELECT TASK_ID, USER_ID, TASK_NM, TASK_DESC, TASK_ST, TASK_AMT, TAG_JSON, INSERT_DT, UPDATE_DT
                      FROM T_TASK ORDER BY TASK_ID
                """))]
                assert rows[:-1] == [
                    (before[0], OWNER, before[1], after[0], before[3], after[1], after[2], INSERT_DT, INSERT_DT)
                    for before, after in LEGACY_TASKS
                ]
                assert str(rows[3][5]) == str(EXACT_AMT)
                assert rows[-1][:7] == (11, "other@example.test", "시각 없음", "", "ready", Decimal(0), "[]")
                assert startedDt - timedelta(seconds=1) <= rows[-1][7] == rows[-1][8]
                assert (await connection.execute(text("SELECT TO_REGCLASS('t_data')"))).scalar_one() is None

            monkeypatch.setattr(DB, "primaryManager", manager)
            listed = await TaskService.listTasks(OWNER, q="쉼표", sort="insert_dt_desc")
            assert [item["taskId"] for item in listed["taskList"]] == [5]
            assert listed["taskList"][0]["tagJson"] == ["ops", "night"]
            assert listed["taskList"][0]["insertDt"] == "2026-12-24T15:30:00.123+00:00"
            stats = await TaskService.getTaskStats(OWNER)
            assert stats["totalCount"] == 7
            assert {row["taskSt"]: row["taskCnt"] for row in stats["taskStSummaryList"]} == {
                "ready": 3, "pending": 1, "running": 1, "done": 1, "failed": 1,
            }

            updated = await TaskService.updateTask(1, {"taskAmt": 0}, OWNER)
            assert updated == {
                "taskId": 1, "taskNm": "API가 저장한 태그", "taskDesc": " 앞뒤 공백 ", "taskSt": "ready", "taskAmt": 0,
                "tagJson": ["qa", "쉼표, 포함", '따옴표 "'],
                "insertDt": "2026-12-24T15:30:00.123+00:00", "updateDt": updated["updateDt"],
            }
            assert updated["updateDt"] > updated["insertDt"]
            assert await TaskService.getTask(1, OWNER) == updated

            created = await TaskService.createTask({"taskNm": "새 업무", "taskSt": "ready"}, OWNER)
            assert created["taskId"] == 41
            assert await TaskService.deleteTask(created["taskId"], OWNER) == {"taskId": 41}
            with pytest.raises(ServiceError) as missing:
                await TaskService.getTask(41, OWNER)
            assert missing.value.code == "TASK_404_NOT_FOUND"
            with pytest.raises(ServiceError):
                await TaskService.updateTask(11, {"taskAmt": 1}, OWNER)

    asyncio.run(verify())


@pytest.mark.parametrize(("issued", "expected"), [(None, 1), (1, 2)])
def testTaskNumbersContinueFromAnEmptyTable(issued, expected):
    async def verify():
        async with migrationManager(pgTestSettings) as manager, manager.requireEngine().begin() as connection:
            await connection.run_sync(upgrade, "base", "0006_user_axis")
            if issued is not None:
                await connection.execute(text("SELECT SETVAL('t_data_data_no_seq', :issued)"), {"issued": issued})
            await connection.run_sync(upgrade, "0006_user_axis", "0007_task_axis")
            created = await connection.execute(text(
                "INSERT INTO T_TASK (USER_ID, TASK_NM, TASK_ST) VALUES ('a', 'b', 'ready') RETURNING TASK_ID",
            ))
            assert created.scalar_one() == expected

    asyncio.run(verify())


def testTaskAxisRevisionRefusesDowngrade():
    script = SCRIPTS.get_revision("0007_task_axis")
    assert script is not None and script.down_revision == "0006_user_axis"
    with pytest.raises(NotImplementedError, match="pg_dump"):
        script.module.downgrade()
