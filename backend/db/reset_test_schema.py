"""Reset public and restore the app's ACLs on an explicitly approved test database."""

import asyncio
import os
from pathlib import Path

from sqlalchemy import URL
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from db.target import configuredDatabaseUrl, quotePostgresqlRole
from lib.Config import loadConfig, resolvePath
from lib.Logger import configureLogger, logger

APPROVAL_ENV = "MYWEB_TEST_DB_MUTATION_APPROVED"
LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})


class ResetRefused(RuntimeError):
    """A reset precondition failed; its message contains no configuration values."""


def resetTarget() -> tuple[URL, str, str]:
    """Validate both roles and the effective target before creating an engine."""
    if os.getenv(APPROVAL_ENV) != "1":
        raise ResetRefused(f"{APPROVAL_ENV}=1 is required.")
    configPath = os.getenv("BACKEND_CONFIG")
    if not configPath:
        raise ResetRefused("BACKEND_CONFIG must be specified explicitly.")
    path = Path(resolvePath(configPath)).resolve()
    if path.name == "config.ini":
        raise ResetRefused("Supply a dedicated test configuration, not config.ini.")
    config = loadConfig(str(path))
    if "DATABASE_MIGRATOR" not in config or "DATABASE" not in config:
        raise ResetRefused("Both DATABASE_MIGRATOR and DATABASE are required.")
    migrator = config["DATABASE_MIGRATOR"]
    app = config["DATABASE"]
    if any(
        section.get("type", "").strip().lower() != "postgresql"
        for section in (migrator, app)
    ):
        raise ResetRefused("Both roles must use PostgreSQL.")
    if any(
        not section.get("database", "").strip().endswith("_test")
        for section in (migrator, app)
    ):
        raise ResetRefused(
            "Schema reset requires a database ending in _test, without exceptions."
        )
    migratorUrl = configuredDatabaseUrl(migrator)
    appUrl = configuredDatabaseUrl(app)
    if (migratorUrl.database, migratorUrl.host, migratorUrl.port) != (
        appUrl.database,
        appUrl.host,
        appUrl.port,
    ):
        raise ResetRefused("Both roles must target the same database, host and port.")
    if migratorUrl.host not in LOOPBACK_HOSTS:
        raise ResetRefused("Schema reset requires a loopback host.")
    migratorRole = quotePostgresqlRole(migratorUrl.username)
    appRole = quotePostgresqlRole(appUrl.username)
    if migratorRole == appRole:
        raise ResetRefused("Migrator and app must use distinct roles.")
    return migratorUrl, migratorRole, appRole


async def resetTestSchema() -> None:
    """Verify the connected identity and atomically recreate public with test-role grants."""
    url, migratorRole, appRole = resetTarget()
    engine = create_async_engine(
        url, poolclass=NullPool, hide_parameters=True, connect_args={"timeout": 5}
    )
    try:
        async with engine.begin() as connection:
            result = await connection.exec_driver_sql(
                "SELECT CURRENT_DATABASE() AS database, CURRENT_USER AS role"
            )
            identity = result.mappings().one()
            database, role = identity["database"], identity["role"]
            if (
                database != url.database
                or not database.endswith("_test")
                or role != url.username
            ):
                raise ResetRefused(
                    "Connected database or role does not match the approved target."
                )
            statements = (
                "DROP SCHEMA public CASCADE",
                f"CREATE SCHEMA public AUTHORIZATION {migratorRole}",
                "REVOKE ALL ON SCHEMA public FROM PUBLIC",
                f"GRANT USAGE ON SCHEMA public TO {appRole}",
                f"ALTER DEFAULT PRIVILEGES FOR ROLE {migratorRole} IN SCHEMA public "
                f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {appRole}",
                f"ALTER DEFAULT PRIVILEGES FOR ROLE {migratorRole} IN SCHEMA public "
                f"GRANT USAGE, SELECT ON SEQUENCES TO {appRole}",
            )
            for statement in statements:
                await connection.exec_driver_sql(statement)
    finally:
        await engine.dispose()


def main() -> int:
    """Report only safe diagnostics: driver and INI errors may contain secrets."""
    configureLogger()
    try:
        asyncio.run(resetTestSchema())
    except ResetRefused as error:
        logger.warning(f"reset_test_schema: {error}")
        return 1
    except Exception as error:
        logger.error(f"reset_test_schema: failed ({type(error).__name__})")
        return 1
    logger.info("reset_test_schema: committed public schema reset and role grants")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
