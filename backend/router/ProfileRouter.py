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
    bodyErrorCode = "AUTH_422_INVALID_INPUT"


router = APIRouter(prefix="/api/v1/profile", tags=["profile"], route_class=ProfilePayloadRoute)


@router.get("/me", responses=apiResponses(401, 404, 503))
async def getMyProfile(response: Response, user=Depends(getCurrentUser)):
    """
    설명: 인증 사용자 프로필을 조회
    반환값: successResponse(result=profile) 형태의 JSON 본문을 반환
    갱신일: 2026-12-25
    """
    result = await ProfileService.getMyProfile(user)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("/me/update", responses=apiResponses(400, 401, 404, 413, 422, 503))
async def updateMyProfile(request: Request, response: Response, user=Depends(getCurrentUser)):
    """
    설명: 인증 사용자 프로필 수정
    처리 규칙: None 필드는 제외한 payload만 서비스로 전달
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
