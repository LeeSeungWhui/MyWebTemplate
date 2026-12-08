"""
파일명: backend/router/AuthRouter.py
작성자: LSH
갱신일: 2026-04-08
설명: 공개 인증 API. App JSON 토큰, 계정 관리 및 폐쇄된 Web 엔드포인트
"""

import re
from functools import lru_cache
from urllib.parse import urlparse

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request
from fastapi.responses import JSONResponse, Response
from pydantic.json_schema import SkipJsonSchema

from dto.Auth import (
    AuthAppLoginRequest,
    AuthAppLogoutRequest,
    AuthAppRefreshRequest,
    AuthAppTokenResponse,
    AuthMeResponse,
    AuthPayload,
    AuthSignupRequest,
    AuthSignupResponse,
    PasswordChangeRequest,
    PasswordChangeResponse,
    PasswordResetCompleteRequest,
    PasswordResetCompleteResponse,
    PasswordResetRequest,
    PasswordResetRequestResponse,
)
from dto.Common import JsonPayload, apiErrorResponses, apiResponses

from lib.Auth import AuthConfig, getCurrentUser
from lib.Config import getConfig
from lib.I18n import detectLocale, translate as i18nTranslate
from lib.JsonPayloadRoute import JsonPayloadRoute, rejectNullJsonPayload
from lib.RateLimit import checkRateLimit, finalizeRateLimitReservation, reserveRateLimit
from lib.RequestTrust import isTrustedProxyRequest
from lib.Response import errorResponse, successResponse
from lib.ServiceError import buildMappedErrorResponse
from service import AuthService

class AuthPayloadRoute(JsonPayloadRoute):
    """Keep the legacy Origin precedence and do not expose validation details."""

    def invalidBody(self, request: Request, payloadModel: type[JsonPayload]) -> JSONResponse:
        assert issubclass(payloadModel, AuthPayload)
        loc = detectLocale(request)
        if payloadModel.originRequired is not None:
            error = ensureWebRequestOrigin(request, loc, required=payloadModel.originRequired)
            if error is not None:
                return error
        return invalidInputResponse(loc, includeAuthHeader=payloadModel.authenticateHeader)


router = APIRouter(prefix="/api/v1/auth", tags=["auth"], route_class=AuthPayloadRoute)
passwordResetRouter = APIRouter(prefix="/passwordReset", tags=["auth"], route_class=AuthPayloadRoute)
passwordResetHyphenRouter = APIRouter(prefix="/password-reset", tags=["auth"], route_class=AuthPayloadRoute)
appRouter = APIRouter(prefix="/app", tags=["auth"], route_class=AuthPayloadRoute)

WEB_ORIGIN_PARAMETERS = {"parameters": [
    {"name": "Origin", "in": "header", "schema": {"type": "string"}},
    {"name": "Referer", "in": "header", "schema": {"type": "string"}},
]}
RESET_REQUEST_RESPONSES = apiResponses(400, 403, 422, 429, 500, 503)
RESET_COMPLETE_RESPONSES = apiResponses(400, 403, 422, 500, 503, cookies=True)


def normalizeOrigin(value: str | None) -> str | None:
    """
    설명: Origin/Referer 값을 scheme://host[:port] 형태로 정규화
    반환값: 유효하지 않은 입력은 None, 유효 입력은 정규화된 오리진 문자열
    갱신일: 2026-02-25
    """
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw:
        return None
    parsed = urlparse(raw)
    scheme = str(parsed.scheme or "").strip().lower()
    host = str(parsed.hostname or "").strip().lower()
    if not scheme or not host:
        return None
    try:
        port = parsed.port
    except ValueError:
        return None
    isDefaultPort = (scheme == "http" and port == 80) or (scheme == "https" and port == 443)
    if port and not isDefaultPort:
        return f"{scheme}://{host}:{port}"
    return f"{scheme}://{host}"


