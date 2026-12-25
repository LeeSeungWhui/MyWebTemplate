"""0005_runtime_ledgers가 0003 상태의 실제 행을 옮긴 뒤에도 폐기 토큰을 거절하는지 확인한다."""

import asyncio
import hashlib
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import URL, Connection, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from conftest import pgTestSettings
from db.metadata import metadata
from lib import Database as DB
from lib.Auth import AuthConfig, createRefreshToken, decodeAuthToken, verifyPassword
from lib.Config import getConfig, getQueryDir
from lib.QueryRegistry import loadQueries
from lib.ServiceError import ServiceError
from service import AuthService

pytestmark = pytest.mark.backend_integration

BACKEND_DIR = Path(__file__).resolve().parents[1]
SCHEMA = "runtime_ledger_probe"
USER_ID = "ledger@example.test"
SCRIPTS = ScriptDirectory.from_config(Config(str(BACKEND_DIR / "alembic.ini")))


def upgrade(connection: Connection, base: str, target: str) -> None:
    """설명: 실제 리비전 코드를 base 다음부터 target까지 차례로 실행. 갱신일: 2026-12-25"""
    revisions = list(SCRIPTS.iterate_revisions(target, base))
    with Operations.context(MigrationContext.configure(connection)):
        for revision in reversed(revisions):
            revision.module.upgrade()


def schemaDrift(connection: Connection) -> list:
    """설명: 옮긴 스키마와 metadata.py의 차이. 갱신일: 2026-12-25"""
    context = MigrationContext.configure(connection, opts={"compare_server_default": True})
    return compare_metadata(context, metadata)


def toEpochMs(value: datetime) -> int:
    """설명: 0003이 저장하던 정수 밀리초. 갱신일: 2026-12-25"""
    return (value - datetime.fromtimestamp(0, timezone.utc)) // timedelta(milliseconds=1)


