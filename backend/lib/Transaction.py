"""
파일명: backend/lib/Transaction.py
작성자: LSH
갱신일: 2026-02-24
설명: 단일/다중 DB 트랜잭션 데코레이터와 예외 처리 유틸
"""

from __future__ import annotations

import asyncio
import re
import time
import uuid
from collections.abc import AsyncGenerator
from contextlib import AsyncExitStack, asynccontextmanager
from functools import wraps
from typing import Awaitable, Callable, List, Tuple, TypeVar, Union

from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncTransaction

from lib.Database import dbManagers
from lib import Database as DB
from lib.RequestContext import getRequestId
from lib.Logger import logger
from lib.ServiceError import ServiceError


class TransactionError(Exception):
    pass


TransactionResult = TypeVar("TransactionResult")


@asynccontextmanager
async def transactionScope(manager: DB.DatabaseManager, *, isolation: str | None = None) -> AsyncGenerator[None]:
    """Check out one connection per outer transaction and use savepoints for nesting."""
    with DB.mapUnavailableDatabase():
        async with AsyncExitStack() as stack:
            active = manager.activeConnection()
            if active is not None:
                await stack.enter_async_context(active.begin_nested())
            else:
                connection = await stack.enter_async_context(manager.requireEngine().connect())
                if isolation:
                    await connection.execution_options(isolation_level=isolation.replace("_", " ").upper())
                await stack.enter_async_context(connection.begin())
            if active is not None:
                yield
            else:
                token = manager.connectionContext.set((asyncio.current_task(), connection))
                try:
                    yield
                finally:
                    manager.connectionContext.reset(token)


def transaction(
    dbNames: Union[str, List[str]],
    *,
    isolation: str | None = None,
    timeoutMs: int | None = None,
    retries: int = 0,
    retryOn: Tuple[type[BaseException], ...] = (),
):
    """
    설명: 단일/다중 DB 트랜잭션과 중첩 savepoint를 적용한다.
    처리 규칙: timeoutMs는 커넥션 획득·본문·커밋을 포함한 단일 시도를 제한한다.
    실패 동작: 미지원 키워드 인자 전달 시 TypeError를 발생
    인자: dbNames/isolation/timeoutMs/retries/retryOn
    갱신일: 2026-02-28
    """
    if isinstance(dbNames, str):
        dbList = [dbNames]
    else:
        dbList = list(dbNames)

    timeout = timeoutMs / 1000 if timeoutMs and timeoutMs > 0 else None
    isolation = isolation.strip() if isolation else None

    def decorator(func):
        """
        설명: 트랜잭션 옵션을 캡처한 데코레이터 생성
        처리 규칙: 외부에서 전달된 옵션을 고정한 wrapper를 반환
        반환값: 트랜잭션 경계를 적용한 비동기 wrapper 함수
        갱신일: 2026-02-28
        """

        @wraps(func)
        async def wrapper(*args, **kwargs):
            """
            설명: 대상 함수 실행 경로에 트랜잭션/재시도 정책 적용
            실패 동작: 예외 발생 시 롤백 로그를 남기고 retryOn/retries 조건에 따라 재시도 후 최종 예외를 재전파
            갱신일: 2026-02-26
            """
            attempt = 0
            while True:
                attempt += 1
                txId = uuid.uuid4().hex[:12]
                started = time.perf_counter()
                startCount = DB.getSqlCount()
                try:
                    async with asyncio.timeout(timeout), AsyncExitStack() as stack:
                        for name in dbList:
                            if name not in dbManagers:
                                raise ServiceError("DB_503_NOT_READY")
                            await stack.enter_async_context(dbManagers[name].transaction(isolation=isolation))
                            logger.info(
                                f"tx.begin txId={txId} db={name} isolation={isolation} timeoutMs={timeoutMs} requestId={getRequestId()}"
                            )
                        result = await func(*args, **kwargs)
                except BaseException as error:
                    sqlCount = max(0, DB.getSqlCount() - startCount)
                    logger.error(
                        f"tx.rollback txId={txId} error={type(error).__name__} sql_count={sqlCount} requestId={getRequestId()}"
                    )
                    cause = error.orig if isinstance(error, DBAPIError) else error
                    if not isinstance(error, Exception) or attempt > retries or (
                        retryOn and not isinstance(error, retryOn) and not isinstance(cause, retryOn)
                    ):
                        raise
                    await sleepBackoff(attempt)
                else:
                    # Commit already succeeded; never retry the operation after this point.
                    elapsedMs = int((time.perf_counter() - started) * 1000)
                    sqlCount = max(0, DB.getSqlCount() - startCount)
                    logger.info(f"tx.commit txId={txId} latency_ms={elapsedMs} sql_count={sqlCount} requestId={getRequestId()}")
                    return result
                finally:
                    elapsedMs = int((time.perf_counter() - started) * 1000)
                    logger.info(f"tx.end txId={txId} latency_ms={elapsedMs} requestId={getRequestId()}")

        return wrapper

    return decorator