@lru_cache(maxsize=1)
def getCorsOriginRules() -> tuple[tuple[str, ...], str | None]:
    """
    설명: CORS allowlist/regex와 frontendHost를 합쳐 Origin 검증 룰셋을 구성하는 캐시 함수
    처리 규칙: 설정 오리진 문자열을 정규화하고 localhost/127.0.0.1 alias를 함께 확장
    반환값: (허용 오리진 튜플, 허용 정규식) 튜플
    갱신일: 2026-02-25
    """
    allowOrigins: list[str] = []
    allowOriginRegex: str | None = None

    def addOriginCandidate(candidate: str | None) -> None:
        """
        설명: 오리진 후보를 정규화해 allowlist에 추가 처리(localhost/127 alias 포함)
        부작용: allowOrigins 리스트에 정규화 결과와 localhost/127 alias를 누적
        갱신일: 2026-02-25
        """
        originValue = normalizeOrigin(candidate)
        if not originValue:
            return
        if originValue not in allowOrigins:
            allowOrigins.append(originValue)

        parsed = urlparse(originValue)
        scheme = str(parsed.scheme or "").strip().lower()
        host = str(parsed.hostname or "").strip().lower()
        if not scheme or not host:
            return
        try:
            port = parsed.port
        except ValueError:
            return
        if port:
            portPart = f":{port}"
        else:
            portPart = ""
        if host == "localhost":
            alias = normalizeOrigin(f"{scheme}://127.0.0.1{portPart}")
            if alias and alias not in allowOrigins:
                allowOrigins.append(alias)
        elif host == "127.0.0.1":
            alias = normalizeOrigin(f"{scheme}://localhost{portPart}")
            if alias and alias not in allowOrigins:
                allowOrigins.append(alias)

    config = getConfig()
    cors = config["CORS"] if "CORS" in config else {}
    serverConfig = config["SERVER"] if "SERVER" in config else {}
    originsRaw = cors.get("allow_origins", "")
    allowOriginRegex = cors.get("allow_origin_regex", "").strip() or None
    for candidate in originsRaw.split(","):
        addOriginCandidate(candidate.strip())
    for candidate in serverConfig.get("frontendHost", "").split(","):
        addOriginCandidate(candidate.strip())
    return tuple(allowOrigins), allowOriginRegex


def isAllowedWebOrigin(origin: str) -> bool:
    """
    설명: 요청 Origin이 CORS allowlist/regex 정책을 만족하는지 확인
    반환값: allowlist 또는 regex 매칭 시 True, 그 외는 False
    갱신일: 2026-02-25
    """
    allowOrigins, allowOriginRegex = getCorsOriginRules()
    if origin in allowOrigins:
        return True
    if not allowOriginRegex:
        return False
    try:
        return re.fullmatch(allowOriginRegex, origin) is not None
    except re.error:
        return False


def ensureWebRequestOrigin(
    request: Request,
    loc: str,
    *,
    required: bool,
) -> JSONResponse | None:
    """
    설명: Web 경로의 supplied Origin/Referer를 Origin 우선순위와 allowlist로 검증
    처리 규칙: 헤더가 모두 없으면 required 여부에 따라 허용/거부하고, supplied malformed 값은 거부
    갱신일: 2026-07-11
    """
    rawOrigin = request.headers.get("origin")
    rawReferer = request.headers.get("referer")
    if rawOrigin is not None:
        requestOrigin = normalizeOrigin(rawOrigin)
    elif rawReferer is not None:
        requestOrigin = normalizeOrigin(rawReferer)
    else:
        requestOrigin = None

    if rawOrigin is None and rawReferer is None:
        if not required:
            return None
        response = JSONResponse(
            status_code=403,
            content=errorResponse(
                message=i18nTranslate("error.csrf_required", "CSRF required", loc),
                code="AUTH_403_ORIGIN_REQUIRED",
            ),
        )
        response.headers["Cache-Control"] = "no-store"
        return response
    if requestOrigin and isAllowedWebOrigin(requestOrigin):
        return None
    response = JSONResponse(
        status_code=403,
        content=errorResponse(
            message=i18nTranslate("error.csrf_required", "CSRF required", loc),
            code="AUTH_403_ORIGIN_DENIED",
        ),
    )
    response.headers["Cache-Control"] = "no-store"
    return response


def isSecureRequest(request: Request) -> bool:
    """
    설명: 프록시 환경을 포함해 HTTPS 요청 여부 판정
    처리 규칙: URL scheme, opt-in 및 trusted peer 검증을 통과한 프록시 헤더, 운영 ENV 값을 순서대로 확인
    갱신일: 2026-07-11
    """
    runtime = str(getattr(AuthConfig, "runtime", "") or "").strip().upper()
    if runtime in {"PROD", "PRODUCTION"}:
        return True

    scheme = str(getattr(request.url, "scheme", "") or "").strip().lower()
    if scheme == "https":
        return True

    trustedProxy = isTrustedProxyRequest(request)
    if trustedProxy:
        forwardedProto = request.headers.get("X-Forwarded-Proto", "")
        forwardedFirst = str(forwardedProto).split(",")[0].strip().lower()
        if forwardedFirst == "https":
            return True
        if str(request.headers.get("X-Forwarded-Ssl", "")).strip().lower() == "on":
            return True
        if str(request.headers.get("Front-End-Https", "")).strip().lower() == "on":
            return True
    return False


