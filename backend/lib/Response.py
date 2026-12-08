"""
파일명: backend/lib/Response.py
작성자: LSH
갱신일: 2026-01-18
설명: 공통 응답 스키마/헬퍼. { status, message, result, count. , code. , requestId }
"""

from typing import Any, Dict

from pydantic import BaseModel

from .RequestContext import getRequestId


def successResponse(result: Any = None, message: str = "success", *, count: int | None = None) -> Dict[str, Any]:
    """Build the public success envelope, with explicit pagination count."""
    if isinstance(result, list):
        raise TypeError("Use a named result field for lists")
    response = {
        "status": True,
        "message": message,
        "result": result.model_dump() if isinstance(result, BaseModel) else result,
    }
    requestId = getRequestId()
    if requestId is not None:
        response["requestId"] = requestId
    if count is not None:
        response["count"] = count
    return response


def errorResponse(message: str = "error", result: Any = None, *, code: str) -> Dict[str, Any]:
    """
    설명: 표준 에러 응답 본문 생성. 비어 있지 않은 오류 코드가 필수
    처리 규칙: status=false 고정이며 현재 requestId를 함께 포함
    반환값: API 에러 응답 규격(dict) 객체를 반환
    갱신일: 2026-07-11
    """
    if not isinstance(code, str):
        raise TypeError("code must be a string")
    if not code.strip():
        raise ValueError("code must not be blank")

    response: dict[str, Any] = {"status": False, "message": message, "code": code}
    if result is not None:
        response["result"] = result.model_dump(exclude_unset=True) if isinstance(result, BaseModel) else result
    requestId = getRequestId()
    if requestId is not None:
        response["requestId"] = requestId
    return response
