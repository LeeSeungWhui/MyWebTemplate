"""Verify PostgreSQL privilege boundaries and app operation on migrated schema."""

import asyncio
import subprocess
import sys
from pathlib import Path

import asyncpg
import pytest
from db_support import connectPg

from conftest import pgAppSettings, pgTestSettings
from db.metadata import metadata

pytestmark = pytest.mark.backend_integration


def testRuntimeStateCatalogUsesOnlyCanonicalColumnsTypesAndExpiryIndexes():
    datetimeType = ("timestamp with time zone", "NO", None)
    counter = ("integer", "NO", None)
    expected = {
        "t_hop_nonce": {
            "key_id": ("character varying", "NO", 64),
            "nonce_id": ("character varying", "NO", 32),
            "expire_dt": datetimeType,
        },
        "t_rate_limit": {
            "bucket_id": ("character varying", "NO", 64),
            "window_start_dt": datetimeType,
            "hit_cnt": counter,
            "block_expire_dt": ("timestamp with time zone", "YES", None),
            "expire_dt": datetimeType,
        },
        "t_refresh_grace": {
            "token_jti_id": ("character varying", "NO", 191),
            "access_jti_id": ("character varying", "NO", 32),
            "refresh_jti_id": ("character varying", "NO", 32),
            "issue_dt": datetimeType,
            "access_min_cnt": counter,
            "refresh_min_cnt": counter,
            "expire_dt": datetimeType,
        },
        "t_bff_session": {
            "session_id": ("character varying", "NO", 64),
            "user_id": ("text", "NO", None),
            "family_id": ("character varying", "NO", 64),
            "generation_cnt": counter,
            "ciphertext_txt": ("text", "NO", None),
            "aead_key_id": ("character varying", "NO", 64),
            "idle_expire_dt": datetimeType,
            "expire_dt": datetimeType,
            "insert_dt": datetimeType,
            "update_dt": datetimeType,
        },
        "t_bff_session_revocation": {
            "scope_cd": ("character varying", "NO", 32),
            "target_id": ("character varying", "NO", 191),
            "reason_cd": ("character varying", "NO", 64),
            "user_id": ("text", "YES", None),
            "expire_dt": datetimeType,
            "insert_dt": datetimeType,
        },
        "t_token_revocation": {
            "token_jti_id": ("character varying", "NO", 191),
            "expire_dt": datetimeType,
            "insert_dt": datetimeType,
        },
        "t_password_reset_token": {
            "token_hash_id": ("character", "NO", 64),
            "user_id": ("text", "NO", None),
            "insert_dt": datetimeType,
            "expire_dt": datetimeType,
            "use_dt": ("timestamp with time zone", "YES", None),
        },
        "t_request_idempotency": {
            "scope_id": ("text", "NO", None),
            "idempotency_id": ("text", "NO", None),
            "request_st": ("text", "NO", None),
            "payload_digest_txt": ("text", "NO", None),
            "response_json": ("text", "YES", None),
            "expire_dt": datetimeType,
            "insert_dt": datetimeType,
            "update_dt": datetimeType,
        },
    }

    async def verify():
        assert pgAppSettings is not None
        async with connectPg(pgAppSettings) as conn:
            rows = await conn.fetch("""
                SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE, CHARACTER_MAXIMUM_LENGTH
                  FROM INFORMATION_SCHEMA.COLUMNS
                 WHERE TABLE_SCHEMA = 'public' AND TABLE_NAME = ANY($1::TEXT[])
            """, list(expected))
            actual: dict[str, dict] = {}
            for table, column, datatype, nullable, length in rows:
                actual.setdefault(table, {})[column] = (datatype, nullable, length)
            assert actual == expected
            pkRows = await conn.fetch("""
                SELECT K.TABLE_NAME, K.COLUMN_NAME
                  FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS K
                  JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS AS C
                    USING (CONSTRAINT_NAME, TABLE_SCHEMA, TABLE_NAME)
                 WHERE K.TABLE_SCHEMA = 'public' AND K.TABLE_NAME = ANY($1::TEXT[])
                   AND C.CONSTRAINT_TYPE = 'PRIMARY KEY'
                 ORDER BY K.TABLE_NAME, K.ORDINAL_POSITION
            """, list(expected))
            assert [tuple(row) for row in pkRows] == [
                ("t_bff_session", "session_id"),
                ("t_bff_session_revocation", "scope_cd"), ("t_bff_session_revocation", "target_id"),
                ("t_hop_nonce", "key_id"), ("t_hop_nonce", "nonce_id"),
                ("t_password_reset_token", "token_hash_id"),
                ("t_rate_limit", "bucket_id"), ("t_refresh_grace", "token_jti_id"),
                ("t_request_idempotency", "scope_id"), ("t_request_idempotency", "idempotency_id"),
                ("t_token_revocation", "token_jti_id"),
            ]
            indexes = await conn.fetch("""
                SELECT TABLENAME, INDEXNAME, INDEXDEF FROM PG_INDEXES
                 WHERE SCHEMANAME = 'public' AND TABLENAME = ANY($1::TEXT[])
            """, list(expected))
            expirationIndexes = {
                table: name for table, name, definition in indexes if definition.endswith("(expire_dt)")
            }
            assert expirationIndexes == {table: f"ix_{table[2:]}_expire_dt" for table in expected}
            assert {name for table, name, _ in indexes} == {
                *(f"{table}_pkey" for table in expected), *expirationIndexes.values(),
                "ix_bff_session_user_id", "ix_bff_session_family_id", "ux_password_reset_token_user_id",
            }
            defaults = await conn.fetch("""
                SELECT TABLE_NAME, COLUMN_NAME, COLUMN_DEFAULT
                  FROM INFORMATION_SCHEMA.COLUMNS
                 WHERE TABLE_SCHEMA = 'public' AND TABLE_NAME = ANY($1::TEXT[]) AND COLUMN_DEFAULT IS NOT NULL
            """, list(expected))
            assert {tuple(row) for row in defaults} == {
                ("t_bff_session", "insert_dt", "now()"), ("t_bff_session", "update_dt", "now()"),
                ("t_bff_session_revocation", "insert_dt", "now()"), ("t_token_revocation", "insert_dt", "now()"),
                ("t_password_reset_token", "insert_dt", "now()"),
                ("t_request_idempotency", "insert_dt", "now()"), ("t_request_idempotency", "update_dt", "now()"),
            }
            assert not await conn.fetchval("""
                SELECT EXISTS (
                    SELECT 1 FROM PG_CONSTRAINT
                     WHERE CONTYPE = 'f' AND CONRELID = ANY($1::TEXT[]::REGCLASS[])
                )
            """, list(expected))

    asyncio.run(verify())


