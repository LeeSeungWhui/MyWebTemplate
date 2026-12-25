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
    """설명: 이름의 앞뒤 공백을 제거하고 길이를 검사. 2자보다 짧거나 80자를 넘으면 AUTH_422_INVALID_INPUT. 갱신일: 2026-12-25"""
    if not isinstance(rawValue, str):
        raise ServiceError("AUTH_422_INVALID_INPUT")
    value = rawValue.strip()
    if len(value) < 2 or len(value) > 80:
        raise ServiceError("AUTH_422_INVALID_INPUT")
    return value


def ensureUserId(user: Any) -> str:
    """설명: 인증 주체의 계정 식별자. 비어 있으면 AUTH_403_FORBIDDEN. 갱신일: 2026-12-25"""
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


async def updateMyProfile(user: Any, changes: dict[str, Any]) -> dict[str, Any]:
    """
    설명: 전달한 이름·알림 설정만 수정. 입력 검사는 트랜잭션을 열기 전에 끝낸다
    처리 규칙: 생략한 항목은 None으로 바인딩해 기존 값을 유지한다
    실패 동작: 바꿀 항목이 없거나 이름이 잘못되면 AUTH_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    userId = ensureUserId(user)
    if not changes:
        raise ServiceError("AUTH_422_INVALID_INPUT")
    return await saveProfile({
        "userId": userId,
        "userNm": normalizeUserNm(changes["userNm"]) if "userNm" in changes else None,
        "emailNotifyYn": changes.get("emailNotifyYn"),
        "smsNotifyYn": changes.get("smsNotifyYn"),
        "pushNotifyYn": changes.get("pushNotifyYn"),
    })


@transaction()
async def saveProfile(binds: dict[str, Any]) -> dict[str, Any]:
    """
    설명: 프로필 한 행을 수정하고 저장된 행을 커밋 전에 검사
    실패 동작: 계정이 없으면 AUTH_404_USER_NOT_FOUND, 저장된 행이 계약과 다르면 롤백 후 ValueError
    갱신일: 2026-12-25
    """
    row = await DB.requireManager().fetchOneQuery("profile.updateMe", binds)
    if row is None:
        raise ServiceError("AUTH_404_USER_NOT_FOUND")
    return checkProfileRow(row)
