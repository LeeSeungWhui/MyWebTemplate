"""
파일명: backend/lib/RequestContext.py
작성자: LSH
갱신일: 2026-12-25
설명: 요청 ID를 담는 요청 단위 ContextVar
"""

import contextvars

requestIdVar: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "request_id", default=None
)


def setRequestId(requestId: str) -> contextvars.Token:
    """설명: 현재 컨텍스트에 요청 ID를 저장. 반환한 토큰은 resetRequestId에 넘긴다. 갱신일: 2026-12-25"""
    return requestIdVar.set(requestId)


def getRequestId() -> str | None:
    """설명: 현재 컨텍스트의 요청 ID. 요청 밖에서는 None. 갱신일: 2026-12-25"""
    return requestIdVar.get()


def resetRequestId(token: contextvars.Token) -> None:
    """설명: 요청 ID를 저장하기 전 값으로 되돌림. 다른 컨텍스트의 토큰이면 None으로 비운다. 갱신일: 2026-12-25"""
    try:
        requestIdVar.reset(token)
    except (RuntimeError, ValueError, TypeError):
        requestIdVar.set(None)
