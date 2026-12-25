"""
파일명: backend/service/ProfileService.py
작성자: LSH
갱신일: 2026-12-25
설명: 프로필 조회/수정 서비스 로직
"""

from typing import Any

from lib import Database as DB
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


def checkProfileRow(row: dict[str, Any]) -> dict[str, Any]:
    """
    설명: 공개할 프로필 한 건의 정확한 키와 타입을 검사. 수정 결과는 커밋 전에 검사한다
    실패 동작: 값을 담지 않은 ValueError
    갱신일: 2026-12-25
    """
    if row.keys() != {"userId", "userNm", "emailTxt", "roleCd", "emailNotifyYn", "smsNotifyYn", "pushNotifyYn"}:
        raise ValueError("Invalid profile keys")
    if (
        not all(isinstance(row[key], str) for key in ("userId", "userNm", "emailTxt", "roleCd"))
        or not all(isinstance(row[key], bool) for key in ("emailNotifyYn", "smsNotifyYn", "pushNotifyYn"))
    ):
        raise ValueError("Invalid profile row")
    return row


async def getMyProfile(user: Any) -> dict[str, Any]:
    """
    설명: 인증 사용자의 프로필과 알림 설정을 조회
    실패 동작: 계정이 없으면 AUTH_404_USER_NOT_FOUND
    갱신일: 2026-12-25
    """
    row = await DB.requireManager().fetchOneQuery("profile.me", {"userId": ensureUserId(user)})
    if row is None:
        raise ServiceError("AUTH_404_USER_NOT_FOUND")
    return checkProfileRow(row)


@transaction()
async def updateMyProfile(user: Any, changes: dict[str, Any]) -> dict[str, Any]:
    """
    설명: 전달한 이름·알림 설정만 한 문장으로 바꾸고 저장된 행을 그대로 반환
    처리 규칙: 생략한 항목은 None으로 바인딩해 기존 값을 유지한다
    실패 동작: 바꿀 항목이 없거나 이름이 잘못되면 AUTH_422_INVALID_INPUT, 계정이 없으면 AUTH_404_USER_NOT_FOUND
    갱신일: 2026-12-25
    """
    userId = ensureUserId(user)
    if not changes:
        raise ServiceError("AUTH_422_INVALID_INPUT")
    row = await DB.requireManager().fetchOneQuery("profile.updateMe", {
        "userId": userId,
        "userNm": normalizeUserNm(changes["userNm"]) if "userNm" in changes else None,
        "emailNotifyYn": changes.get("emailNotifyYn"),
        "smsNotifyYn": changes.get("smsNotifyYn"),
        "pushNotifyYn": changes.get("pushNotifyYn"),
    })
    if row is None:
        raise ServiceError("AUTH_404_USER_NOT_FOUND")
    return checkProfileRow(row)
