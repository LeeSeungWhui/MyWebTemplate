"""
파일명: backend/tests/test_baseline_migration.py
작성자: LSH
갱신일: 2026-12-25
설명: 단일 기준 리비전이 빈 스키마에 제품 전체를 만들고, 이미 적용한 DB는 바꾸지 않는지 실제 Alembic 명령으로 검증
"""

import asyncio
from functools import partial
from pathlib import Path
from types import SimpleNamespace

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from db_support import executePg, fetchValPg
from sqlalchemy import Connection, inspect
from sqlalchemy.ext import asyncio as sqlalchemyAsync

from conftest import pgAppSettings, pgTestSettings
from db.target import configuredDatabaseUrl, quotePostgresqlRole
from lib import Database as DB
from lib.Config import getConfig, getQueryDir
from lib.QueryRegistry import loadQueries
from service import AuthService, ProfileService, TaskService

SCHEMA = "baseline_probe"
ALEMBIC = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
PRIMARY_KEYS = {
    "t_user": ["user_id"],
    "t_user_log": ["log_id"],
    "t_task": ["task_id"],
    "t_token_revocation": ["token_jti_id"],
    "t_request_idempotency": ["scope_id", "idempotency_id"],
    "t_password_reset_token": ["token_hash_id"],
    "t_hop_nonce": ["key_id", "nonce_id"],
    "t_rate_limit": ["bucket_id"],
    "t_refresh_grace": ["token_jti_id"],
    "t_bff_session": ["session_id"],
    "t_bff_session_revocation": ["scope_cd", "target_id"],
}


@pytest.fixture
def emptySchema(monkeypatch):
    """
    설명: Alembic과 앱 연결이 모두 바라보는 빈 스키마. 공용 테스트 스키마는 건드리지 않고 끝나면 통째로 삭제
    처리 규칙: 운영과 같은 기본 권한을 주어, 마이그레이터가 만든 테이블을 앱 역할이 바로 쓸 수 있게 한다
    갱신일: 2026-12-25
    """
    assert pgAppSettings is not None
    appRole = quotePostgresqlRole(pgAppSettings["user"])
    executePg(pgTestSettings, f"""
        DROP SCHEMA IF EXISTS {SCHEMA} CASCADE;
        CREATE SCHEMA {SCHEMA};
        GRANT USAGE ON SCHEMA {SCHEMA} TO {appRole};
        ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {appRole};
        ALTER DEFAULT PRIVILEGES IN SCHEMA {SCHEMA} GRANT USAGE, SELECT ON SEQUENCES TO {appRole};
    """)
    connect = partial(
        sqlalchemyAsync.create_async_engine, connect_args={"server_settings": {"search_path": SCHEMA}},
    )
    monkeypatch.setattr(sqlalchemyAsync, "create_async_engine", connect)
    monkeypatch.setattr(DB, "create_async_engine", connect)
    try:
        yield
    finally:
        executePg(pgTestSettings, f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")


def readCatalog(connection: Connection) -> tuple[dict, dict]:
    """설명: alembic check가 비교하지 않는 기본키와, 계정·업무·접근 로그의 인덱스. 갱신일: 2026-12-25"""
    catalog = inspect(connection)
    keys = {table: catalog.get_pk_constraint(table)["constrained_columns"] for table in catalog.get_table_names()}
    indexes = {
        index["name"]: index["column_names"]
        for table in ("t_user", "t_user_log", "t_task") for index in catalog.get_indexes(table)
    }
    return keys, indexes


def testBaselineIsTheOnlyRevisionAndRefusesDowngrade():
    scripts = ScriptDirectory.from_config(ALEMBIC)
    assert scripts.get_heads() == ["0007_task_axis"]
    baseline = scripts.get_revision("0007_task_axis")
    assert baseline is not None and baseline.down_revision is None
    with pytest.raises(NotImplementedError, match="pg_dump"):
        baseline.module.downgrade()


@pytest.mark.backend_integration
def testEmptySchemaUpgradeServesTheProduct(emptySchema):
    command.upgrade(ALEMBIC, "head")
    command.check(ALEMBIC)

    async def verify():
        config = getConfig()
        loadQueries(getQueryDir(config))
        manager = DB.DatabaseManager(configuredDatabaseUrl(config["DATABASE"]))
        await DB.startManager(manager)
        try:
            async with manager.requireEngine().connect() as connection:
                keys, indexes = await connection.run_sync(readCatalog)
            assert keys == {**PRIMARY_KEYS, "alembic_version": ["version_num"]}
            assert indexes == {
                "ix_user_log_user_id_insert_dt": ["user_id", "insert_dt"],
                "ix_task_user_id_insert_dt": ["user_id", "insert_dt"],
            }

            account = {"userNm": "기준 계정", "emailTxt": "baseline@example.test", "password": "baseline-pass-123"}
            assert (await AuthService.ensureSeedUser(account))["action"] == "inserted"
            credentials = {"username": account["emailTxt"], "password": account["password"]}
            userId, authVersion = await AuthService.authenticateUser(credentials)
            assert (userId, authVersion) == (account["emailTxt"], 0)
            assert await ProfileService.getMyProfile(SimpleNamespace(username=userId)) == {
                "userId": userId, "userNm": "기준 계정", "emailTxt": userId, "roleCd": "user",
                "emailNotifyYn": False, "smsNotifyYn": False, "pushNotifyYn": False,
            }

            defaults = await manager.fetchOne("""
                INSERT INTO T_TASK (USER_ID, TASK_NM, TASK_ST) VALUES (:userId, '기본값', 'ready')
                RETURNING TASK_ID, TASK_DESC, TASK_AMT, TAG_JSON, INSERT_DT = UPDATE_DT AS same_dt
            """, {"userId": userId})
            assert defaults == {"task_id": 1, "task_desc": "", "task_amt": 0, "tag_json": "[]", "same_dt": True}
            created = await TaskService.createTask({"taskNm": "새 업무", "taskSt": "ready"}, userId)
            assert created["taskId"] == 2
        finally:
            await DB.closeManager()

    asyncio.run(verify())


@pytest.mark.backend_integration
def testAppliedSchemaIsLeftUntouched(emptySchema):
    command.upgrade(ALEMBIC, "head")
    executePg(pgTestSettings, f"""
        INSERT INTO {SCHEMA}.T_USER (USER_ID, PASSWORD_HASH_TXT, USER_NM, EMAIL_TXT) VALUES ('a', 'b', 'c', 'a');
        INSERT INTO {SCHEMA}.T_TASK (USER_ID, TASK_NM, TASK_ST) VALUES ('a', '남아야 할 업무', 'ready');
    """)

    def snapshot() -> str:
        return fetchValPg(pgTestSettings, f"""
            SELECT JSON_BUILD_OBJECT(
                       'version', (SELECT VERSION_NUM FROM {SCHEMA}.ALEMBIC_VERSION),
                       'user', (SELECT TO_JSON(U) FROM {SCHEMA}.T_USER AS U),
                       'task', (SELECT TO_JSON(T) FROM {SCHEMA}.T_TASK AS T),
                       'relation', (SELECT JSON_OBJECT_AGG(RELNAME, OID ORDER BY RELNAME) FROM PG_CLASS
                                     WHERE RELNAMESPACE = '{SCHEMA}'::REGNAMESPACE)
                   )::TEXT
        """)

    before = snapshot()
    assert '"version" : "0007_task_axis"' in before and "남아야 할 업무" in before
    command.upgrade(ALEMBIC, "head")
    command.check(ALEMBIC)
    assert snapshot() == before