def testAppRoleCannotRunDdlAndCanUseEveryMigratedTableAndSequence():
    async def verify():
        assert pgAppSettings is not None and pgTestSettings is not None
        async with connectPg(pgTestSettings) as migrator:
            assert await migrator.fetchval("SELECT CURRENT_USER") == "myweb_migrator"
        async with connectPg(pgAppSettings) as appConnection:
            assert await appConnection.fetchval("SELECT CURRENT_USER") == "myweb_app"
            for ddl in (
                "CREATE TABLE public.t_ddl_privilege_probe (id integer)",
                "ALTER TABLE public.t_data ADD COLUMN ddl_probe integer",
                "DROP TABLE public.t_data",
                "TRUNCATE TABLE public.t_data",
            ):
                async with appConnection.transaction():
                    with pytest.raises(asyncpg.InsufficientPrivilegeError):
                        await appConnection.execute(ddl)
            tables = await appConnection.fetch("""
                SELECT C.RELNAME, C.OID
                  FROM PG_CLASS AS C JOIN PG_NAMESPACE AS N ON C.RELNAMESPACE = N.OID
                 WHERE N.NSPNAME = 'public' AND C.RELKIND = 'r' AND C.RELNAME <> 'alembic_version'
            """)
            assert {table["relname"] for table in tables} == set(metadata.tables) - {"alembic_version"}
            assert {"t_hop_nonce", "t_rate_limit", "t_refresh_grace", "t_bff_session", "t_bff_session_revocation"} <= {
                table["relname"] for table in tables
            }
            for table in tables:
                for privilege in ("SELECT", "INSERT", "UPDATE", "DELETE"):
                    assert await appConnection.fetchval(
                        "SELECT HAS_TABLE_PRIVILEGE($1::OID, $2::TEXT)",
                        table["oid"],
                        privilege,
                    )
            for privilege in ("SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"):
                assert (
                    await appConnection.fetchval(
                        "SELECT HAS_TABLE_PRIVILEGE('public.alembic_version', $1::TEXT)",
                        privilege,
                    )
                    is False
                )
            sequences = await appConnection.fetch("""
                SELECT C.OID, T.RELNAME, A.ATTNAME
                  FROM PG_CLASS AS C
                  JOIN PG_NAMESPACE AS N ON C.RELNAMESPACE = N.OID
             LEFT JOIN PG_DEPEND AS D ON D.CLASSID = 'pg_class'::REGCLASS AND D.OBJID = C.OID
                   AND D.REFCLASSID = 'pg_class'::REGCLASS AND D.DEPTYPE IN ('a', 'i')
             LEFT JOIN PG_CLASS AS T ON T.OID = D.REFOBJID AND T.RELNAMESPACE = N.OID
             LEFT JOIN PG_ATTRIBUTE AS A ON A.ATTRELID = T.OID AND A.ATTNUM = D.REFOBJSUBID
                 WHERE N.NSPNAME = 'public' AND C.RELKIND = 'S'
            """)
            expectedOwners = {
                (table.name, column.name)
                for table in metadata.tables.values()
                if (column := table.autoincrement_column) is not None
            }
            assert {(row["relname"], row["attname"]) for row in sequences} == expectedOwners
            assert len(sequences) == len(expectedOwners)
            for sequence in sequences:
                for privilege in ("SELECT", "USAGE"):
                    assert await appConnection.fetchval(
                        "SELECT HAS_SEQUENCE_PRIVILEGE($1::OID, $2::TEXT)",
                        sequence["oid"],
                        privilege,
                    )
            indexes = await appConnection.fetch("""
                SELECT I.RELNAME, PG_GET_EXPR(X.INDPRED, X.INDRELID) AS PREDICATE, X.INDISUNIQUE
                  FROM PG_INDEX AS X JOIN PG_CLASS AS I ON X.INDEXRELID = I.OID
                 WHERE X.INDRELID = 'public.t_password_reset_token'::REGCLASS
            """)
            indexByName = {row["relname"]: row for row in indexes}
            active = indexByName["ux_password_reset_token_user_id"]
            assert active["indisunique"] and active["predicate"] == "(use_dt IS NULL)"
            defaults = await appConnection.fetchrow(
                """
                INSERT INTO T_USER (USER_ID, PASSWORD_HASH_TXT, USER_NM, EMAIL_TXT)
                VALUES ($1, $2, $1, $1)
                RETURNING ROLE_CD, EMAIL_NOTIFY_YN, SMS_NOTIFY_YN, PUSH_NOTIFY_YN, AUTH_VERSION_CNT
            """,
                "migration-defaults@example.test",
                "unused-fixture-placeholder",
            )
            assert defaults is not None
            assert tuple(defaults) == ("user", False, False, False, 0)

    asyncio.run(verify())


