"""
파일명: backend/tests/test_user_axis_migration.py
작성자: LSH
갱신일: 2026-12-25
설명: 0006_user_axis가 0005 상태의 실제 계정을 잃거나 바꾸지 않고 옮기는지 검증
"""

import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from conftest import pgTestSettings
from lib import Database as DB
from lib.Auth import hashPassword
from lib.Config import getConfig, getQueryDir
from lib.QueryRegistry import loadQueries
from migration_support import SCRIPTS, migrationManager, schemaDrift, upgrade
from service import AuthService, ProfileService

pytestmark = pytest.mark.backend_integration

LEGACY_USERS = [
    {"userId": "full@example.test", "userNm": " 기존 이름 ", "userEml": "Mail@example.test", "roleCd": "admin",
     "email": 1, "sms": 0, "push": 1, "version": 7},
    {"userId": "null@example.test", "userNm": None, "userEml": None, "roleCd": None,
     "email": 0, "sms": 1, "push": 0, "version": 0},
    {"userId": "blank@example.test", "userNm": "  ", "userEml": "", "roleCd": " ",
     "email": 2, "sms": -1, "push": 0, "version": 3},
]


def testUserAxisUpgradeKeepsAccountsAndFillsRequiredValues(monkeypatch):
    loadQueries(getQueryDir(getConfig()))

    async def verify():
        passwordHash = await hashPassword("before-upgrade-123")
        async with migrationManager(pgTestSettings) as manager:
            engine = manager.requireEngine()
            async with engine.begin() as connection:
                await connection.run_sync(upgrade, "base", "0005_runtime_ledgers")
                await connection.execute(text("""
                    INSERT INTO T_USER (USER_ID, USER_PW, USER_NM, USER_EML, ROLE_CD,
                                        NOTIFY_EMAIL, NOTIFY_SMS, NOTIFY_PUSH, AUTH_VERSION)
                    VALUES (:userId, :userPw, :userNm, :userEml, :roleCd, :email, :sms, :push, :version)
                """), [{**user, "userPw": passwordHash} for user in LEGACY_USERS])

            startedDt = datetime.now(timezone.utc)
            async with engine.begin() as connection:
                await connection.run_sync(upgrade, "0005_runtime_ledgers", "0006_user_axis")
                rows = await connection.execute(text("""
                    SELECT USER_ID, PASSWORD_HASH_TXT, USER_NM, EMAIL_TXT, ROLE_CD,
                           EMAIL_NOTIFY_YN, SMS_NOTIFY_YN, PUSH_NOTIFY_YN, AUTH_VERSION_CNT
                      FROM T_USER ORDER BY USER_ID
                """))
                assert [tuple(row) for row in rows] == [
                    ("blank@example.test", passwordHash, "blank@example.test", "blank@example.test", "user",
                     True, True, False, 3),
                    ("full@example.test", passwordHash, " 기존 이름 ", "Mail@example.test", "admin", True, False, True, 7),
                    ("null@example.test", passwordHash, "null@example.test", "null@example.test", "user",
                     False, True, False, 0),
                ]
                created = (await connection.execute(text("""
                    INSERT INTO T_USER (USER_ID, PASSWORD_HASH_TXT, USER_NM, EMAIL_TXT)
                    VALUES ('new@example.test', 'unused', '새 계정', 'new@example.test')
                    RETURNING ROLE_CD, EMAIL_NOTIFY_YN, SMS_NOTIFY_YN, PUSH_NOTIFY_YN, AUTH_VERSION_CNT, INSERT_DT, UPDATE_DT
                """))).one()
                assert tuple(created)[:5] == ("user", False, False, False, 0)
                assert created.insert_dt == created.update_dt >= startedDt
                with pytest.raises(IntegrityError) as duplicate:
                    async with connection.begin_nested():
                        await connection.execute(text("""
                            INSERT INTO T_USER (USER_ID, PASSWORD_HASH_TXT, USER_NM, EMAIL_TXT)
                            VALUES ('full@example.test', 'unused', '중복', 'full@example.test')
                        """))
                assert "t_user_pkey" in str(duplicate.value.orig)
                assert (await connection.execute(text("""
                    SELECT COUNT(*) FROM PG_CLASS
                     WHERE RELNAMESPACE = CURRENT_SCHEMA()::REGNAMESPACE
                       AND RELNAME IN ('t_user_user_no_seq', 't_user_user_id_key')
                """))).scalar_one() == 0

            async with engine.begin() as connection:
                await connection.run_sync(upgrade, "0006_user_axis", "head")
                assert await connection.run_sync(schemaDrift) == []

            monkeypatch.setattr(DB, "primaryManager", manager)
            assert await AuthService.authenticateUser(
                {"username": "full@example.test", "password": "before-upgrade-123"},
            ) == ("full@example.test", 7)
            updated = await ProfileService.updateMyProfile(SimpleNamespace(username="null@example.test"), {"emailNotifyYn": True})
            assert updated == {
                "userId": "null@example.test", "userNm": "null@example.test", "emailTxt": "null@example.test",
                "roleCd": "user", "emailNotifyYn": True, "smsNotifyYn": True, "pushNotifyYn": False,
            }
            changed = await manager.fetchOne(
                "SELECT UPDATE_DT > INSERT_DT AS changed FROM T_USER WHERE USER_ID = :userId", {"userId": "null@example.test"},
            )
            assert changed == {"changed": True}

    asyncio.run(verify())


def testUserAxisRevisionRefusesDowngrade():
    script = SCRIPTS.get_revision("0006_user_axis")
    assert script is not None and script.down_revision == "0005_runtime_ledgers"
    with pytest.raises(NotImplementedError, match="pg_dump"):
        script.module.downgrade()
