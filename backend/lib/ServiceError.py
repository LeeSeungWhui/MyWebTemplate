"""
파일명: backend/lib/ServiceError.py
작성자: LSH
갱신일: 2026-02-27
설명: 서비스 계층의 코드 기반 예외를 표현하는 공통 타입
"""

from dataclasses import dataclass
from typing import Any

from fastapi.responses import JSONResponse

from .Response import errorResponse, isSafeErrorMessage


@dataclass(frozen=True)
class ServiceErrorSpec:
    statusCode: int
    responseCode: str
    defaultMessage: str


SERVICE_ERROR_SPECS: dict[str, ServiceErrorSpec] = {
    "DB_NOT_READY": ServiceErrorSpec(
        statusCode=503,
        responseCode="DB_503_NOT_READY",
        defaultMessage="데이터베이스가 준비되지 않았습니다",
    ),
    "AUTH_422_INVALID_INPUT": ServiceErrorSpec(
        statusCode=422,
        responseCode="AUTH_422_INVALID_INPUT",
        defaultMessage="잘못된 입력입니다",
    ),
    "AUTH_403_FORBIDDEN": ServiceErrorSpec(
        statusCode=403,
        responseCode="AUTH_403_FORBIDDEN",
        defaultMessage="접근 권한이 없습니다",
    ),
    "AUTH_404_USER_NOT_FOUND": ServiceErrorSpec(
        statusCode=404,
        responseCode="AUTH_404_USER_NOT_FOUND",
        defaultMessage="사용자를 찾을 수 없습니다",
    ),
    "AUTH_409_USER_EXISTS": ServiceErrorSpec(
        statusCode=409,
        responseCode="AUTH_409_USER_EXISTS",
        defaultMessage="이미 가입된 사용자입니다",
    ),
    "AUTH_503_DB_NOT_READY": ServiceErrorSpec(
        statusCode=503,
        responseCode="AUTH_503_DB_NOT_READY",
        defaultMessage="데이터베이스가 준비되지 않았습니다",
    ),
    "AUTH_503_RUNTIME_CONFIG": ServiceErrorSpec(
        statusCode=503,
        responseCode="AUTH_503_RUNTIME_CONFIG",
        defaultMessage="서버 설정이 올바르지 않습니다",
    ),
    "IDEMPOTENCY_503_RUNTIME_CONFIG": ServiceErrorSpec(
        statusCode=503,
        responseCode="IDEMPOTENCY_503_RUNTIME_CONFIG",
        defaultMessage="서버 설정이 올바르지 않습니다",
    ),
    "IDEMPOTENCY_422_INVALID_INPUT": ServiceErrorSpec(
        statusCode=422,
        responseCode="IDEMPOTENCY_422_INVALID_INPUT",
        defaultMessage="멱등성 키가 올바르지 않습니다",
    ),
    "IDEMPOTENCY_409_IN_PROGRESS": ServiceErrorSpec(
        statusCode=409,
        responseCode="IDEMPOTENCY_409_IN_PROGRESS",
        defaultMessage="동일한 요청이 처리 중입니다",
    ),
    "IDEMPOTENCY_409_PAYLOAD_MISMATCH": ServiceErrorSpec(
        statusCode=409,
        responseCode="IDEMPOTENCY_409_PAYLOAD_MISMATCH",
        defaultMessage="멱등성 키에 대한 요청 내용이 일치하지 않습니다",
    ),
    "DASH_422_INVALID_INPUT": ServiceErrorSpec(
        statusCode=422,
        responseCode="DASH_422_INVALID_INPUT",
        defaultMessage="잘못된 입력입니다",
    ),
    "DASH_401_UNAUTHORIZED": ServiceErrorSpec(
        statusCode=401,
        responseCode="DASH_401_UNAUTHORIZED",
        defaultMessage="인증이 필요합니다",
    ),
    "DASH_404_NOT_FOUND": ServiceErrorSpec(
        statusCode=404,
        responseCode="DASH_404_NOT_FOUND",
        defaultMessage="데이터를 찾을 수 없습니다",
    ),
    "DASH_500_CREATE_FAILED": ServiceErrorSpec(
        statusCode=500,
        responseCode="DASH_500_CREATE_FAILED",
        defaultMessage="데이터 생성에 실패했습니다",
    ),
    "SAMPLE_422_INVALID_INPUT": ServiceErrorSpec(
        statusCode=422,
        responseCode="SAMPLE_422_INVALID_INPUT",
        defaultMessage="잘못된 입력입니다",
    ),
    "SAMPLE_404_NOT_FOUND": ServiceErrorSpec(
        statusCode=404,
        responseCode="SAMPLE_404_NOT_FOUND",
        defaultMessage="데이터를 찾을 수 없습니다",
    ),
    "SAMPLE_409_ALREADY_EXISTS": ServiceErrorSpec(
        statusCode=409,
        responseCode="SAMPLE_409_ALREADY_EXISTS",
        defaultMessage="이미 존재하는 데이터입니다",
    ),
    "SAMPLE_500_CREATE_FAILED": ServiceErrorSpec(
        statusCode=500,
        responseCode="SAMPLE_500_CREATE_FAILED",
        defaultMessage="데이터 생성에 실패했습니다",
    ),
    "OBS_503_NOT_READY": ServiceErrorSpec(
        statusCode=503,
        responseCode="OBS_503_NOT_READY",
        defaultMessage="준비되지 않았습니다",
    ),
}