def testAppRoleServesReadySignupLoginAndDashboard():
    backendDir = Path(__file__).resolve().parents[1]
    seed = backendDir.parent / "scripts" / "cli" / "seed_demo_user.py"
    seedRun = subprocess.run(
        [sys.executable, str(seed)],
        cwd=backendDir,
        capture_output=True,
        text=True,
        timeout=10,
    )
    assert seedRun.returncode == 0
    assert "seed_demo_user: action=updated" in seedRun.stdout

    from fastapi.testclient import TestClient
    from server import app

    with TestClient(app) as client:
        assert client.get("/readyz").status_code == 200
        assert client.post(
            "/api/v1/auth/app/login", json={"username": "demo@demo.demo", "password": "password123"},
        ).status_code == 200
        email = "migration-role-check@example.test"
        password = "비ASCII-가입-암호"
        assert (
            client.post(
                "/api/v1/auth/signup",
                json={"emailTxt": email, "userNm": "Migration Probe", "password": password},
            ).status_code
            == 201
        )
        login = client.post("/api/v1/auth/app/login", json={"username": email, "password": password})
        assert login.status_code == 200
        accessToken = login.json()["result"]["accessToken"]
        dashboard = client.get(
            "/api/v1/dashboard", headers={"Authorization": f"Bearer {accessToken}"}
        )
        assert dashboard.status_code == 200
        assert dashboard.json()["result"]["dataTemplateList"] == []


def testReadyzReportsExhaustionAndDisconnect(monkeypatch):
    import httpx
    from lib import Database as DB
    from lib.ServiceError import ServiceError
    from server import app, getConfig

    async def verify():
        async with app.router.lifespan_context(app):
            manager = DB.requireManager()
            assert await manager.fetchOne("SELECT CURRENT_USER AS u") == {
                "u": "myweb_app"
            }
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as client:
                assert (await client.get("/readyz")).status_code == 200
                async def login():
                    return await client.post(
                        "/api/v1/auth/app/login",
                        json={"username": "demo@demo.demo", "password": "password123"},
                    )

                async def outageCodes():
                    bearer = {"Authorization": f"Bearer {token}"}
                    responses = [await login(), await client.get("/api/v1/auth/me", headers=bearer)]
                    return [(response.status_code, response.json()["code"]) for response in responses]

                token = (await login()).json()["result"]["accessToken"]
                async with manager.requireEngine().connect():
                    with pytest.raises(ServiceError) as unavailable:
                        async with manager.transaction():
                            pytest.fail(
                                "Exhausted pool must not enter the transaction body."
                            )
                    assert unavailable.value.code == "DB_503_NOT_READY"
                    exhausted = await client.get("/readyz")
                    assert exhausted.status_code == 503
                    assert exhausted.json()["code"] == "OBS_503_NOT_READY"
                    assert await outageCodes() == [(503, "DB_503_NOT_READY")] * 2
                assert (await client.get("/readyz")).status_code == 200
                assert (await login()).status_code == 200
                await manager.disconnect()
                assert (await client.get("/readyz")).status_code == 503
                assert await outageCodes() == [(503, "DB_503_NOT_READY")] * 2
                await manager.connect()
                assert (await client.get("/readyz")).status_code == 200
                assert (await login()).status_code == 200

    primary = getConfig()["DATABASE"]
    for key, value in {"pool_size": "1", "max_overflow": "0", "pool_timeout": "0.05"}.items():
        monkeypatch.setitem(primary, key, value)
    asyncio.run(verify())
