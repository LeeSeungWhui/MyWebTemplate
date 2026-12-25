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
    """설명: 연결·자원 부족·종료 오류만 DB_503_NOT_READY로 변환. 일반 SQL 오류는 행 값을 지운 뒤 그대로 전파. 갱신일: 2026-12-25"""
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
    """
    설명: 예외 사슬에서 UNIQUE 위반인지 판별
    처리 규칙: 드라이버에 가까운 예외의 SQLSTATE를 우선하고, 어디에도 없을 때만 문구로 판단
    갱신일: 2026-12-25
    """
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

        # 나중에 넣은 것부터 꺼내므로 드라이버 예외, 명시적 원인, 암시적 맥락 순서로 검사한다.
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

sqlCountVar: contextvars.ContextVar[list[int] | None] = contextvars.ContextVar("sql_count", default=None)


def getSqlCount() -> int:
    """설명: 현재 요청의 SQL 실행 수. 카운터가 없으면 만들어 이후 자식 작업과 함께 쓴다. 갱신일: 2026-12-25"""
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
    """설명: 등록된 기본 DB. 기동 전이나 종료 뒤에는 DB_503_NOT_READY. 갱신일: 2026-12-25"""
    manager = getManager()
    if manager is None:
        raise ServiceError("DB_503_NOT_READY")
    return manager


def incSqlCount(n: int = 1) -> None:
    """설명: 현재 요청의 SQL 실행 수를 n만큼 늘림. 갱신일: 2026-12-25"""
    counter = sqlCountVar.get()
    if counter is None:
        counter = [0]
        sqlCountVar.set(counter)
    counter[0] += n


def resetSqlCount() -> None:
    """설명: 새 카운터로 바꿔 실행 수를 0으로 되돌림. 앞서 만든 자식 작업은 이전 카운터를 계속 쓴다. 갱신일: 2026-12-25"""
    sqlCountVar.set([0])


class DatabaseManager:
    """설명: 앱 수명 동안 유지하는 비동기 커넥션 풀과 이름 있는 쿼리 실행기. 갱신일: 2026-12-25"""

    def __init__(self, databaseUrl: str | URL, *, poolSettings: DatabasePoolSettings | None = None):
        """설명: 접속 대상과 풀 설정만 보관. PostgreSQL이 아닌 주소는 연결을 시도하지 않고 거부. 갱신일: 2026-12-25"""
        url = make_url(databaseUrl)
        self._url = url.set(drivername=asyncDatabaseDriver(url.get_backend_name()))
        self.databaseUrl = self._url.render_as_string(hide_password=True)
        self._poolSettings = poolSettings
        self.engine: AsyncEngine | None = None
        self.connectionContext: contextvars.ContextVar[tuple[asyncio.Task[Any] | None, AsyncConnection] | None] = (
            contextvars.ContextVar("transaction_connection", default=None)
        )

    async def connect(self) -> None:
        """설명: 커넥션 풀을 만들고 한 번 조회해 확인. 실패하거나 취소되면 풀을 닫고 예외를 전파. 갱신일: 2026-12-25"""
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
        """설명: 커넥션 풀을 닫음. 이후 실행은 DB_503_NOT_READY. 갱신일: 2026-12-25"""
        engine, self.engine = self.engine, None
        if engine is not None:
            await engine.dispose()

    def activeConnection(self) -> AsyncConnection | None:
        """설명: 현재 작업이 연 트랜잭션의 커넥션. 부모 작업에게서 물려받은 커넥션은 쓰지 않고 None. 갱신일: 2026-12-25"""
        context = self.connectionContext.get()
        return context[1] if context is not None and context[0] is asyncio.current_task() else None

    def requireEngine(self) -> AsyncEngine:
        """설명: 연결된 엔진. 기동 전이나 종료 뒤에는 DB_503_NOT_READY. 갱신일: 2026-12-25"""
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
        """
        설명: 열린 트랜잭션이 있으면 그 커넥션을 쓰고, 없으면 문장 하나를 독립 트랜잭션으로 커밋
        처리 규칙: INSERT … RETURNING처럼 행을 읽는 문장도 쓰기일 수 있으므로 조회도 커밋한다
        갱신일: 2026-12-25
        """
        active = self.activeConnection()
        if active is not None:
            yield active
        else:
            async with self.requireEngine().begin() as connection:
                yield connection

    async def _run(self, *, query: str, values: dict[str, Any] | None, operation: str) -> Any:
        """설명: 값은 바인드로만 전달하고, 커넥션을 돌려주기 전에 결과를 모두 읽음. 갱신일: 2026-12-25"""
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
        """설명: 모든 문장에 바인드 검사, 마스킹한 로그, 실행 수 집계를 똑같이 적용. 갱신일: 2026-12-25"""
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
        """설명: SQL을 실행하고 영향받은 행 수를 반환. 조건절에 직접 쓴 값은 거부. 갱신일: 2026-12-25"""
        return await self._execute("execute", query, values, queryName)

    async def fetchOne(self, query: str, values: dict[str, Any] | None = None, queryName: str | None = None) -> dict[str, Any] | None:
        """설명: 첫 행을 dict로 반환. 행이 없으면 None. 갱신일: 2026-12-25"""
        return await self._execute("fetchOne", query, values, queryName)

    async def fetchAll(self, query: str, values: dict[str, Any] | None = None, queryName: str | None = None) -> list[dict[str, Any]]:
        """설명: 모든 행을 dict 목록으로 반환. 갱신일: 2026-12-25"""
        return await self._execute("fetchAll", query, values, queryName)

    async def executeQuery(self, queryName: str, values: dict[str, Any] | None = None) -> Any:
        """설명: 등록된 쿼리를 실행하고 영향받은 행 수를 반환. 갱신일: 2026-12-25"""
        return await self._execute("executeQuery", queryRegistry.requireQuery(queryName), values, queryName)

    async def fetchOneQuery(self, queryName: str, values: dict[str, Any] | None = None) -> dict[str, Any] | None:
        """설명: 등록된 쿼리의 첫 행을 dict로 반환. 행이 없으면 None. 갱신일: 2026-12-25"""
        return await self._execute("fetchOneQuery", queryRegistry.requireQuery(queryName), values, queryName)

    async def fetchAllQuery(self, queryName: str, values: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        """설명: 등록된 쿼리의 모든 행을 dict 목록으로 반환. 갱신일: 2026-12-25"""
        return await self._execute("fetchAllQuery", queryRegistry.requireQuery(queryName), values, queryName)
