"""
파일명: backend/lib/Transaction.py
작성자: LSH
갱신일: 2026-12-25
설명: 서비스 함수가 트랜잭션을 여는 유일한 방법인 @transaction() 데코레이터
"""

import logging
import time
import uuid
from collections.abc import Awaitable, Callable, Coroutine
from functools import wraps
from typing import Any

from lib import Database as DB
from lib.Logger import logger
from lib.RequestContext import getRequestId
from lib.ServiceError import SERVICE_ERROR_SPECS, ServiceError


def transaction(*, isolation: str | None = None):
    """
    설명: 함수 본문 전체를 기본 DB 트랜잭션 하나로 실행하고 커밋이 끝난 뒤에만 결과를 반환
    처리 규칙: 기본 DB는 호출할 때 확정. 이미 트랜잭션 안이면 SAVEPOINT로 중첩
    실패 동작: 예외와 취소는 롤백 후 그대로 전파. 커밋이 실패해도 결과를 반환하거나 재시도하지 않는다
    갱신일: 2026-12-25
    """

    def decorator[**P, R](func: Callable[P, Awaitable[R]]) -> Callable[P, Coroutine[Any, Any, R]]:
        @wraps(func)
        async def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            txId = uuid.uuid4().hex[:12]
            started = time.perf_counter()
            startCount = DB.getSqlCount()

            def log(level: int, event: str) -> None:
                latencyMs = int((time.perf_counter() - started) * 1000)
                sqlCount = max(0, DB.getSqlCount() - startCount)
                logger.log(
                    level, f"{event} txId={txId} latency_ms={latencyMs} sql_count={sqlCount} requestId={getRequestId()}",
                )

            try:
                async with DB.requireManager().transaction(isolation=isolation):
                    result = await func(*args, **kwargs)
            except BaseException as error:
                # 4xx 업무 거절은 장애가 아니므로 오류 로그로 남기지 않는다.
                isRejection = isinstance(error, ServiceError) and SERVICE_ERROR_SPECS.get(error.code, 500) < 500
                log(logging.INFO if isRejection else logging.ERROR, f"tx.rollback error={type(error).__name__}")
                raise
            log(logging.INFO, "tx.commit")
            return result

        return wrapper

    return decorator
