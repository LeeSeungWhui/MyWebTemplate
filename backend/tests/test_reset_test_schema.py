"""No unsafe reset target reaches engine creation or executes DDL."""

import asyncio
from configparser import ConfigParser
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest

from db import reset_test_schema as reset


@pytest.fixture
def resetConfig(tmp_path, monkeypatch):
    config = ConfigParser()
    target = {
        "type": "postgresql",
        "database": "isolated_test",
        "host": "127.0.0.1",
        "port": "5432",
    }
    config.read_dict(
        {
            "DATABASE_MIGRATOR": {**target, "user": "test_migrator"},
            "DATABASE": {**target, "user": "test_app"},
        }
    )
    path = tmp_path / "reset.test.ini"
    monkeypatch.setenv(reset.APPROVAL_ENV, "1")
    monkeypatch.setenv("BACKEND_CONFIG", str(path))
    monkeypatch.delenv("MYWEB_ALLOW_NON_TEST_DB", raising=False)
    return config, path


def writeConfig(config, path):
    with path.open("w", encoding="utf-8") as handle:
        config.write(handle)


@pytest.mark.parametrize(
    "env, value",
    [(reset.APPROVAL_ENV, None), (reset.APPROVAL_ENV, "0"), ("BACKEND_CONFIG", None)],
)
def testResetNeedsApprovalAndExplicitConfig(resetConfig, monkeypatch, env, value):
    config, path = resetConfig
    writeConfig(config, path)
    if value is None:
        monkeypatch.delenv(env)
    else:
        monkeypatch.setenv(env, value)
    monkeypatch.setattr(
        reset,
        "loadConfig",
        lambda *_: pytest.fail("Must refuse before reading configuration."),
    )
    monkeypatch.setattr(
        reset,
        "create_async_engine",
        lambda *_a, **_k: pytest.fail("Must not create an engine."),
    )
    with pytest.raises(reset.ResetRefused, match=env):
        asyncio.run(reset.resetTestSchema())


@pytest.mark.parametrize(
    "sections, key, value, allowNonTest, reason",
    [
        (
            ("DATABASE_MIGRATOR", "DATABASE"),
            "database",
            "unapproved",
            False,
            "ending in _test",
        ),
        (
            ("DATABASE_MIGRATOR", "DATABASE"),
            "database",
            "unapproved",
            True,
            "ending in _test",
        ),
        (("DATABASE_MIGRATOR", "DATABASE"), "host", "127.0.0.2", False, "loopback"),
        (("DATABASE",), "user", "test_migrator", False, "distinct"),
        (("DATABASE",), "database", "other_test", False, "same database"),
        (("DATABASE",), "host", "::1", False, "same database"),
        (("DATABASE",), "port", "5433", False, "same database"),
        (("DATABASE",), "type", "sqlite", False, "PostgreSQL"),
        (("DATABASE_MIGRATOR",), "type", "mysql", False, "PostgreSQL"),
        (("DATABASE",), "user", "invalid-role", False, "role identifier"),
        (("DATABASE_MIGRATOR",), "user", "invalid-role", False, "role identifier"),
        (("DATABASE_MIGRATOR",), None, None, False, "Both DATABASE_MIGRATOR"),
        (("DATABASE",), None, None, False, "Both DATABASE_MIGRATOR"),
    ],
)
def testResetRejectsTargetBeforeEngineCreation(
    resetConfig, monkeypatch, sections, key, value, allowNonTest, reason
):
    config, path = resetConfig
    for section in sections:
        if key is None:
            config.remove_section(section)
        else:
            config[section][key] = value
    writeConfig(config, path)
    if allowNonTest:
        monkeypatch.setenv("MYWEB_ALLOW_NON_TEST_DB", "1")
    monkeypatch.setattr(
        reset,
        "create_async_engine",
        lambda *_a, **_k: pytest.fail("Must not create an engine."),
    )
    with pytest.raises((reset.ResetRefused, ValueError), match=reason):
        asyncio.run(reset.resetTestSchema())


@pytest.mark.parametrize(
    "identity",
    [
        ("unapproved", "test_migrator"),
        ("different_test", "test_migrator"),
        ("isolated_test", "test_app"),
    ],
)
def testResetRechecksConnectedIdentityBeforeIssuingDdl(
    resetConfig, monkeypatch, identity
):
    config, path = resetConfig
    writeConfig(config, path)
    issued = []
    disposed = []

    async def execDriverSql(statement):
        issued.append(statement)
        return SimpleNamespace(
            mappings=lambda: SimpleNamespace(one=lambda: {"database": identity[0], "role": identity[1]})
        )

    @asynccontextmanager
    async def begin():
        yield SimpleNamespace(exec_driver_sql=execDriverSql)

    async def dispose():
        disposed.append(True)

    monkeypatch.setattr(
        reset,
        "create_async_engine",
        lambda *_a, **_k: SimpleNamespace(begin=begin, dispose=dispose),
    )
    with pytest.raises(reset.ResetRefused, match="Connected database or role"):
        asyncio.run(reset.resetTestSchema())
    assert issued == ["SELECT CURRENT_DATABASE() AS database, CURRENT_USER AS role"]
    assert disposed == [True]


def testResetExecutesSixOrderedStatementsWithQuotedRoles(resetConfig, monkeypatch):
    config, path = resetConfig
    config["DATABASE_MIGRATOR"]["user"] = "FixtureMigrator"
    config["DATABASE"]["user"] = "FixtureApp"
    writeConfig(config, path)
    events = []

    async def execDriverSql(statement):
        events.append(statement)
        return SimpleNamespace(mappings=lambda: SimpleNamespace(
            one=lambda: {"database": "isolated_test", "role": "FixtureMigrator"},
        ))

    @asynccontextmanager
    async def begin():
        events.append("begin")
        yield SimpleNamespace(exec_driver_sql=execDriverSql)
        events.append("commit")

    async def dispose():
        events.append("dispose")

    monkeypatch.setattr(reset, "create_async_engine", lambda *_a, **_k: SimpleNamespace(begin=begin, dispose=dispose))
    asyncio.run(reset.resetTestSchema())

    assert events == [
        "begin",
        "SELECT CURRENT_DATABASE() AS database, CURRENT_USER AS role",
        "DROP SCHEMA public CASCADE",
        'CREATE SCHEMA public AUTHORIZATION "FixtureMigrator"',
        "REVOKE ALL ON SCHEMA public FROM PUBLIC",
        'GRANT USAGE ON SCHEMA public TO "FixtureApp"',
        'ALTER DEFAULT PRIVILEGES FOR ROLE "FixtureMigrator" IN SCHEMA public '
        'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "FixtureApp"',
        'ALTER DEFAULT PRIVILEGES FOR ROLE "FixtureMigrator" IN SCHEMA public '
        'GRANT USAGE, SELECT ON SEQUENCES TO "FixtureApp"',
        "commit",
        "dispose",
    ]


def testResetRefusesDirectAndSymlinkedConfigIni(resetConfig, monkeypatch):
    config, alias = resetConfig
    forbidden = alias.with_name("config.ini")
    writeConfig(config, forbidden)
    alias.symlink_to(forbidden)
    monkeypatch.setattr(reset, "loadConfig", lambda *_: pytest.fail("Must not read config.ini."))
    monkeypatch.setattr(reset, "create_async_engine", lambda *_a, **_k: pytest.fail("Must not connect."))

    for path in (forbidden, alias):
        monkeypatch.setenv("BACKEND_CONFIG", str(path))
        with pytest.raises(reset.ResetRefused, match="not config.ini"):
            asyncio.run(reset.resetTestSchema())
