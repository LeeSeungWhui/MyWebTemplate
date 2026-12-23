"""
파일명: backend/lib/Response.py
작성자: LSH
갱신일: 2026-12-22
설명: 공통 응답 스키마/헬퍼. { status, message, result, count. , code. , requestId }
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
COOKIE_HEADERS = {**NO_STORE_HEADERS, "Set-Cookie": {"schema": {"type": "string"}}}
SAFE_ERROR_CODE_PATTERN = re.compile(r"[A-Z][A-Z0-9_]{2,63}")
UNSAFE_ERROR_MESSAGE_PATTERN = re.compile(r"[\x00-\x1f\x7f-\x9f\ud800-\udfff<>]|traceback|exception", re.IGNORECASE)


def isSafeErrorCode(code: object) -> bool:
    """Accept only curated upper-snake error codes."""
    return isinstance(code, str) and SAFE_ERROR_CODE_PATTERN.fullmatch(code) is not None


def isSafeErrorMessage(message: object) -> bool:
    """Accept bounded user-facing text without control characters, markup or internals."""
    if not isinstance(message, str):
        return False
    value = message.strip(MESSAGE_WHITESPACE)
    return (
        bool(value)
        and len(value) <= MAX_ERROR_MESSAGE_LENGTH
        and UNSAFE_ERROR_MESSAGE_PATTERN.search(value) is None
    )


def successResponse(result: Any = None, message: str = "success", *, count: int | None = None) -> Dict[str, Any]:
    """Build the public success envelope, with explicit pagination count."""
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
    if count is not None:
        response["count"] = count
    return response


def errorResponse(message: str = DEFAULT_ERROR_MESSAGE, result: Any = None, *, code: str) -> Dict[str, Any]:
    """
    설명: 표준 에러 응답 본문 생성. 안전한 오류 코드와 사용자용 메시지가 필수
    처리 규칙: status=false 고정이며 현재 requestId를 함께 포함
    반환값: API 에러 응답 규격(dict) 객체를 반환
    갱신일: 2026-12-12
    """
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
    """Describe alternate HTTP responses without FastAPI's raw validation schema."""
    responses: dict[int | str, dict[str, Any]] = {}
    for status in statuses:
        headers = dict(NO_STORE_HEADERS)
        if status == 401:
            headers["WWW-Authenticate"] = {"schema": {"type": "string", "example": "Bearer"}}
        if status == 429:
            headers["Retry-After"] = {"schema": {"type": "integer"}}
        responses[status] = {"description": HTTPStatus(status).phrase, "headers": headers}
    return responses


def apiResponses(*errors: int, status: int = 200, cookies: bool = False) -> dict[int | str, dict[str, Any]]:
    """Document the status and headers of the JSON success response and its errors."""
    return {
        status: {"headers": COOKIE_HEADERS if cookies else NO_STORE_HEADERS},
        **apiErrorResponses(*errors),
    }
