"""
파일명: backend/lib/Response.py
작성자: LSH
갱신일: 2026-12-25
설명: 공통 응답 봉투 { status, message, result, code?, requestId? }와 OpenAPI 응답 정의
"""

import re
from http import HTTPStatus
from typing import Any, Dict

from .RequestContext import getRequestId

DEFAULT_ERROR_MESSAGE = "요청을 처리할 수 없습니다"
MAX_ERROR_MESSAGE_LENGTH = 200
# BFF의 String.trim()과 동일한 유니코드 공백 집합으로 정규화한다.
MESSAGE_WHITESPACE = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
NO_STORE_HEADERS = {"Cache-Control": {"schema": {"type": "string", "example": "no-store"}}}
SAFE_ERROR_CODE_PATTERN = re.compile(r"[A-Z][A-Z0-9_]{2,63}")
UNSAFE_ERROR_MESSAGE_PATTERN = re.compile(r"[\x00-\x1f\x7f-\x9f\ud800-\udfff<>]|traceback|exception", re.IGNORECASE)


def isSafeErrorCode(code: object) -> bool:
    """설명: 공개 오류 코드 형식인지 확인. 영문 대문자로 시작하는 대문자·숫자·밑줄만 허용. 갱신일: 2026-12-25"""
    return isinstance(code, str) and SAFE_ERROR_CODE_PATTERN.fullmatch(code) is not None


def isSafeErrorMessage(message: object) -> bool:
    """설명: 사용자에게 보여도 되는 문구인지 확인. 제어 문자, 마크업, 내부 예외 표현이 있으면 False. 갱신일: 2026-12-25"""
    if not isinstance(message, str):
        return False
    value = message.strip(MESSAGE_WHITESPACE)
    return (
        bool(value)
        and len(value) <= MAX_ERROR_MESSAGE_LENGTH
        and UNSAFE_ERROR_MESSAGE_PATTERN.search(value) is None
    )


def successResponse(result: Any = None, message: str = "success") -> Dict[str, Any]:
    """설명: 공개 성공 봉투를 구성. 목록은 이름 있는 필드에 담아야 하며 list를 그대로 넘기면 TypeError. 갱신일: 2026-12-25"""
    if isinstance(result, list):
        raise TypeError("Use a named result field for lists")
    response = {
        "status": True,
        "message": message,
        "result": result,
    }
    requestId = getRequestId()
    if requestId is not None:
        response["requestId"] = requestId
    return response


def errorResponse(message: str = DEFAULT_ERROR_MESSAGE, result: Any = None, *, code: str) -> Dict[str, Any]:
    """설명: 공개 오류 봉투를 구성. 현재 요청 ID를 함께 담고, 안전하지 않은 코드와 문구는 ValueError. 갱신일: 2026-12-25"""
    if not isinstance(code, str):
        raise TypeError("code must be a string")
    if not code.strip():
        raise ValueError("code must not be blank")
    if not isSafeErrorCode(code):
        raise ValueError("code must be a curated public error code")
    if not isinstance(message, str):
        raise TypeError("message must be a string")
    message = message.strip(MESSAGE_WHITESPACE)
    if not message:
        raise ValueError("message must not be blank")
    if not isSafeErrorMessage(message):
        raise ValueError("message must be user-safe")

    response: dict[str, Any] = {"status": False, "message": message, "code": code}
    if result is not None:
        response["result"] = result
    requestId = getRequestId()
    if requestId is not None:
        response["requestId"] = requestId
    return response


def apiErrorResponses(*statuses: int) -> dict[int | str, dict[str, Any]]:
    """설명: OpenAPI에 표시할 오류 응답의 상태와 헤더. FastAPI 기본 검증 스키마는 넣지 않는다. 갱신일: 2026-12-25"""
    responses: dict[int | str, dict[str, Any]] = {}
    for status in statuses:
        headers = dict(NO_STORE_HEADERS)
        if status == 401:
            headers["WWW-Authenticate"] = {"schema": {"type": "string", "example": "Bearer"}}
        if status == 429:
            headers["Retry-After"] = {"schema": {"type": "integer"}}
        responses[status] = {"description": HTTPStatus(status).phrase, "headers": headers}
    return responses


def apiResponses(*errors: int, status: int = 200) -> dict[int | str, dict[str, Any]]:
    """설명: OpenAPI에 표시할 JSON 성공 응답과 오류 응답의 상태·헤더. 갱신일: 2026-12-25"""
    return {
        status: {"headers": NO_STORE_HEADERS},
        **apiErrorResponses(*errors),
    }
