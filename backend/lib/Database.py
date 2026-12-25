"""
파일명: backend/lib/Database.py
작성자: LSH
갱신일: 2026-12-25
설명: 기본 PostgreSQL 커넥션 풀, 트랜잭션, 이름 있는 쿼리 실행
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator, Generator
from contextlib import asynccontextmanager, contextmanager
from typing import Any
import contextvars

from asyncpg import PostgresError
from sqlalchemy import text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import DBAPIError, TimeoutError as PoolTimeoutError
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, create_async_engine

from lib.Config import DatabasePoolSettings, asyncDatabaseDriver
from lib.Logger import logger
from lib.QueryRegistry import queryRegistry
from lib.ServiceError import ServiceError
from lib.SqlLexer import escapeLiteralColons, validateBindParameters
from lib.SqlLog import logQuery


# SQLSTATE 08(연결), 53(접속 한도 등 자원 부족), 57(종료·statement timeout)은 쿼리 결함이 아니라 서버 상태다.
UNAVAILABLE_SQLSTATE_CLASSES = ("08", "53", "57")


@contextmanager
def mapUnavailableDatabase() -> Generator[None]:
    """Translate connection, resource and shutdown failures without recoding ordinary SQL errors."""
    try:
        yield
    except (PoolTimeoutError, OSError) as error:
        raise ServiceError("DB_503_NOT_READY") from error
    except DBAPIError as error:
        sqlState = getattr(error.orig, "sqlstate", None) or ""
        if error.connection_invalidated or sqlState.startswith(UNAVAILABLE_SQLSTATE_CLASSES):
            raise ServiceError("DB_503_NOT_READY") from error
        dropRowValues(error)
        raise


def dropRowValues(error: BaseException | None) -> None:
    """
    설명: PostgreSQL DETAIL을 예외 사슬에서 제거. 실패한 행의 이메일·비밀번호 해시가 traceback 로그에 남지 않게 한다
    처리 규칙: SQLSTATE와 제약 조건 이름은 보존
    갱신일: 2026-12-25
    """
    while error is not None:
        if error.args and isinstance(error.args[0], str):
            error.args = (error.args[0].partition("\nDETAIL:")[0], *error.args[1:])
        if isinstance(error, PostgresError):
            vars(error).pop("detail", None)
        error = error.__cause__


def isUniqueViolationError(error: BaseException | None) -> bool:
    """Prefer the nearest driver error's metadata over localized or echoed SQL text."""
    if error is None:
        return False

    pending = [error]
    visited: dict[int, BaseException] = {}
    while pending:
        current = pending.pop()
        errorId = id(current)
        if errorId in visited:
            continue
        visited[errorId] = current

        sqlstate = getattr(current, "sqlstate", None)
        pgcode = getattr(current, "pgcode", None)
        if "23505" in (sqlstate, pgcode):
            return True
        if sqlstate is not None or pgcode is not None:
            return False
        if type(current).__name__ == "UniqueViolationError":
            return True

        # LIFO: unwrap the driver first, then explicit cause, then implicit context.
        for linked in (current.__context__, current.__cause__, getattr(current, "orig", None)):
            if isinstance(linked, BaseException):
                pending.append(linked)

    duplicateTokens = ("duplicate key", "violates unique constraint")
    for current in visited.values():
        if len(current.args) != 1 or not isinstance(current.args[0], str):
            continue
        message = current.args[0].lower()
        if any(token in message for token in duplicateTokens):
            return True
    return False


primaryManager: DatabaseManager | None = None

# 요청 단위 SQL 카운터(ContextVar)
sqlCountVar: contextvars.ContextVar[list[int] | None] = contextvars.ContextVar("sql_count", default=None)


def getSqlCount() -> int:
    """Read the count, seeding a shared counter before any child tasks are spawned."""
    counter = sqlCountVar.get()
    if counter is None:
        counter = [0]
        sqlCountVar.set(counter)
    return counter[0]


