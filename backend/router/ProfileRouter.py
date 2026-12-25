"""
파일명: backend/router/ProfileRouter.py
작성자: LSH
갱신일: 2026-12-25
설명: /api/v1/profile/me 조회/수정 API 라우터
"""

from fastapi import APIRouter, Depends, Request, Response

from lib.Auth import getCurrentUser
from lib.JsonPayloadRoute import JsonPayloadRoute, checkKeys, readFlag, readJsonObject, readOptional, readText
from lib.Response import apiResponses, successResponse
from service import ProfileService


class ProfilePayloadRoute(JsonPayloadRoute):
    """설명: 프로필 본문 오류를 AUTH_422_INVALID_INPUT으로 응답. 갱신일: 2026-12-25"""
    bodyErrorCode = "AUTH_422_INVALID_INPUT"


router = APIRouter(prefix="/api/v1/profile", tags=["profile"], route_class=ProfilePayloadRoute)


@router.get("/me", responses=apiResponses(401, 404, 503))
async def getMyProfile(response: Response, user=Depends(getCurrentUser)):
    """설명: 인증 사용자의 프로필과 알림 설정 조회. 캐시하지 않는다. 갱신일: 2026-12-25"""
    result = await ProfileService.getMyProfile(user)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/me/update", responses=apiResponses(400, 401, 404, 413, 422, 503))
async def updateMyProfile(request: Request, response: Response, user=Depends(getCurrentUser)):
    """
    설명: 인증 사용자의 이름과 알림 설정 수정
    처리 규칙: null과 생략은 기존 값을 유지
    실패 동작: 바꿀 항목이 없거나 이름이 잘못되면 AUTH_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    payload = await readJsonObject(request)
    checkKeys(payload, required=(), optional=("userNm", "emailNotifyYn", "smsNotifyYn", "pushNotifyYn"))
    fields = {
        "userNm": readOptional(payload, "userNm", readText),
        "emailNotifyYn": readOptional(payload, "emailNotifyYn", readFlag),
        "smsNotifyYn": readOptional(payload, "smsNotifyYn", readFlag),
        "pushNotifyYn": readOptional(payload, "pushNotifyYn", readFlag),
    }
    changes = {key: value for key, value in fields.items() if value is not None}
    result = await ProfileService.updateMyProfile(user, changes)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result, message="updated")