async def runInTransaction(
    dbNames: Union[str, List[str]],
    operation: Callable[[], Awaitable[TransactionResult]],
    *,
    isolation: str | None = None,
    timeoutMs: int | None = None,
    retries: int = 0,
    retryOn: Tuple[type[BaseException], ...] = (),
) -> TransactionResult:
    """
    설명: 비동기 콜백을 단일/다중 DB 트랜잭션 경계 안에서 실행
    처리 규칙: transaction() 데코레이터 옵션을 그대로 재사용해 operation 실행 결과를 반환
    반환값: operation 비동기 콜백의 반환값
    갱신일: 2026-03-06
    """

    @transaction(
        dbNames,
        isolation=isolation,
        timeoutMs=timeoutMs,
        retries=retries,
        retryOn=retryOn,
    )
    async def runOperation() -> TransactionResult:
        """
        설명: runInTransaction에서 전달된 operation 콜백 실행
        반환값: operation 호출 결과
        갱신일: 2026-03-06
        """
        return await operation()

    return await runOperation()


async def sleepBackoff(attempt: int) -> None:
    """설명: 재시도 간 백오프(최대 0.5초) 수행 처리 규칙: attempt 비례 지연(min(0.05*attempt,0.5)) 적용. 갱신일: 2025-11-12"""
    await asyncio.sleep(min(0.05 * attempt, 0.5))


class Savepoint:
    """Use SQLAlchemy begin_nested(); validate and retain the caller's logical
    savepoint identifier without sending it as the database savepoint name.
    """

    def __init__(self, dbName: str, name: str):
        """
        설명: 대상 DB와 savepoint 이름을 검증해 보관
        부작용: self.dbName/self.name 속성이 초기화
        갱신일: 2026-02-27
        """
        self.dbName = dbName
        self.name = self.validateName(name)
        self._scope: AsyncTransaction | None = None

    @staticmethod
    def validateName(name: str) -> str:
        """설명: SAVEPOINT 이름을 SQL 식별자 규칙으로 검증 반환값: 정규화된 savepoint 이름 문자열. 갱신일: 2026-02-22"""
        if not isinstance(name, str):
            raise TransactionError("invalid savepoint name")
        normalizedName = name.strip()
        if not normalizedName:
            raise TransactionError("invalid savepoint name")
        if not re.match(r"^[a-zA-Z_][a-zA-Z0-9_]*$", normalizedName):
            raise TransactionError("invalid savepoint name")
        return normalizedName

    async def __aenter__(self) -> Savepoint:
        """Start a savepoint only inside a live transaction."""
        manager = dbManagers.get(self.dbName)
        if manager is None:
            raise TransactionError(f"database not found: {self.dbName}")
        connection = manager.activeConnection()
        if connection is None:
            raise TransactionError("savepoint requires an active transaction")
        self._scope = await connection.begin_nested()
        return self

    async def __aexit__(self, exc_type, exc, tb) -> bool:
        """Roll back and suppress ordinary inner errors, but never suppress cancellation."""
        assert self._scope is not None
        await self._scope.__aexit__(exc_type, exc, tb)
        return isinstance(exc, Exception)


def savepoint(dbName: str, name: str) -> Savepoint:
    """설명: 부분 롤백용 SAVEPOINT 컨텍스트 생성 반환값: Savepoint 컨텍스트 인스턴스. 갱신일: 2025-11-12"""
    return Savepoint(dbName, name)


def transactionDefault():
    """설명: 기본 DB에 대한 transaction() 데코레이터 숏컷 반환값: primary DB 이름이 바인딩된 transaction 데코레이터. 갱신일: 2025-11-12"""
    return transaction(DB.getPrimaryDbName())