def clearAuthCookies(response: JSONResponse | Response, request: Request) -> None:
    """
    설명: 인증 쿠키(access/refresh)를 현재 보안 옵션으로 제거
    부작용: response.delete_cookie를 통해 access/refresh 쿠키를 모두 만료시킨
    갱신일: 2026-02-24
    """
    secure = isSecureRequest(request)
    response.delete_cookie(AuthConfig.accessCookieName, path="/", httponly=True, samesite="lax", secure=secure)
    response.delete_cookie(AuthConfig.refreshCookieName, path="/", httponly=True, samesite="lax", secure=secure)


def invalidInputResponse(loc: str, includeAuthHeader: bool = False) -> JSONResponse:
    """
    설명: 잘못된 JSON/입력 형식에 공통 적용하는 422 에러 응답 빌더
    반환값: includeAuthHeader 여부에 따라 WWW-Authenticate 포함 정책이 반영된 JSONResponse
    갱신일: 2026-02-23
    """
    if includeAuthHeader:
        return JSONResponse(
            status_code=422,
            content=errorResponse(
                message=i18nTranslate("error.invalid_input", "invalid input", loc),
                code="AUTH_422_INVALID_INPUT",
            ),
            headers={"WWW-Authenticate": "Bearer", "Cache-Control": "no-store"},
        )
    return JSONResponse(
        status_code=422,
        content=errorResponse(
            message=i18nTranslate("error.invalid_input", "invalid input", loc),
            code="AUTH_422_INVALID_INPUT",
        ),
        headers={"Cache-Control": "no-store"},
    )


def appTokenResult(tokenPayload: dict) -> dict:
    """
    설명: 앱(JSON token) 계약에서 사용하는 토큰 페어 응답 매퍼
    반환값: access/refresh 토큰과 만료 정보를 포함한 앱 전용 결과
    갱신일: 2026-02-25
    """
    return {
        "accessToken": tokenPayload["accessToken"],
        "refreshToken": tokenPayload["refreshToken"],
        "tokenType": tokenPayload["tokenType"],
        "expiresIn": tokenPayload["expiresIn"],
        "refreshExpiresIn": tokenPayload["refreshExpiresIn"],
    }


@router.post("/login", status_code=410, response_model=None, responses=apiErrorResponses(410),
             operation_id="login_api_v1_auth_login_post", deprecated=True)
@router.post("/refresh", status_code=410, response_model=None, responses=apiErrorResponses(410),
             operation_id="refresh_api_v1_auth_refresh_post", deprecated=True)
@router.post("/logout", status_code=410, response_model=None, responses=apiErrorResponses(410),
             operation_id="logout_api_v1_auth_logout_post", deprecated=True)
async def retiredWebCookieRoute() -> JSONResponse:
    """The public Web cookie endpoints are permanently retired."""
    return JSONResponse(
        status_code=410,
        content=errorResponse(message="Web cookie authentication retired", code="AUTH_410_WEB_COOKIE_RETIRED"),
        headers={"Cache-Control": "no-store"},
    )


@router.post("/signup", status_code=201, response_model=AuthSignupResponse, response_model_exclude_unset=True,
             responses=apiResponses(400, 403, 409, 422, 429, 500, 503, status=201),
             openapi_extra=WEB_ORIGIN_PARAMETERS)
