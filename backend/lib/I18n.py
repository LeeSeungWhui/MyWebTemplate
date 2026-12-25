"""
파일명: backend/lib/I18n.py
작성자: LSH
갱신일: 2026-12-25
설명: 요청 언어 판별과 오류 코드별 한국어·영어 문구
"""

from typing import Any

# 오류 코드별 사용자 문구. 코드 목록과 HTTP 상태는 lib/ServiceError.py가 소유한다.
MESSAGES: dict[str, dict[str, str]] = {
    "en": {
        "AUTH_400_CURRENT_PASSWORD_INVALID": "current password is invalid",
        "AUTH_400_RESET_INVALID_OR_EXPIRED": "password reset link is invalid or expired",
        "AUTH_401_INVALID": "invalid credentials",
        "AUTH_401_REFRESH_INVALID": "invalid refresh token",
        "AUTH_401_SESSION_INVALID": "invalid or expired session",
        "AUTH_401_UNAUTHORIZED": "authentication required",
        "AUTH_403_FORBIDDEN": "forbidden",
        "AUTH_403_ORIGIN_DENIED": "request origin is not allowed",
        "AUTH_403_ORIGIN_REQUIRED": "request origin is required",
        "AUTH_404_USER_NOT_FOUND": "user not found",
        "AUTH_409_USER_EXISTS": "user already exists",
        "AUTH_422_INVALID_INPUT": "invalid input",
        "AUTH_429_RATE_LIMIT": "too many requests",
        "AUTH_503_RUNTIME_CONFIG": "invalid server configuration",
        "DASH_401_UNAUTHORIZED": "authentication required",
        "DASH_404_NOT_FOUND": "data not found",
        "DASH_422_INVALID_INPUT": "invalid input",
        "DASH_500_CREATE_FAILED": "failed to create data",
        "DB_503_NOT_READY": "database not ready",
        "HTTP_400": "bad request",
        "HTTP_404_NOT_FOUND": "resource not found",
        "HTTP_405_METHOD_NOT_ALLOWED": "method not allowed",
        "HTTP_413": "request body too large",
        "HTTP_415": "unsupported request format",
        "HTTP_500_INTERNAL": "server error",
        "IDEMPOTENCY_409_IN_PROGRESS": "the same request is in progress",
        "IDEMPOTENCY_409_PAYLOAD_MISMATCH": "idempotency key was used with a different request",
        "IDEMPOTENCY_422_INVALID_INPUT": "invalid idempotency key",
        "IDEMPOTENCY_503_RUNTIME_CONFIG": "invalid server configuration",
        "OBS_503_NOT_READY": "not ready",
        "VALID_422_REQUEST": "invalid request format",
    },
    "ko": {
        "AUTH_400_CURRENT_PASSWORD_INVALID": "현재 비밀번호가 올바르지 않습니다",
        "AUTH_400_RESET_INVALID_OR_EXPIRED": "비밀번호 재설정 링크가 올바르지 않거나 만료되었습니다",
        "AUTH_401_INVALID": "아이디 또는 비밀번호가 올바르지 않습니다",
        "AUTH_401_REFRESH_INVALID": "유효하지 않은 리프레시 토큰입니다",
        "AUTH_401_SESSION_INVALID": "인증 정보 또는 세션이 올바르지 않습니다",
        "AUTH_401_UNAUTHORIZED": "인증이 필요합니다",
        "AUTH_403_FORBIDDEN": "접근 권한이 없습니다",
        "AUTH_403_ORIGIN_DENIED": "허용되지 않은 요청 출처입니다",
        "AUTH_403_ORIGIN_REQUIRED": "요청 출처를 확인할 수 없습니다",
        "AUTH_404_USER_NOT_FOUND": "사용자를 찾을 수 없습니다",
        "AUTH_409_USER_EXISTS": "이미 가입된 사용자입니다",
        "AUTH_422_INVALID_INPUT": "잘못된 입력입니다",
        "AUTH_429_RATE_LIMIT": "요청이 너무 많습니다",
        "AUTH_503_RUNTIME_CONFIG": "서버 설정이 올바르지 않습니다",
        "DASH_401_UNAUTHORIZED": "인증이 필요합니다",
        "DASH_404_NOT_FOUND": "데이터를 찾을 수 없습니다",
        "DASH_422_INVALID_INPUT": "잘못된 입력입니다",
        "DASH_500_CREATE_FAILED": "데이터 생성에 실패했습니다",
        "DB_503_NOT_READY": "데이터베이스가 준비되지 않았습니다",
        "HTTP_400": "요청이 올바르지 않습니다",
        "HTTP_404_NOT_FOUND": "요청한 리소스를 찾을 수 없습니다",
        "HTTP_405_METHOD_NOT_ALLOWED": "허용되지 않은 요청 방식입니다",
        "HTTP_413": "요청 본문이 너무 큽니다",
        "HTTP_415": "지원하지 않는 요청 형식입니다",
        "HTTP_500_INTERNAL": "서버 오류가 발생했습니다",
        "IDEMPOTENCY_409_IN_PROGRESS": "동일한 요청이 처리 중입니다",
        "IDEMPOTENCY_409_PAYLOAD_MISMATCH": "멱등성 키에 대한 요청 내용이 일치하지 않습니다",
        "IDEMPOTENCY_422_INVALID_INPUT": "멱등성 키가 올바르지 않습니다",
        "IDEMPOTENCY_503_RUNTIME_CONFIG": "서버 설정이 올바르지 않습니다",
        "OBS_503_NOT_READY": "준비되지 않았습니다",
        "VALID_422_REQUEST": "요청 형식이 올바르지 않습니다",
    },
}