async def startManager(manager: DatabaseManager) -> None:
    """설명: 기본 DB로 등록한 뒤 연결. 연결에 실패해도 등록은 남아 readiness가 503을 반환. 갱신일: 2026-12-25"""
    global primaryManager
    primaryManager = manager
    await manager.connect()


async def closeManager() -> None:
    """설명: 기본 DB 등록을 해제하고 커넥션 풀을 닫음. 닫기 실패는 로그만 남겨 나머지 종료 절차를 막지 않는다. 갱신일: 2026-12-25"""
    global primaryManager
    manager, primaryManager = primaryManager, None
    if manager is None:
        return
    try:
        await manager.disconnect()
    except Exception as error:
        logger.error(f"database disconnect failed: {type(error).__name__}")


def getManager() -> DatabaseManager | None:
    """설명: 등록된 기본 DB. 기동 전이나 종료 뒤에는 None. 갱신일: 2026-12-25"""
    return primaryManager


def requireManager() -> DatabaseManager:
    """설명: 기본 저장소 미준비 시 공통 503 오류 반환. 갱신일: 2026-12-13"""
    manager = getManager()
    if manager is None:
        raise ServiceError("DB_503_NOT_READY")
    return manager


def incSqlCount(n: int = 1) -> None:
    """설명: 현재 컨텍스트 SQL 카운터 증 부작용: sqlCountVar 값 n만큼 증가. 갱신일: 2025-11-12"""
    counter = sqlCountVar.get()
    if counter is None:
        counter = [0]
        sqlCountVar.set(counter)
    counter[0] += n


def resetSqlCount() -> None:
    """설명: 현재 컨텍스트 SQL 카운터 0 초기화 부작용: sqlCountVar 값 0으로 재설정. 갱신일: 2026-02-22"""
    # 새 mutable counter를 발급해 이후 컨텍스트를 기존 child task와 분리한다.
    sqlCountVar.set([0])


