"""Authenticated profile request and result DTOs."""

from dto.Common import JsonPayload, SuccessResponse


class ProfileUpdateRequest(JsonPayload):
    userNm: str | None = None
    notifyEmail: bool | None = None
    notifySms: bool | None = None
    notifyPush: bool | None = None


class ProfileMeResult(JsonPayload):
    userNo: int
    userId: str
    userNm: str | None
    userEml: str | None
    roleCd: str | None
    notifyEmail: bool
    notifySms: bool
    notifyPush: bool


class ProfileMeResponse(SuccessResponse[ProfileMeResult]):
    pass
