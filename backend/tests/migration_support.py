"""
파일명: backend/tests/migration_support.py
작성자: LSH
갱신일: 2026-12-25
설명: 공용 테스트 스키마와 분리된 임시 스키마에서 실제 Alembic 리비전을 실행하는 도구
"""

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import URL, Connection, text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from db.metadata import metadata
from lib.Database import DatabaseManager

PROBE_SCHEMA = "migration_probe"
SCRIPTS = ScriptDirectory.from_config(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")))


def upgrade(connection: Connection, base: str, target: str) -> None:
    """설명: base 다음 리비전부터 target까지 실제 upgrade()를 차례로 실행. 갱신일: 2026-12-25"""
    with Operations.context(MigrationContext.configure(connection)):
        for revision in reversed(list(SCRIPTS.iterate_revisions(target, base))):
            revision.module.upgrade()


def schemaDrift(connection: Connection) -> list:
    """설명: head까지 옮긴 스키마와 metadata.py의 차이. 같으면 빈 목록. 갱신일: 2026-12-25"""
    return compare_metadata(MigrationContext.configure(connection, opts={"compare_server_default": True}), metadata)


@asynccontextmanager
async def migrationManager(settings: dict[str, Any] | None):
    """
    설명: 임시 스키마만 보는 DatabaseManager를 열고, 끝나면 스키마째 삭제
    처리 규칙: 세션 TimeZone은 실제 서버와 같은 Asia/Seoul로 고정한다
    갱신일: 2026-12-25
    """
    assert settings is not None, "approved test database settings are required"
    url = URL.create(
        "postgresql+asyncpg", username=settings["user"], password=settings["password"],
        host=settings["host"], port=settings["port"], database=settings["database"],
    )
    admin = create_async_engine(url, poolclass=NullPool)
    manager = DatabaseManager(url)
    manager.engine = create_async_engine(
        url, poolclass=NullPool,
        connect_args={"server_settings": {"search_path": PROBE_SCHEMA, "timezone": "Asia/Seoul"}},
    )
    try:
        async with admin.begin() as connection:
            await connection.execute(text(f"DROP SCHEMA IF EXISTS {PROBE_SCHEMA} CASCADE"))
            await connection.execute(text(f"CREATE SCHEMA {PROBE_SCHEMA}"))
        yield manager
    finally:
        await manager.disconnect()
        async with admin.begin() as connection:
            await connection.execute(text(f"DROP SCHEMA IF EXISTS {PROBE_SCHEMA} CASCADE"))
        await admin.dispose()