async def signup(payload: AuthSignupRequest, request: Request, response: Response,
                 idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key")):
    """
    설명: 회원가입 입력 검증과 서비스 에러코드→HTTP 상태코드 매핑을 담당하 핸들러
    실패 동작: 서비스 오류 코드를 상태코드(422/409/503/500)와 메시지로 변환해 반환
    갱신일: 2026-02-22
    """
    loc = detectLocale(request)
    originError = ensureWebRequestOrigin(request, loc, required=False)
    if originError is not None:
        return originError
    canonicalEmail = AuthService.normalizeLoginUsername(payload.email)
    limited = await checkRateLimit(
        request,
        username=canonicalEmail,
        namespace="auth.signup",
    )
    if limited is not None:
        return limited
    result, errorCode = await AuthService.signup(payload.model_dump(), idempotencyKey=idempotencyKey)
    if errorCode:
        mappedResponse = buildMappedErrorResponse(
            errorCode,
            messageByCode={
                "AUTH_422_INVALID_INPUT": i18nTranslate("error.invalid_input", "invalid input", loc),
                "AUTH_409_USER_EXISTS": i18nTranslate("auth.user_exists", "user already exists", loc),
                "AUTH_503_DB_NOT_READY": i18nTranslate("error.db_not_ready", "database not ready", loc),
            },
            includeNoStore=True,
        )
        if mappedResponse is not None:
            return mappedResponse
        return JSONResponse(
            status_code=500,
            content=errorResponse(
                message=i18nTranslate("error.server_error", "server error", loc),
                code="AUTH_500_SIGNUP_FAILED",
            ),
            headers={"Cache-Control": "no-store"},
        )

    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/passwordResetRequest", response_model=PasswordResetRequestResponse, response_model_exclude_unset=True,
             responses=RESET_REQUEST_RESPONSES, openapi_extra=WEB_ORIGIN_PARAMETERS)
@passwordResetRouter.post("/request", response_model=PasswordResetRequestResponse, response_model_exclude_unset=True,
                          responses=RESET_REQUEST_RESPONSES, openapi_extra=WEB_ORIGIN_PARAMETERS)
@passwordResetHyphenRouter.post("/request", response_model=PasswordResetRequestResponse,
                                response_model_exclude_unset=True, responses=RESET_REQUEST_RESPONSES,
                                openapi_extra=WEB_ORIGIN_PARAMETERS)
async def requestPasswordReset(payload: PasswordResetRequest, request: Request, response: Response,
                               backgroundTasks: BackgroundTasks):
    """
    설명: 비밀번호 재설정 요청을 접수하고 계정 존재 여부를 숨긴 채 동일 성공 응답 반환
    실패 동작: 입력 형식 오류는 422, 그 외 예외는 500으로 표준 응답화
    갱신일: 2026-04-08
    """
    loc = detectLocale(request)
    originError = ensureWebRequestOrigin(request, loc, required=False)
    if originError is not None:
        return originError
    canonicalEmail = AuthService.normalizeLoginUsername(payload.email)
    limited = await checkRateLimit(
        request,
        username=canonicalEmail,
        namespace="auth.password_reset",
    )
    if limited is not None:
        return limited
    def scheduleProcessing(email: str) -> None:
        backgroundTasks.add_task(AuthService.processPasswordResetRequest, email)

    result, errorCode = await AuthService.requestPasswordReset(
        payload.model_dump(),
        processingScheduler=scheduleProcessing,
    )
    if errorCode == "AUTH_422_INVALID_INPUT":
        return invalidInputResponse(loc)
    if errorCode:
        return JSONResponse(
            status_code=500,
            content=errorResponse(
                message=i18nTranslate("error.server_error", "server error", loc),
                code="AUTH_500_PASSWORD_RESET_FAILED",
            ),
            headers={"Cache-Control": "no-store"},
        )
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/passwordResetComplete", response_model=PasswordResetCompleteResponse, response_model_exclude_unset=True,
             responses=RESET_COMPLETE_RESPONSES, openapi_extra=WEB_ORIGIN_PARAMETERS)
@passwordResetHyphenRouter.post("/complete", response_model=PasswordResetCompleteResponse,
                                response_model_exclude_unset=True, responses=RESET_COMPLETE_RESPONSES,
                                openapi_extra=WEB_ORIGIN_PARAMETERS)
