"""PostgreSQL fixtures: Alembic and seed use the migrator; the app never does."""

import asyncio
import os
import secrets
import sys
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from db_support import TEST_DB_MUTATION_APPROVAL_ENV, connectPg, resolvePgTestSettings

baseDir = str(Path(__file__).resolve().parents[1])
configPath = Path(baseDir) / "config.test.ini"
if configPath.resolve().name != "config.test.ini":
    raise pytest.UsageError("A dedicated config.test.ini is required.")
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)
os.environ["BACKEND_CONFIG"] = str(configPath)

pgAppSettings, pgAppConfigError = resolvePgTestSettings(baseDir)
pgTestSettings, pgMigratorConfigError = resolvePgTestSettings(baseDir, "DATABASE_MIGRATOR")
mutationApproved = os.environ.get(TEST_DB_MUTATION_APPROVAL_ENV) == "1"

INTEGRATION_TEST_FILES = {
    "test_audit_logging.py",
    "test_auth.py",
    "test_dashboard_api.py",
    "test_i18n.py",
    "test_i18n_observability.py",
    "test_observability.py",
    "test_profile_api.py",
    "test_sample_public_api.py",
    "test_transaction.py",
    "test_transaction_savepoint.py",
    "test_tx_logging.py",
}

DEMO_USER_ID = "demo@demo.demo"
CLEANUP_SQL = """
    DELETE FROM T_BFF_SESSION;
    DELETE FROM T_BFF_SESSION_REVOCATION;
    DELETE FROM T_PASSWORD_RESET_TOKEN;
    DELETE FROM T_USER_LOG;
    DELETE FROM T_TEST_TRANSACTION;
    DELETE FROM T_TOKEN;
    DELETE FROM T_HOP_NONCE;
    DELETE FROM T_RATE_LIMIT;
    DELETE FROM T_REFRESH_GRACE;
    DELETE FROM T_REQUEST_IDEMPOTENCY;
    DELETE FROM T_DATA;
    DELETE FROM T_SAMPLE_FORM_SUBMIT;
    DELETE FROM T_SAMPLE_ADMIN_USER;
    DELETE FROM T_SAMPLE_CONFIG;
    DELETE FROM T_SAMPLE_TASK;
"""


async def resetPgFixtures(settings, passwordHash: str) -> None:
    """Clear test rows, restore the demo login and never change the schema."""
    async with connectPg(settings) as connection, connection.transaction():
        await connection.execute(CLEANUP_SQL)
        await connection.execute("DELETE FROM T_USER WHERE USER_ID <> $1", DEMO_USER_ID)
        await connection.execute(
            """
            INSERT INTO T_USER (USER_ID, USER_PW, USER_NM, USER_EML, ROLE_CD)
            VALUES ($1, $2, 'Demo User', $1, 'user')
            ON CONFLICT (USER_ID) DO UPDATE SET
                USER_PW = EXCLUDED.USER_PW, USER_NM = EXCLUDED.USER_NM,
                USER_EML = EXCLUDED.USER_EML, ROLE_CD = EXCLUDED.ROLE_CD,
                NOTIFY_EMAIL = 0, NOTIFY_SMS = 0, NOTIFY_PUSH = 0, AUTH_VERSION = 0
            """,
            DEMO_USER_ID,
            passwordHash,
        )


def resetIntegrationDbState() -> None:
    """Reset fixture rows before an approved integration test."""
    if pgTestSettings is None:
        return
    from lib import Database as DB

    DB.dbManagers.clear()
    DB.setPrimaryDbName("main_db")
    asyncio.run(resetPgFixtures(pgTestSettings, demoPasswordHash))


def pytest_configure(config):
    config.addinivalue_line("markers", "backend_integration: requires approved PostgreSQL mutation")
    config.addinivalue_line("markers", "backend_db_free: no mutation needed in an integration test file")


def pytest_collection_modifyitems(items):
    for item in items:
        if item.path.name in INTEGRATION_TEST_FILES and item.get_closest_marker("backend_db_free") is None:
            item.add_marker(pytest.mark.backend_integration)
        if item.get_closest_marker("backend_integration") is not None and not mutationApproved:
            item.add_marker(pytest.mark.skip(reason=f"Requires {TEST_DB_MUTATION_APPROVAL_ENV}=1"))


demoPasswordHash = ""


def pytest_sessionstart(session):
    global demoPasswordHash
    if not mutationApproved:
        return
    if pgAppSettings is None or pgTestSettings is None:
        raise pytest.UsageError(pgAppConfigError or pgMigratorConfigError or "Test database settings incomplete.")
    if any(pgAppSettings[key] != pgTestSettings[key] for key in ("host", "port", "database")):
        raise pytest.UsageError("App and migrator must target the same isolated PostgreSQL database.")
    if pgAppSettings["user"] == pgTestSettings["user"]:
        raise pytest.UsageError("App and migrator must use distinct roles.")
    command.upgrade(Config(str(Path(baseDir) / "alembic.ini")), "head")
    from lib.Auth import hashPassword

    demoPasswordHash = asyncio.run(hashPassword("password123"))
    resetIntegrationDbState()


def pytest_sessionfinish(session, exitstatus):
    if mutationApproved and demoPasswordHash:
        resetIntegrationDbState()


testSigningKey = secrets.token_hex(32)


@pytest.fixture(autouse=True)
def useIsolatedSigningKey(monkeypatch):
    """Use a per-session test HMAC key in memory without changing config credentials."""
    from lib import Config as runtimeConfig

    load = runtimeConfig.loadConfig

    def loadWithTestKey(filename):
        config = load(filename)
        if runtimeConfig.resolvePath(filename) == str(configPath):
            config["AUTH"]["secret_key"] = testSigningKey
        return config

    monkeypatch.setattr(runtimeConfig, "loadConfig", loadWithTestKey)
    if runtimeConfig.configCachePath == str(configPath) and runtimeConfig.configCache is not None:
        monkeypatch.setitem(runtimeConfig.configCache["AUTH"], "secret_key", testSigningKey)


@pytest.fixture(autouse=True)
def isolatedStateTagSecret(monkeypatch):
    monkeypatch.setenv("MYWEB_STATE_TAG_SECRET", testSigningKey)


@pytest.fixture(autouse=True)
def resetBackendIntegrationState(request):
    if mutationApproved and request.node.get_closest_marker("backend_integration") is not None:
        resetIntegrationDbState()