class DatabaseManager:
    """Lifespan-owned async pool and named-query execution."""

    def __init__(self, databaseUrl: str | URL, *, poolSettings: DatabasePoolSettings | None = None):
        """Refuse any driver but PostgreSQL without opening a connection."""
        url = make_url(databaseUrl)
        self._url = url.set(drivername=asyncDatabaseDriver(url.get_backend_name()))
        self.databaseUrl = self._url.render_as_string(hide_password=True)
        self._poolSettings = poolSettings
        self.engine: AsyncEngine | None = None
        self.connectionContext: contextvars.ContextVar[tuple[asyncio.Task[Any] | None, AsyncConnection] | None] = (
            contextvars.ContextVar("transaction_connection", default=None)
        )

    async def connect(self) -> None:
        """Open and probe the pool; dispose it if startup fails or is cancelled."""
        if self.engine is not None:
            return
        engine = create_async_engine(
            self._url, pool_pre_ping=True, hide_parameters=True, **(self._poolSettings or {}),
        )
        try:
            async with engine.connect() as connection:
                await connection.exec_driver_sql("SELECT 1")
        except BaseException:
            await engine.dispose()
            raise
        self.engine = engine
        logger.info(f"Connected to database {self.databaseUrl}")

    async def disconnect(self) -> None:
        """Dispose of all idle pool connections at lifespan shutdown."""
        engine, self.engine = self.engine, None
        if engine is not None:
            await engine.dispose()

    def activeConnection(self) -> AsyncConnection | None:
        """Return this task's transaction connection, never a parent's inherited connection."""
        context = self.connectionContext.get()
        return context[1] if context is not None and context[0] is asyncio.current_task() else None

    def requireEngine(self) -> AsyncEngine:
        """Map use before or after lifespan to the standard not-ready error."""
        if self.engine is None:
            raise ServiceError("DB_503_NOT_READY")
        return self.engine

    @asynccontextmanager
    async def transaction(self, *, isolation: str | None = None) -> AsyncGenerator[None]:
        """
        설명: 바깥 트랜잭션은 커넥션 하나를 점유하고, 같은 작업 안의 중첩은 SAVEPOINT로 처리
        실패 동작: 중첩 트랜잭션의 격리 수준은 바꿀 수 없으므로 ValueError. 본문 예외와 취소는 롤백 후 재전파
        갱신일: 2026-12-25
        """
        with mapUnavailableDatabase():
            active = self.activeConnection()
            if active is not None:
                if isolation is not None:
                    raise ValueError("A nested transaction cannot change the isolation level")
                async with active.begin_nested():
                    yield
                return
            async with self.requireEngine().connect() as connection:
                if isolation is not None:
                    await connection.execution_options(isolation_level=isolation)
                async with connection.begin():
                    token = self.connectionContext.set((asyncio.current_task(), connection))
                    try:
                        yield
                    finally:
                        self.connectionContext.reset(token)

    @asynccontextmanager
    async def statementConnection(self) -> AsyncGenerator[AsyncConnection]:
        """Reuse an enclosing transaction or commit the standalone statement on success.

        Row-returning statements can also write (e.g. INSERT ... RETURNING).
        """
        active = self.activeConnection()
        if active is not None:
            yield active
        else:
            async with self.requireEngine().begin() as connection:
                yield connection

    async def _run(self, *, query: str, values: dict[str, Any] | None, operation: str) -> Any:
        """Execute with SQLAlchemy's bound parameters and consume results before releasing the connection."""
        with mapUnavailableDatabase():
            async with self.statementConnection() as connection:
                result = await connection.execute(text(escapeLiteralColons(query)), values)
                if operation == "execute":
                    return result.rowcount
                if operation == "fetchOne":
                    row = result.mappings().first()
                    return dict(row) if row is not None else None
                return [dict(row) for row in result.mappings()]

    async def _execute(
        self, operation: str, query: str, values: dict[str, Any] | None, queryName: str | None,
    ) -> Any:
        """Apply validation, masked logging and accounting uniformly to each statement."""
        validateBindParameters(query, values, allowStaticLiteral=operation.endswith("Query"))
        mode = operation.removesuffix("Query")
        logQuery(mode, query, values, queryName)
        incSqlCount()
        result = await self._run(query=query, values=values, operation=mode)
        if mode == "execute":
            logger.info(f"rows_affected={result}")
        else:
            count = len(result) if mode == "fetchAll" else int(result is not None)
            logger.info(f"rows_returned={count}")
        return result

    async def execute(self, query: str, values: dict[str, Any] | None = None, queryName: str | None = None) -> Any:
        """Execute raw SQL with checked binds and return the affected row count."""
        return await self._execute("execute", query, values, queryName)

    async def fetchOne(self, query: str, values: dict[str, Any] | None = None, queryName: str | None = None) -> dict[str, Any] | None:
        """Return the first raw-query row as a plain dictionary, or None."""
        return await self._execute("fetchOne", query, values, queryName)

    async def fetchAll(self, query: str, values: dict[str, Any] | None = None, queryName: str | None = None) -> list[dict[str, Any]]:
        """Return all raw-query rows as plain dictionaries."""
        return await self._execute("fetchAll", query, values, queryName)

    async def executeQuery(self, queryName: str, values: dict[str, Any] | None = None) -> Any:
        """Execute a registered write with its named bind values."""
        return await self._execute("executeQuery", queryRegistry.requireQuery(queryName), values, queryName)

    async def fetchOneQuery(self, queryName: str, values: dict[str, Any] | None = None) -> dict[str, Any] | None:
        """Read one row using a registered query key."""
        return await self._execute("fetchOneQuery", queryRegistry.requireQuery(queryName), values, queryName)

    async def fetchAllQuery(self, queryName: str, values: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        """Read all rows using a registered query key."""
        return await self._execute("fetchAllQuery", queryRegistry.requireQuery(queryName), values, queryName)