async def completePasswordReset(payload: PasswordResetCompleteRequest, request: Request, response: Response):
    """
    설명: 만료 전 일회용 token을 소비해 새 비밀번호로 변경
    실패 동작: 잘못된 입력은 422, 없음/만료/사용/대체 token은 동일 400으로 응답
    """
    loc = detectLocale(request)
    originError = ensureWebRequestOrigin(request, loc, required=False)
    if originError is not None:
        return originError
    result, errorCode = await AuthService.completePasswordReset(payload.model_dump())
    if errorCode == "AUTH_422_INVALID_INPUT":
        return invalidInputResponse(loc)
    if errorCode == "AUTH_400_RESET_INVALID_OR_EXPIRED":
        return JSONResponse(
            status_code=400,
            content=errorResponse(
                message=i18nTranslate(
                    "auth.password_reset_invalid",
                    "password reset link is invalid or expired",
                    loc,
                ),
                code="AUTH_400_RESET_INVALID_OR_EXPIRED",
            ),
            headers={"Cache-Control": "no-store"},
        )
    if errorCode == "AUTH_503_DB_NOT_READY":
        return JSONResponse(
            status_code=503,
            content=errorResponse(
                message=i18nTranslate("error.db_not_ready", "database not ready", loc),
                code="AUTH_503_DB_NOT_READY",
            ),
            headers={"Cache-Control": "no-store"},
        )
    if errorCode:
        return JSONResponse(
            status_code=500,
            content=errorResponse(
                message=i18nTranslate("error.server_error", "server error", loc),
                code="AUTH_500_PASSWORD_RESET_FAILED",
            ),
            headers={"Cache-Control": "no-store"},
        )
    response.headers["Cache-Control"] = "no-store"
    clearAuthCookies(response, request)
    return successResponse(result=result)


@router.post("/password-change", response_model=PasswordChangeResponse, response_model_exclude_unset=True,
             responses=apiResponses(400, 401, 403, 422, 429, 500, 503, cookies=True),
             openapi_extra=WEB_ORIGIN_PARAMETERS)
async def changePassword(payload: PasswordChangeRequest, request: Request, response: Response,
                         user=Depends(getCurrentUser)):
    """
    설명: 인증 사용자의 현재 비밀번호를 검증해 새 비밀번호로 변경
    실패 동작: 인증/Origin/JSON/입력 오류는 안전한 4xx, DB 미준비는 503으로 표준 응답화
    """
    loc = detectLocale(request)
    originError = ensureWebRequestOrigin(request, loc, required=True)
    if originError is not None:
        return originError

    canonicalUsername = AuthService.normalizeLoginUsername(user.username)
    limited, reservationHandle = await reserveRateLimit(
        request,
        username=canonicalUsername,
        namespace="auth.password_change",
    )
    if limited is not None:
        return limited

    keepFailedAttempt = False
    try:
        result, errorCode = await AuthService.changePassword(user.username, payload.model_dump())
        keepFailedAttempt = errorCode == "AUTH_400_CURRENT_PASSWORD_INVALID"
    finally:
        await finalizeRateLimitReservation(reservationHandle, keep=keepFailedAttempt)
    if errorCode == "AUTH_422_INVALID_INPUT":
        return invalidInputResponse(loc)
    if errorCode == "AUTH_400_CURRENT_PASSWORD_INVALID":
        return JSONResponse(
            status_code=400,
            content=errorResponse(
                message=i18nTranslate(
                    "auth.current_password_invalid",
                    "current password is invalid",
                    loc,
                ),
                code="AUTH_400_CURRENT_PASSWORD_INVALID",
            ),
            headers={"Cache-Control": "no-store"},
        )
    if errorCode == "AUTH_503_DB_NOT_READY":
        return JSONResponse(
            status_code=503,
            content=errorResponse(
                message=i18nTranslate("error.db_not_ready", "database not ready", loc),
                code="AUTH_503_DB_NOT_READY",
            ),
            headers={"Cache-Control": "no-store"},
        )
    if errorCode:
        return JSONResponse(
            status_code=500,
            content=errorResponse(
                message=i18nTranslate("error.server_error", "server error", loc),
                code="AUTH_500_PASSWORD_CHANGE_FAILED",
            ),
            headers={"Cache-Control": "no-store"},
        )

    response.headers["Cache-Control"] = "no-store"
    clearAuthCookies(response, request)
    return successResponse(result=result)


@appRouter.post("/login", response_model=AuthAppTokenResponse, response_model_exclude_unset=True,
                responses=apiResponses(400, 401, 422, 429, 503))
