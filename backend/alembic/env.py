"""Alembic runner: only guarded, explicitly configured database targets."""

import asyncio
import os

from alembic import context
from alembic.migration import MigrationContext
from sqlalchemy import DDL, Connection, URL
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from db.metadata import metadata
from db.target import configuredDatabaseUrl, explicitDatabaseUrl, quotePostgresqlRole
from lib.Config import loadConfig


def migrationTarget() -> tuple[URL, str | None]:
    """Resolve the guarded migration URL and any accompanying app role for ACLs."""
    config = context.config
    rawUrl = config.attributes.get("database_url") or config.get_main_option(
        "sqlalchemy.url"
    )
    if rawUrl:
        return explicitDatabaseUrl(rawUrl), None
    configPath = os.getenv("BACKEND_CONFIG")
    if not configPath:
        raise RuntimeError(
            "Alembic requires BACKEND_CONFIG or an explicit database URL."
        )
    backendConfig = loadConfig(configPath)
    section = (
        "DATABASE_MIGRATOR" if "DATABASE_MIGRATOR" in backendConfig else "DATABASE"
    )
    url = configuredDatabaseUrl(backendConfig[section])
    if (
        section != "DATABASE_MIGRATOR"
        or url.get_backend_name() != "postgresql"
        or "DATABASE" not in backendConfig
    ):
        return url, None
    appUrl = configuredDatabaseUrl(backendConfig["DATABASE"])
    if appUrl.get_backend_name() != "postgresql" or url.username == appUrl.username:
        return url, None
    if (url.host, url.port, url.database) != (
        appUrl.host,
        appUrl.port,
        appUrl.database,
    ):
        raise RuntimeError("App and migrator must target the same PostgreSQL endpoint.")
    return url, quotePostgresqlRole(appUrl.username)


def versionHooks(appRole: str | None):
    """Revoke inherited default grants only on actual revision application."""
    if appRole is None:
        return ()
    revoke = DDL(f"REVOKE ALL ON TABLE public.alembic_version FROM PUBLIC, {appRole}")

    def restrictVersionTable(ctx: MigrationContext, **_step) -> None:
        ctx.execute(revoke)

    return (restrictVersionTable,)


def migrate(connection: Connection, appRole: str | None) -> None:
    """Run versioned DDL and drift checks on the guarded connection."""
    context.configure(
        connection=connection,
        target_metadata=metadata,
        compare_server_default=True,
        on_version_apply=versionHooks(appRole),
    )
    with context.begin_transaction():
        context.run_migrations()


async def migrateOnline(url: URL, appRole: str | None) -> None:
    """Avoid retaining any migration-role connections beyond the command."""
    engine = create_async_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        async with engine.connect() as connection:
            await connection.run_sync(migrate, appRole)
    finally:
        await engine.dispose()


url, appRole = migrationTarget()
if context.is_offline_mode():
    context.configure(
        url=url,
        target_metadata=metadata,
        literal_binds=True,
        on_version_apply=versionHooks(appRole),
    )
    with context.begin_transaction():
        context.run_migrations()
else:
    asyncio.run(migrateOnline(url, appRole))