class ServiceError(Exception):
    """
    설명: 서비스 계층에서 API 에러 코드를 명시적으로 전달
    갱신일: 2026-02-27
    """

    def __init__(self, code: str):
        """
        설명: 서비스 에러 코드를 정규화해 예외 메시지로 설정
        처리 규칙: code 입력은 문자열로 강제 변환 후 trim 처리
        부작용: self.code 보관 및 부모 Exception 메시지 초기화
        갱신일: 2026-02-28
        """
        self.code = str(code or "").strip()
        super().__init__(self.code)


def resolveServiceErrorCode(error: Exception | str | None) -> str | None:
    """Accept explicitly supplied service codes, never third-party exception metadata."""
    if isinstance(error, ServiceError):
        return error.code or None
    if isinstance(error, str):
        return error.strip() or None
    return None


def resolveServiceErrorSpec(error: Exception | str | None) -> ServiceErrorSpec | None:
    """Look up only registered public service error codes."""
    return SERVICE_ERROR_SPECS.get(resolveServiceErrorCode(error) or "")


def buildMappedErrorResponse(
    error: Exception | str | None,
    *,
    messageByCode: dict[str, str] | None = None,
    result: Any = None,
    includeNoStore: bool = False,
    headers: dict[str, str] | None = None,
) -> JSONResponse | None:
    """
    설명: 서비스 에러 코드 매핑 스펙을 사용해 표준 JSONResponse 생성
    처리 규칙: 등록되지 않은 코드면 None을 반환하고, 등록된 코드만 status/code/message를 고정 적용
    반환값: 매핑된 JSONResponse 또는 None
    갱신일: 2026-03-02
    """
    errorCode = resolveServiceErrorCode(error)
    if not errorCode:
        return None
    spec = SERVICE_ERROR_SPECS.get(errorCode)
    if spec is None:
        return None
    override = messageByCode.get(errorCode) if messageByCode else None
    message = override if override is not None and isSafeErrorMessage(override) else spec.defaultMessage
    response = JSONResponse(
        status_code=spec.statusCode,
        content=errorResponse(
            message=message,
            result=result,
            code=spec.responseCode,
        ),
    )
    if includeNoStore:
        response.headers["Cache-Control"] = "no-store"
    if headers:
        for key, value in headers.items():
            response.headers[key] = value
    if spec.statusCode == 401 and "WWW-Authenticate" not in response.headers:
        response.headers["WWW-Authenticate"] = "Bearer"
    return response