def detectLocale(request: Any) -> str:
    """
    설명: Accept-Language 헤더에서 ko/en 로케일 판별
    처리 규칙: 헤더 파싱 실패 또는 비지원 언어면 기본값으로 ko를 사용
    반환값: "ko" 또는 "en" 중 하나를 반환
    갱신일: 2026-12-13
    """
    try:
        header = str(request.headers.get("Accept-Language") or "")
    except (AttributeError, TypeError):
        return "ko"

    excluded: set[str] = set()

    candidates: list[tuple[float, int, str]] = []
    for order, rawRange in enumerate(header.split(",")):
        parts = [part.strip() for part in rawRange.split(";")]
        languageRange = parts[0].lower()
        languageParts = languageRange.split("-")
        if any(
            not part or len(part) > 8 or not part.isascii() or not part.isalnum()
            for part in languageParts
        ):
            continue
        primaryLanguage = languageParts[0]
        if primaryLanguage not in {"en", "ko"}:
            continue

        quality = 1.0
        validQuality = True
        if len(parts) > 2:
            validQuality = False
        elif len(parts) == 2:
            name, separator, value = parts[1].partition("=")
            if name.strip().lower() != "q" or not separator:
                validQuality = False
            else:
                qualityText = value.strip()
                qualityFraction = qualityText[2:]
                validZeroQuality = qualityText == "0" or (
                    qualityText.startswith("0.")
                    and len(qualityFraction) <= 3
                    and (
                        not qualityFraction
                        or qualityFraction.isascii() and qualityFraction.isdigit()
                    )
                )
                validOneQuality = qualityText == "1" or (
                    qualityText.startswith("1.")
                    and len(qualityFraction) <= 3
                    and (not qualityFraction or set(qualityFraction) == {"0"})
                )
                if not validZeroQuality and not validOneQuality:
                    validQuality = False
                else:
                    quality = float(qualityText)

        if validQuality and quality > 0.0:
            candidates.append((quality, order, primaryLanguage))

        elif validQuality:
            excluded.add(primaryLanguage)

    if not candidates:
        return "en" if "ko" in excluded and "en" not in excluded else "ko"
    candidates.sort(key=lambda candidate: (-candidate[0], candidate[1]))
    return candidates[0][2]


def translate(code: str, locale: str) -> str:
    """설명: 등록된 오류 코드의 언어별 문구 조회. 갱신일: 2026-12-25"""
    return MESSAGES[locale][code]
