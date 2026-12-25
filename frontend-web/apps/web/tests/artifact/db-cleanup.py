"""Verify and restore only the isolated Web artifact test DB."""

import asyncio
import configparser
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import asyncpg

TARGET = "mywebtemplate_test"
EMPTY_STORES = (
    "t_bff_session", "t_bff_session_revocation", "t_hop_nonce", "t_rate_limit", "t_refresh_grace",
    "t_request_idempotency", "t_token_revocation", "t_password_reset_token",
)
ACCOUNT = re.compile(r"v2-009-[0-9a-f]{24}-[abc]@example\.invalid")


async def snapshot(connection):
    """Return only table counts and PostgreSQL/demo invariants."""
    return {
        "postgresVersion": await connection.fetchval("SHOW server_version_num"),
        "users": await connection.fetchval("SELECT count(*) FROM T_USER"),
        "argon2idDemo": await connection.fetchval(
            "SELECT count(*) FROM T_USER WHERE USER_ID = 'demo@demo.demo' AND PASSWORD_HASH_TXT LIKE '$argon2id$%'"
        ),
        "otherConnections": await connection.fetchval(
            "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()"
        ),
        **{table: await connection.fetchval(f"SELECT count(*) FROM {table}") for table in (*EMPTY_STORES, "t_task", "t_user_log")},
    }


async def run(operation):
    """Require the approved config and refuse concurrent test DB activity during cleanup."""
    if os.environ.get("BACKEND_CONFIG") != "config.test.ini" or os.environ.get("APP_ENV") != "test":
        raise ValueError("test configuration required")
    config = configparser.ConfigParser(interpolation=None)
    config.read(Path(__file__).resolve().parents[5] / "backend" / "config.test.ini", encoding="utf-8")
    if any(
        section.startswith("DATABASE") and section not in {"DATABASE", "DATABASE_MIGRATOR"}
        for section in config
    ):
        raise ValueError("unexpected extra application database configuration")
    if config.has_section("PASSWORD_RESET") and config["PASSWORD_RESET"].getboolean("enabled", fallback=False):
        raise ValueError("outbound reset mail must be disabled for artifact tests")
    database = config["DATABASE"]
    if database["database"] != TARGET or database["host"] != "127.0.0.1" or database["type"] != "postgresql":
        raise ValueError("unexpected fixture DB target")
    connection = await asyncpg.connect(
        host=database["host"], port=database.getint("port"), database=TARGET,
        user=database["user"], password=database["password"], timeout=4,
    )
    try:
        if await connection.fetchval("SELECT current_database()") != TARGET:
            raise ValueError("unexpected connected DB")
        if operation == "snapshot":
            print(json.dumps(await snapshot(connection)))
            return
        if operation == "reset-limits":
            await connection.execute("DELETE FROM T_RATE_LIMIT")
            print("{}")
            return
        if operation == "reset-token":
            account, token, expired = json.load(sys.stdin)
            if not ACCOUNT.fullmatch(account) or not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
                raise ValueError("invalid reset fixture")
            now = datetime.now(timezone.utc)
            async with connection.transaction():
                await connection.execute("DELETE FROM T_PASSWORD_RESET_TOKEN WHERE USER_ID = $1", account)
                await connection.execute(
                    "INSERT INTO T_PASSWORD_RESET_TOKEN (TOKEN_HASH_ID, USER_ID, INSERT_DT, EXPIRE_DT) VALUES ($1, $2, $3, $4)",
                    hashlib.sha256(token.encode()).hexdigest(), account, now - timedelta(minutes=1),
                    now + (timedelta(seconds=-1) if expired else timedelta(minutes=5)),
                )
            print("{}")
            return
        if operation == "password-state":
            (account,) = json.load(sys.stdin)
            if not ACCOUNT.fullmatch(account):
                raise ValueError("invalid password state fixture")
            row = await connection.fetchrow(
                """SELECT AUTH_VERSION_CNT AS version, PASSWORD_HASH_TXT LIKE '$argon2id$%' AS "isArgon2id",
                          (SELECT count(*) FROM T_BFF_SESSION WHERE USER_ID = $1) AS sessions,
                          (SELECT count(*) FROM T_PASSWORD_RESET_TOKEN
                            WHERE USER_ID = $1 AND USE_DT IS NULL) AS "activeResets",
                          (SELECT REASON_CD FROM T_BFF_SESSION_REVOCATION
                            WHERE USER_ID = $1 AND SCOPE_CD = 'USER') AS reason
                     FROM T_USER WHERE USER_ID = $1""",
                account,
            )
            print(json.dumps(dict(row)))
            return
        if operation != "restore":
            raise ValueError("unexpected fixture operation")
        accounts, before = json.load(sys.stdin)
        if not accounts or len(accounts) != len(set(accounts)) or not all(ACCOUNT.fullmatch(user) for user in accounts):
            raise ValueError("unexpected fixture accounts")
        if any(before[table] for table in EMPTY_STORES) or before["users"] != 1 or before["argon2idDemo"] != 1 or before["otherConnections"] != 0:
            raise ValueError("unexpected baseline")
        async with connection.transaction():
            if (await snapshot(connection))["otherConnections"] != 0:
                raise RuntimeError("test DB still has other connections")
            for table in EMPTY_STORES:
                await connection.execute(f"DELETE FROM {table}")
            for table in ("t_task", "t_user_log", "t_user"):
                await connection.execute(f"DELETE FROM {table} WHERE USER_ID = ANY($1::text[])", accounts)
            remaining = await snapshot(connection)
            if remaining != before:
                raise RuntimeError("isolated baseline did not match after restore")
        print(json.dumps(remaining))
    finally:
        await connection.close()


if __name__ == "__main__":
    try:
        asyncio.run(run(sys.argv[1]))
    except Exception as error:
        print(f"Test DB fixture {sys.argv[1]}: {type(error).__name__}", file=sys.stderr)
        sys.exit(1)