async def appLogin(payload: AuthAppLoginRequest, request: Request, response: Response):
    """
    설명: 앱 로그인(JSON) 계약 전용 인증 핸들러(쿠키 미사용)
    실패 동작: 입력 오류/인증 실패/레이트리밋 시 422/401/429 응답을 반환
    반환값: successResponse(result=appTokenResult(tokenPayload)) 형태 JSONResponse
    갱신일: 2026-02-25
    """
    loc = detectLocale(request)
    canonicalUsername = AuthService.normalizeLoginUsername(payload.username)

    limited, reservation = await reserveRateLimit(request, canonicalUsername, namespace="auth.login")
    if limited is not None:
        return limited

    keep = False
    try:
        authResult = await AuthService.login(payload.model_dump(), payload.rememberMe)
        keep = authResult is None
    except Exception as exc:
        mappedResponse = buildMappedErrorResponse(
            exc,
            messageByCode={
                "AUTH_503_DB_NOT_READY": i18nTranslate("error.db_not_ready", "database not ready", loc),
            },
            includeNoStore=True,
        )
        if mappedResponse is not None:
            return mappedResponse
        raise
    finally:
        await finalizeRateLimitReservation(reservation, keep=keep)
    if not authResult:
        return JSONResponse(
            status_code=401,
            content=errorResponse(message=i18nTranslate("error.invalid_credentials", "invalid credentials", loc), code="AUTH_401_INVALID"),
            headers={"WWW-Authenticate": "Bearer", "Cache-Control": "no-store"},
        )

    tokenPayload = authResult["token"]
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=appTokenResult(tokenPayload))


@appRouter.post("/refresh", response_model=AuthAppTokenResponse, response_model_exclude_unset=True,
                responses=apiResponses(400, 401, 422, 503))
async def appRefresh(payload: AuthAppRefreshRequest, request: Request, response: Response):
    """
    설명: 앱 refresh_token(JSON body)으로 Access/Refresh 토큰 재발급
    실패 동작: refreshToken 누락/무효 또는 상태저장소 오류 시 401/503을 반환
    갱신일: 2026-02-25
    """
    loc = detectLocale(request)
    refreshToken = payload.refreshToken
    if refreshToken is None or not refreshToken.strip():
        return JSONResponse(
            status_code=401,
            content=errorResponse(
                message=i18nTranslate("auth.refresh_missing", "refresh token missing", loc),
                code="AUTH_401_INVALID",
            ),
            headers={"WWW-Authenticate": "Bearer", "Cache-Control": "no-store"},
        )
    try:
        tokenPayload = await AuthService.refresh(refreshToken)
    except RuntimeError:
        response = JSONResponse(
            status_code=503,
            content=errorResponse(
                message=i18nTranslate(
                    "auth.state_store_unavailable",
                    "temporary auth state storage unavailable",
                    loc,
                ),
                code="AUTH_503_STATE_STORE",
            ),
        )
        response.headers["Cache-Control"] = "no-store"
        return response
    if not tokenPayload:
        return JSONResponse(
            status_code=401,
            content=errorResponse(
                message=i18nTranslate("auth.refresh_invalid", "invalid refresh token", loc),
                code="AUTH_401_INVALID",
            ),
            headers={"WWW-Authenticate": "Bearer", "Cache-Control": "no-store"},
        )
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=appTokenResult(tokenPayload))


@appRouter.post("/logout", status_code=204, response_class=Response, response_model=None,
                responses=apiErrorResponses(400, 422, 503))
async def appLogout(request: Request, payload: AuthAppLogoutRequest | SkipJsonSchema[None] = None):
    """
    설명: 앱 로그아웃 처리. body의 refreshToken(옵션) 폐기
    처리 규칙: body가 있으면 JSON dict만 허용하고, 토큰이 없어도 revoke 경로를 안전하게 호출
    갱신일: 2026-02-25
    """
    loc = detectLocale(request)
    await rejectNullJsonPayload(request, payload)
    refreshToken = payload.refreshToken if payload is not None else None
    try:
        await AuthService.revokeRefreshToken(refreshToken)
    except RuntimeError:
        response = JSONResponse(
            status_code=503,
            content=errorResponse(
                message=i18nTranslate(
                    "auth.state_store_unavailable",
                    "temporary auth state storage unavailable",
                    loc,
                ),
                code="AUTH_503_STATE_STORE",
            ),
        )
        response.headers["Cache-Control"] = "no-store"
        return response
    return Response(status_code=204)


@router.get("/me", response_model=AuthMeResponse, response_model_exclude_unset=True,
            responses=apiResponses(401, 503))
async def me(response: Response, user=Depends(getCurrentUser)):
    """
    설명: 인증 컨텍스트 사용자 정보를 표준 successResponse로 감싸 반환하는 조회 엔드포인트
    반환값: successResponse(result=userProfile) 형태의 no-store JSONResponse
    갱신일: 2026-02-22
    """
    result = await AuthService.me(user)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


router.include_router(passwordResetRouter)
router.include_router(passwordResetHyphenRouter)
router.include_router(appRouter)
