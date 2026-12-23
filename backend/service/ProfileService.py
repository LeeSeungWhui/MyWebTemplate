"""
파일명: backend/service/ProfileService.py
작성자: LSH
갱신일: 2026-12-22
설명: 프로필 조회/수정 서비스 로직
"""

from typing import Any

from lib import Database as DB
from lib.Casing import convertKeysToCamelCase
from lib.ServiceError import ServiceError
from lib.Transaction import transaction


def normalizeUserNm(rawValue: Any) -> str:
    """
    설명: userNm 입력값을 검증/정규화. 호출 맥락의 제약을 기준으로 동작 기준 확정
    반환값: 좌우 공백이 제거된 사용자 이름 문자열(길이 2~80)
    갱신일: 2026-02-22
    """
    if not isinstance(rawValue, str):
        raise ServiceError("AUTH_422_INVALID_INPUT")
    value = rawValue.strip()
    if len(value) < 2 or len(value) > 80:
        raise ServiceError("AUTH_422_INVALID_INPUT")
    return value


def normalizeNotifyValue(rawValue: Any) -> bool:
    """
    설명: 알림 설정값을 bool로 정규화. 호출 맥락의 제약을 기준으로 동작 기준 확정
    처리 규칙: bool은 그대로 사용하고 None/빈문자열은 False로 간주
    갱신일: 2026-02-22
    """
    if isinstance(rawValue, bool):
        return rawValue
    if rawValue in (None, ""):
        return False
    raise ServiceError("AUTH_422_INVALID_INPUT")


def toDbNotifyValue(value: bool) -> int:
    """
    설명: profile notify bool 값을 DB 저장용 0/1 정수로 변환
    반환값: True면 1, False면 0
    갱신일: 2026-06-22
    """
    return 1 if bool(value) else 0


def ensureUserId(user: Any) -> str:
    """
    설명: 인증 주체에서 USER_ID(sub) 추출
    실패 동작: username이 비어 있거나 문자열이 아니면 ServiceError("AUTH_403_FORBIDDEN")를 발생시킨
    갱신일: 2026-02-22
    """
    userId = getattr(user, "username", None)
    if not isinstance(userId, str) or not userId.strip():
        raise ServiceError("AUTH_403_FORBIDDEN")
    return userId.strip()


def convertProfileRow(row: dict[str, Any]) -> dict[str, Any]:
    """
    설명: 조회한 프로필을 공개 키 8개로 명시해 변환
    실패 동작: 열 누락·추가는 값을 담지 않은 출력 오류(500)
    갱신일: 2026-12-22
    """
    source = convertKeysToCamelCase(row)
    result = {
        "userNo": source["userNo"],
        "userId": source["userId"],
        "userNm": source["userNm"],
        "userEml": source["userEml"],
        "roleCd": source["roleCd"],
        "notifyEmail": bool(source["notifyEmail"]),
        "notifySms": bool(source["notifySms"]),
        "notifyPush": bool(source["notifyPush"]),
    }
    if len(source) != len(result):
        raise ValueError("Invalid profile row")
    return result


def buildProfileUpdatePayload(
    userId: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    """
    설명: 프로필 수정 payload를 T_USER 업데이트 바인딩 값으로 정규화
    반환값: userNm/userId/notify* DB 바인딩 dict
    갱신일: 2026-06-22
    """
    hasNotifyEmail = "notifyEmail" in payload
    hasNotifySms = "notifySms" in payload
    hasNotifyPush = "notifyPush" in payload
    return {
        "userNm": normalizeUserNm(payload.get("userNm")) if "userNm" in payload else None,
        "userId": userId,
        "setNotifyEmail": hasNotifyEmail,
        "notifyEmail": toDbNotifyValue(normalizeNotifyValue(payload.get("notifyEmail"))) if hasNotifyEmail else None,
        "setNotifySms": hasNotifySms,
        "notifySms": toDbNotifyValue(normalizeNotifyValue(payload.get("notifySms"))) if hasNotifySms else None,
        "setNotifyPush": hasNotifyPush,
        "notifyPush": toDbNotifyValue(normalizeNotifyValue(payload.get("notifyPush"))) if hasNotifyPush else None,
    }


async def getMyProfile(user: Any) -> dict[str, Any]:
    """
    설명: 현재 인증 사용자 프로필을 조회. 호출 맥락의 제약을 기준으로 동작 기준 확정
    반환값: DB 프로필(camelCase) + notify 상태가 병합된 dict
    갱신일: 2026-02-22
    """
    userId = ensureUserId(user)
    db = DB.requireManager()
    row = await db.fetchOneQuery("profile.me", {"userId": userId})
    if not row:
        raise ServiceError("AUTH_404_USER_NOT_FOUND")
    return convertProfileRow(row)


@transaction("main_db")
async def updateMyProfile(user: Any, payload: dict[str, Any]) -> dict[str, Any]:
    """
    설명: 현재 인증 사용자 프로필 수정
    처리 규칙: userNm 또는 notify 필드 중 최소 1개가 있어야 하며, 저장 후 최신 프로필을 재조회해 반환
    갱신일: 2026-02-22
    """
    if not isinstance(payload, dict):
        raise ServiceError("AUTH_422_INVALID_INPUT")
    userId = ensureUserId(user)
    db = DB.requireManager()
    hasUserNm = "userNm" in payload
    hasNotify = any(key in payload for key in ("notifyEmail", "notifySms", "notifyPush"))
    if not hasUserNm and not hasNotify:
        raise ServiceError("AUTH_422_INVALID_INPUT")

    updatePayload = buildProfileUpdatePayload(userId, payload)
    if hasUserNm:
        await db.executeQuery(
            "profile.updateMe",
            {
                "userNm": updatePayload["userNm"],
                "userId": userId,
            },
        )
    if hasNotify:
        await db.executeQuery(
            "profile.updateNotify",
            {
                "notifyEmail": updatePayload["notifyEmail"],
                "notifySms": updatePayload["notifySms"],
                "notifyPush": updatePayload["notifyPush"],
                "setNotifyEmail": updatePayload["setNotifyEmail"],
                "setNotifySms": updatePayload["setNotifySms"],
                "setNotifyPush": updatePayload["setNotifyPush"],
                "userId": userId,
            },
        )
    updated = await db.fetchOneQuery("profile.me", {"userId": userId})
    if not updated:
        raise ServiceError("AUTH_404_USER_NOT_FOUND")
    return convertProfileRow(updated)
