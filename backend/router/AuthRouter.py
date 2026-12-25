"""
파일명: backend/router/AuthRouter.py
작성자: LSH
갱신일: 2026-12-25
설명: 공개 인증 API. App JSON 토큰과 계정 관리
"""

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request, Response

from lib.Auth import getCurrentUser
from lib.JsonPayloadRoute import JsonPayloadRoute, checkKeys, readFlag, readJsonObject, readOptional, readText
from lib.OriginPolicy import requireWebOrigin
from lib.RateLimit import consumeRateLimit, reserveRateLimit
from lib.Response import apiErrorResponses, apiResponses, successResponse
from service import AuthService


class AuthPayloadRoute(JsonPayloadRoute):
    bodyErrorCode = "AUTH_422_INVALID_INPUT"


router = APIRouter(prefix="/api/v1/auth", tags=["auth"], route_class=AuthPayloadRoute)

WEB_ORIGIN_PARAMETERS = {"parameters": [
    {"name": "Origin", "in": "header", "schema": {"type": "string"}},
    {"name": "Referer", "in": "header", "schema": {"type": "string"}},
]}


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


@router.post("/signup", status_code=201, responses=apiResponses(400, 403, 409, 413, 422, 429, 500, 503, status=201),
             openapi_extra=WEB_ORIGIN_PARAMETERS)
async def signup(request: Request, response: Response,
                 idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key")):
    """
    설명: 회원가입 입력을 받아 계정을 생성
    처리 규칙: 결과와 무관하게 요청마다 가입 한도를 차감
    갱신일: 2026-12-25
    """
    requireWebOrigin(request)
    payload = await readJsonObject(request)
    checkKeys(payload, required=("userNm", "emailTxt", "password"))
    fields = {
        "userNm": readText(payload["userNm"]),
        "emailTxt": readText(payload["emailTxt"]),
        "password": readText(payload["password"]),
    }
    await consumeRateLimit(request, AuthService.normalizeLoginUsername(fields["emailTxt"]), "auth.signup")
    result = await AuthService.signup(fields, idempotencyKey=idempotencyKey)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/password-reset/request", responses=apiResponses(400, 403, 413, 422, 429, 500, 503),
             openapi_extra=WEB_ORIGIN_PARAMETERS)
async def requestPasswordReset(request: Request, response: Response, backgroundTasks: BackgroundTasks):
    """
    설명: 비밀번호 재설정 요청을 접수하고 계정 존재 여부를 숨긴 채 동일 성공 응답 반환
    처리 규칙: 결과와 무관하게 요청마다 재설정 한도를 차감
    갱신일: 2026-12-25
    """
    requireWebOrigin(request)
    payload = await readJsonObject(request)
    checkKeys(payload, required=("email",))
    email = readText(payload["email"])
    await consumeRateLimit(request, AuthService.normalizeLoginUsername(email), "auth.password_reset")

    def scheduleProcessing(recipient: str) -> None:
        backgroundTasks.add_task(AuthService.processPasswordResetRequest, recipient)

    result = await AuthService.requestPasswordReset({"email": email}, processingScheduler=scheduleProcessing)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/password-reset/complete", responses=apiResponses(400, 403, 413, 422, 500, 503),
             openapi_extra=WEB_ORIGIN_PARAMETERS)
async def completePasswordReset(request: Request, response: Response):
    """
    설명: 만료 전 일회용 token을 소비해 새 비밀번호로 변경
    실패 동작: 없음/만료/사용/대체 token은 동일 400으로 응답
    갱신일: 2026-12-25
    """
    requireWebOrigin(request)
    payload = await readJsonObject(request)
    checkKeys(payload, required=("token", "newPassword"))
    result = await AuthService.completePasswordReset({
        "token": readText(payload["token"]),
        "newPassword": readText(payload["newPassword"]),
    })
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/password-change", responses=apiResponses(400, 401, 403, 413, 422, 429, 500, 503),
             openapi_extra=WEB_ORIGIN_PARAMETERS)
async def changePassword(request: Request, response: Response, user=Depends(getCurrentUser)):
    """
    설명: 인증 사용자의 현재 비밀번호를 검증해 새 비밀번호로 변경
    처리 규칙: 허용된 Origin 필수. 현재 비밀번호 불일치만 한도에 남긴다
    갱신일: 2026-12-25
    """
    requireWebOrigin(request, required=True)
    payload = await readJsonObject(request)
    checkKeys(payload, required=("currentPassword", "newPassword"))
    fields = {
        "currentPassword": readText(payload["currentPassword"], minLength=1),
        "newPassword": readText(payload["newPassword"], minLength=8),
    }
    async with reserveRateLimit(
        request, AuthService.normalizeLoginUsername(user.username), "auth.password_change",
        keepCodeList=("AUTH_400_CURRENT_PASSWORD_INVALID",),
    ):
        result = await AuthService.changePassword(user.username, fields)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/app/login", responses=apiResponses(400, 401, 413, 422, 429, 503))
async def appLogin(request: Request, response: Response):
    """
    설명: 앱 로그인(JSON) 계약 전용 인증 핸들러(쿠키 미사용)
    처리 규칙: 자격 증명 불일치만 한도에 남긴다
    갱신일: 2026-12-25
    """
    payload = await readJsonObject(request)
    checkKeys(payload, required=("username", "password"), optional=("rememberMe",))
    credentials = {
        "username": readText(payload["username"], minLength=3),
        "password": readText(payload["password"], minLength=8),
        "rememberMe": readFlag(payload.get("rememberMe", False)),
    }
    async with reserveRateLimit(
        request, AuthService.normalizeLoginUsername(credentials["username"]), "auth.login",
        keepCodeList=("AUTH_401_INVALID",),
    ):
        tokenPayload = await AuthService.login(credentials)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=appTokenResult(tokenPayload))


@router.post("/app/refresh", responses=apiResponses(400, 401, 413, 422, 503))
async def appRefresh(request: Request, response: Response):
    """
    설명: 앱 refresh_token(JSON body)으로 Access/Refresh 토큰 재발급
    실패 동작: 문자열이 아닌 토큰은 422, 빈 값을 포함한 무효 토큰은 AUTH_401_REFRESH_INVALID
    갱신일: 2026-12-25
    """
    payload = await readJsonObject(request)
    checkKeys(payload, required=("refreshToken",))
    tokenPayload = await AuthService.refresh(readText(payload["refreshToken"]))
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=appTokenResult(tokenPayload))


@router.post("/app/logout", status_code=204, response_class=Response, responses=apiErrorResponses(400, 413, 422, 503))
async def appLogout(request: Request):
    """
    설명: 앱 로그아웃 처리. body의 refreshToken(옵션) 폐기
    처리 규칙: 본문·토큰이 없거나 이미 무효인 토큰이어도 204
    갱신일: 2026-12-25
    """
    payload = await readJsonObject(request, allowEmpty=True)
    checkKeys(payload, required=(), optional=("refreshToken",))
    await AuthService.revokeRefreshToken(readOptional(payload, "refreshToken", readText))
    return Response(status_code=204)


@router.get("/me", responses=apiResponses(401, 503))
async def me(response: Response, user=Depends(getCurrentUser)):
    """
    설명: 인증 컨텍스트 사용자 정보를 표준 successResponse로 감싸 반환하는 조회 엔드포인트
    반환값: successResponse(result=userProfile) 형태의 no-store JSONResponse
    갱신일: 2026-02-22
    """
    result = await AuthService.me(user)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)
