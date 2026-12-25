"""Alembic 실행기: 보호 정책을 통과한 명시 설정 DB 대상에만 마이그레이션을 적용한다."""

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
from lib.Logger import configureLogger


def migrationTarget() -> tuple[URL, str | None]:
    """보호 정책을 통과한 마이그레이션 URL과 ACL 회수용 앱 역할을 해석한다."""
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
    if section != "DATABASE_MIGRATOR" or "DATABASE" not in backendConfig:
        return url, None
    appUrl = configuredDatabaseUrl(backendConfig["DATABASE"])
    if url.username == appUrl.username:
        return url, None
    if (url.host, url.port, url.database) != (
        appUrl.host,
        appUrl.port,
        appUrl.database,
    ):
        raise RuntimeError("App and migrator must target the same PostgreSQL endpoint.")
    return url, quotePostgresqlRole(appUrl.username)


def versionHooks(appRole: str | None):
    """실제 리비전 적용 시에만 alembic_version 테이블의 기본 권한을 회수한다."""
    if appRole is None:
        return ()
    revoke = DDL(f"REVOKE ALL ON TABLE public.alembic_version FROM PUBLIC, {appRole}")

    def restrictVersionTable(ctx: MigrationContext, **_step) -> None:
        ctx.execute(revoke)

    return (restrictVersionTable,)


def migrate(connection: Connection, appRole: str | None) -> None:
    """보호된 연결에서 버전 관리 DDL과 메타데이터 드리프트 검사를 실행한다."""
    context.configure(
        connection=connection,
        target_metadata=metadata,
        compare_server_default=True,
        on_version_apply=versionHooks(appRole),
    )
    with context.begin_transaction():
        context.run_migrations()


async def migrateOnline(url: URL, appRole: str | None) -> None:
    """마이그레이션 역할 연결을 명령 종료 이후 남기지 않고 비동기 마이그레이션을 실행한다."""
    engine = create_async_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        async with engine.connect() as connection:
            await connection.run_sync(migrate, appRole)
    finally:
        await engine.dispose()


configureLogger()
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