def test_upgrade_keeps_instants_and_still_rejects_revoked_refresh_tokens(monkeypatch):
    assert pgTestSettings is not None
    url = URL.create(
        "postgresql+asyncpg", username=pgTestSettings["user"], password=pgTestSettings["password"],
        host=pgTestSettings["host"], port=pgTestSettings["port"], database=pgTestSettings["database"],
    )
    config = getConfig()
    AuthConfig.initConfig(
        secretKey=config["AUTH"]["secret_key"], accessExpireMinutes=60, refreshExpireMinutes=7 * 24 * 60,
        tokenEnable=True, runtime="TEST",
    )
    loadQueries(getQueryDir(config))
    revoked, active = (createRefreshToken({"sub": USER_ID}).accessToken for _ in range(2))
    revokedClaims = decodeAuthToken(revoked, expectedTokenType="refresh")
    revokedJti = revokedClaims["jti"]
    now = datetime.now(timezone.utc)
    insertDt = datetime(2026, 12, 24, 14, 30, 0, 123_000, tzinfo=timezone.utc)
    useDt = insertDt + timedelta(minutes=2, milliseconds=456)
    expireDt = now.replace(microsecond=789_000) + timedelta(minutes=20)
    rawToken = "A" * 43
    activeHash = hashlib.sha256(rawToken.encode()).hexdigest()

    async def verify():
        admin = create_async_engine(url, poolclass=NullPool)
        engine = create_async_engine(
            url, poolclass=NullPool,
            connect_args={"server_settings": {"search_path": SCHEMA, "timezone": "Asia/Seoul"}},
        )
        try:
            async with admin.begin() as connection:
                await connection.execute(text(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE"))
                await connection.execute(text(f"CREATE SCHEMA {SCHEMA}"))

            async with engine.begin() as connection:
                await connection.run_sync(upgrade, "base", "0003_bff_session_store")
                await connection.execute(
                    text("INSERT INTO T_USER (USER_ID, USER_PW, USER_EML) VALUES (:userId, 'unused', :userId)"),
                    {"userId": USER_ID},
                )
                await connection.execute(
                    text("""
                        INSERT INTO T_TOKEN (STATE_TP, TOKEN_JTI, TOKEN_PAYLOAD_JSON, EXPIRES_AT_MS)
                        VALUES (:stateType, :tokenJti, NULL, :expiresAtMs)
                    """),
                    [
                        {"stateType": "revoked", "tokenJti": revokedJti, "expiresAtMs": revokedClaims["exp"] * 1000},
                        {"stateType": "revoked", "tokenJti": "expired-jti", "expiresAtMs": 1},
                        # 기본키가 (STATE_TP, TOKEN_JTI)였으므로 같은 jti가 두 행일 수 있다.
                        {"stateType": "grace", "tokenJti": "twice-jti", "expiresAtMs": toEpochMs(insertDt)},
                        {"stateType": "revoked", "tokenJti": "twice-jti", "expiresAtMs": toEpochMs(useDt)},
                    ],
                )
                await connection.execute(
                    text("""
                        INSERT INTO T_PASSWORD_RESET_TOKEN
                               (TOKEN_HASH, USER_ID, CREATED_AT_MS, EXPIRES_AT_MS, USED_AT_MS)
                        VALUES (:tokenHash, :userId, :createdAtMs, :expiresAtMs, :usedAtMs)
                    """),
                    [
                        {"tokenHash": "0" * 64, "userId": USER_ID, "createdAtMs": toEpochMs(insertDt),
                         "expiresAtMs": toEpochMs(insertDt + timedelta(minutes=30)), "usedAtMs": toEpochMs(useDt)},
                        {"tokenHash": activeHash, "userId": USER_ID, "createdAtMs": toEpochMs(insertDt),
                         "expiresAtMs": toEpochMs(expireDt), "usedAtMs": None},
                    ],
                )
                await connection.execute(text("""
                    INSERT INTO T_USER_LOG (LOG_ID, USER_ID, REQ_ID, REQ_MTHD, REQ_PATH, RES_CD, LATENCY_MS,
                                            SQL_CNT, CLIENT_IP, IP_LOC_TXT, IP_LOC_SRC, REG_DT)
                    VALUES ('log-1', 'ledger@example.test', 'req-1', 'GET', '/api/v1/auth/me', 200, 12,
                            3, '192.0.2.10', '서울', 'IP_GEO_REMOTE', '2026-12-24 23:30:00.123456')
                """))
                await connection.execute(text("""
                    INSERT INTO T_REQUEST_IDEMPOTENCY (SCOPE_TP, IDEMPOTENCY_KEY, STATUS_CD, PAYLOAD_DIGEST, EXPIRES_AT_MS)
                    VALUES ('auth.signup', 'replayed-key', 'done', 'digest', 9999999999999)
                """))

            async with engine.begin() as connection:
                await connection.run_sync(upgrade, "0003_bff_session_store", "0005_runtime_ledgers")
                assert await connection.run_sync(schemaDrift) == []

                rows = await connection.execute(text("SELECT TOKEN_JTI_ID, EXPIRE_DT, INSERT_DT FROM T_TOKEN_REVOCATION"))
                revocations = {jti: (expire, insert) for jti, expire, insert in rows}
                assert {jti: expire for jti, (expire, _) in revocations.items()} == {
                    revokedJti: datetime.fromtimestamp(revokedClaims["exp"], timezone.utc),
                    "expired-jti": datetime(1970, 1, 1, 0, 0, 0, 1000, tzinfo=timezone.utc),
                    "twice-jti": useDt,
                }
                assert all(now <= insert <= datetime.now(timezone.utc) for _, insert in revocations.values())

                rows = await connection.execute(text("""
                    SELECT TOKEN_HASH_ID, USER_ID, INSERT_DT, EXPIRE_DT, USE_DT
                      FROM T_PASSWORD_RESET_TOKEN ORDER BY TOKEN_HASH_ID = :activeHash
                """), {"activeHash": activeHash})
                assert [tuple(row) for row in rows] == [
                    ("0" * 64, USER_ID, insertDt, insertDt + timedelta(minutes=30), useDt),
                    (activeHash, USER_ID, insertDt, expireDt, None),
                ]

                rows = await connection.execute(text("""
                    SELECT LOG_ID, USER_ID, REQ_ID, REQ_METHOD_CD, REQ_PATH_TXT, RES_CD, LATENCY_MS_CNT, SQL_CNT,
                           CLIENT_IP_TXT, IP_LOC_TXT, IP_LOC_SRC_CD, INSERT_DT
                      FROM T_USER_LOG
                """))
                assert [tuple(row) for row in rows] == [(
                    "log-1", USER_ID, "req-1", "GET", "/api/v1/auth/me", 200, 12, 3, "192.0.2.10", "서울",
                    "IP_GEO_REMOTE", datetime(2026, 12, 24, 14, 30, 0, 123_456, tzinfo=timezone.utc),
                )]
                assert (await connection.execute(text("SELECT COUNT(*) FROM T_REQUEST_IDEMPOTENCY"))).scalar_one() == 0
                with pytest.raises(IntegrityError):
                    async with connection.begin_nested():
                        await connection.execute(text("""
                            INSERT INTO T_PASSWORD_RESET_TOKEN (TOKEN_HASH_ID, USER_ID, EXPIRE_DT)
                            VALUES (:tokenHashId, :userId, :expireDt)
                        """), {"tokenHashId": "1" * 64, "userId": USER_ID, "expireDt": expireDt})

            manager = DB.DatabaseManager(url)
            manager.engine = engine
            monkeypatch.setattr(DB, "primaryManager", manager)
            with pytest.raises(ServiceError, match="AUTH_401_REFRESH_INVALID"):
                await AuthService.refresh(revoked)
            assert (await AuthService.refresh(active))["refreshToken"]
            assert await AuthService.completePasswordReset({"token": rawToken, "newPassword": "after-upgrade-123"}) == {"completed": True}
            user = await manager.fetchOneQuery("auth.userForPasswordChange", {"userId": USER_ID})
            assert user is not None and await verifyPassword("after-upgrade-123", user["userPw"])
        finally:
            await engine.dispose()
            async with admin.begin() as connection:
                await connection.execute(text(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE"))
            await admin.dispose()

    asyncio.run(verify())


def test_runtime_ledger_revision_refuses_downgrade():
    script = SCRIPTS.get_revision("0005_runtime_ledgers")
    assert script is not None and script.down_revision == "0004_drop_demo_tables"
    with pytest.raises(NotImplementedError, match="pg_dump"):
        script.module.downgrade()
