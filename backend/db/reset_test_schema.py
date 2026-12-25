"""
파일명: backend/db/reset_test_schema.py
작성자: LSH
갱신일: 2026-12-25
설명: 명시적으로 승인한 테스트 DB의 public 스키마를 비우고 앱 역할 권한을 복구
"""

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
    """설명: 초기화 전제 조건 위반. 문구에 설정값을 담지 않는다. 갱신일: 2026-12-25"""


def resetTarget() -> tuple[URL, str, str]:
    """
    설명: 엔진을 만들기 전에 접속 대상과 두 역할을 검사
    실패 동작: 승인 변수, 전용 설정, _test 이름, 루프백, 역할 분리 중 하나라도 어긋나면 ResetRefused
    반환값: 마이그레이터 URL, 마이그레이터 역할, 앱 역할
    갱신일: 2026-12-25
    """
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
    """
    설명: 접속한 DB와 역할을 다시 확인한 뒤 public 스키마를 한 트랜잭션에서 지우고 새로 만듦
    부작용: 테스트 DB의 모든 테이블이 사라지고, 앱 역할은 이후 테이블의 DML 권한만 얻는다
    갱신일: 2026-12-25
    """
    url, migratorRole, appRole = resetTarget()
    engine = create_async_engine(
        url, poolclass=NullPool, hide_parameters=True, connect_args={"timeout": 5}
    )
    try:
        async with engine.begin() as connection:
            result = await connection.exec_driver_sql(
                "SELECT CURRENT_CATALOG AS database, CURRENT_USER AS role"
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
    """
    설명: 명령행 진입점. 승인된 테스트 DB만 초기화
    실패 동작: 드라이버와 INI 오류에는 비밀값이 있을 수 있어 종류만 출력
    반환값: 성공은 0, 거부와 실패는 1
    갱신일: 2026-12-25
    """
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
