"""Guard each Alembic command before even creating an engine."""

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy.engine import URL
from sqlalchemy.ext import asyncio as sqlalchemyAsync


@pytest.mark.parametrize("appEnv", ["dev", "test", "prod", None, "unknown"])
@pytest.mark.parametrize("dbType", ["postgresql", "mysql", "mariadb", "sqlite"])
@pytest.mark.parametrize("source", ["DATABASE_MIGRATOR", "DATABASE", "explicit"])
@pytest.mark.parametrize("operation", ["upgrade", "check", "current"])
def testAlembicRefusesNonTestBeforeEngineCreation(
    tmp_path, monkeypatch, appEnv, dbType, source, operation
):
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    monkeypatch.delenv("MYWEB_ALLOW_NON_TEST_DB", raising=False)
    if appEnv is None:
        monkeypatch.delenv("APP_ENV", raising=False)
    else:
        monkeypatch.setenv("APP_ENV", appEnv)
    target = str(tmp_path / "unapproved.sqlite") if dbType == "sqlite" else "unapproved"
    if source == "explicit":
        monkeypatch.delenv("BACKEND_CONFIG", raising=False)
        config.attributes["database_url"] = URL.create(dbType, database=target)
    else:
        backendConfig = tmp_path / "config.test.ini"
        appSection = (
            "[DATABASE]\ntype = sqlite\ndatabase = :memory:\n"
            if source == "DATABASE_MIGRATOR"
            else ""
        )
        backendConfig.write_text(
            f"{appSection}[{source}]\ntype = {dbType}\ndatabase = {target}\n",
            encoding="utf-8",
        )
        monkeypatch.setenv("BACKEND_CONFIG", str(backendConfig))

    def unexpectedEngine(*args, **kwargs):
        pytest.fail("Guard did not run before engine creation.")

    monkeypatch.setattr(sqlalchemyAsync, "create_async_engine", unexpectedEngine)
    handler = getattr(command, operation)
    args = ("head",) if operation == "upgrade" else ()
    unsupported = dbType in {"mysql", "mariadb"} or (dbType == "sqlite" and appEnv != "test")
    reason = "Unsupported database target type" if unsupported else "Non-test database target requires MYWEB_ALLOW_NON_TEST_DB=1"
    with pytest.raises(RuntimeError, match=reason):
        handler(config, *args)
    if dbType == "sqlite":
        assert not Path(target).exists()


@pytest.mark.parametrize(
    "rawUrl",
    [
        "postgresql+asyncpg://localhost/allowed_test?database=unapproved",
        "mysql+aiomysql://localhost/allowed_test?db=unapproved",
        "sqlite+aiosqlite:///file:unapproved.sqlite?uri=true",
    ],
)
def testExplicitUrlCannotOverrideGuardedTarget(rawUrl):
    from db.target import explicitDatabaseUrl

    with pytest.raises(RuntimeError, match="must not contain driver query options"):
        explicitDatabaseUrl(rawUrl)
