"""
파일명: backend/lib/ServiceError.py
작성자: LSH
갱신일: 2026-12-25
설명: 오류 코드와 HTTP 상태의 유일한 목록, 표준 오류 응답 빌더
"""

import json
from collections.abc import Mapping
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

from .I18n import detectLocale, translate
from .Logger import logger
from .RequestContext import getRequestId
from .Response import errorResponse

INTERNAL_ERROR_CODE = "HTTP_500_INTERNAL"

# 키가 그대로 응답 code이고 값이 HTTP 상태다. 문구는 lib/I18n.py가 같은 키로 소유한다.
SERVICE_ERROR_SPECS: dict[str, int] = {
    "AUTH_400_CURRENT_PASSWORD_INVALID": 400,
    "AUTH_400_RESET_INVALID_OR_EXPIRED": 400,
    "AUTH_401_INVALID": 401,
    "AUTH_401_REFRESH_INVALID": 401,
    "AUTH_401_SESSION_INVALID": 401,
    "AUTH_401_UNAUTHORIZED": 401,
    "AUTH_403_FORBIDDEN": 403,
    "AUTH_403_ORIGIN_DENIED": 403,
    "AUTH_403_ORIGIN_REQUIRED": 403,
    "AUTH_404_USER_NOT_FOUND": 404,
    "AUTH_409_USER_EXISTS": 409,
    "AUTH_422_INVALID_INPUT": 422,
    "AUTH_429_RATE_LIMIT": 429,
    "AUTH_503_RUNTIME_CONFIG": 503,
    "DASH_401_UNAUTHORIZED": 401,
    "DASH_404_NOT_FOUND": 404,
    "DASH_422_INVALID_INPUT": 422,
    "DASH_500_CREATE_FAILED": 500,
    "DB_503_NOT_READY": 503,
    "HTTP_400": 400,
    "HTTP_404_NOT_FOUND": 404,
    "HTTP_405_METHOD_NOT_ALLOWED": 405,
    "HTTP_413": 413,
    "HTTP_415": 415,
    INTERNAL_ERROR_CODE: 500,
    "IDEMPOTENCY_409_IN_PROGRESS": 409,
    "IDEMPOTENCY_409_PAYLOAD_MISMATCH": 409,
    "IDEMPOTENCY_422_INVALID_INPUT": 422,
    "IDEMPOTENCY_503_RUNTIME_CONFIG": 503,
    "OBS_503_NOT_READY": 503,
    "VALID_422_REQUEST": 422,
}
HTTP_ERROR_CODES = {status: code for code, status in SERVICE_ERROR_SPECS.items() if code.startswith("HTTP_")}


class ServiceError(Exception):
    """설명: 등록된 오류 코드 하나를 HTTP 경계까지 전달. 갱신일: 2026-12-25"""

    def __init__(self, code: str, *, headers: Mapping[str, str] | None = None, result: Any = None):
        super().__init__(code)
        self.code = code
        self.headers = headers
        self.result = result


def httpErrorCode(statusCode: int) -> str:
    """설명: 프레임워크가 던진 HTTP 상태의 공개 코드. 등록하지 않은 상태는 내부 오류로 처리. 갱신일: 2026-12-25"""
    return HTTP_ERROR_CODES.get(statusCode, INTERNAL_ERROR_CODE)


def buildServiceErrorResponse(request: Request, error: ServiceError) -> JSONResponse:
    """
    설명: 서비스 오류를 요청 언어의 표준 오류 봉투로 변환하는 유일한 경로
    처리 규칙: 등록하지 않은 코드는 로그만 남기고 코드·결과·헤더를 버린 HTTP_500_INTERNAL로 응답
    반환값: no-store가 적용된 JSONResponse. 401은 Bearer challenge 포함
    갱신일: 2026-12-25
    """
    if error.code not in SERVICE_ERROR_SPECS:
        logger.error(json.dumps({
            "msg": "unmapped_service_error",
            "code": error.code,
            "requestId": getRequestId(),
            "path": request.url.path,
        }, ensure_ascii=False))
        error = ServiceError(INTERNAL_ERROR_CODE)
    statusCode = SERVICE_ERROR_SPECS[error.code]
    headers = {**(error.headers or {}), "Cache-Control": "no-store"}
    if statusCode == 401:
        headers["WWW-Authenticate"] = "Bearer"
    message = translate(error.code, detectLocale(request))
    return JSONResponse(
        status_code=statusCode,
        content=errorResponse(message, error.result, code=error.code),
        headers=headers,
    )
