"""Public account operations and App JSON authentication contracts."""

from typing import Annotated, ClassVar, Literal

from pydantic import BeforeValidator, Field, StrictBool

from dto.Common import JsonPayload, SuccessResponse


class AuthPayload(JsonPayload):
    """Validation response policy matching the public auth operation."""

    originRequired: ClassVar[bool | None] = None
    authenticateHeader: ClassVar[bool] = False


class WebAuthPayload(AuthPayload):
    originRequired: ClassVar[bool | None] = False


class AuthAppLoginRequest(AuthPayload):
    authenticateHeader: ClassVar[bool] = True
    username: Annotated[str, Field(min_length=3)]
    password: Annotated[str, Field(min_length=8)]
    rememberMe: StrictBool = False


class AuthSignupRequest(WebAuthPayload):
    name: str
    email: str
    password: str


class PasswordResetRequest(WebAuthPayload):
    email: str


class PasswordResetCompleteRequest(WebAuthPayload):
    token: str
    newPassword: str


class PasswordChangeRequest(WebAuthPayload):
    originRequired: ClassVar[bool | None] = True
    currentPassword: Annotated[str, Field(min_length=1)]
    newPassword: Annotated[str, Field(min_length=8)]


def readAppRefreshToken(value: object) -> str | None:
    """Treat legacy non-string token values as a missing token, not a credential."""
    return value if isinstance(value, str) else None


class AuthAppLogoutRequest(AuthPayload):
    refreshToken: Annotated[str | None, BeforeValidator(readAppRefreshToken)] = None


class AuthAppRefreshRequest(AuthAppLogoutRequest):
    authenticateHeader: ClassVar[bool] = True


class AuthAppTokenResult(JsonPayload):
    accessToken: str
    refreshToken: str
    tokenType: Literal["bearer"]
    expiresIn: int
    refreshExpiresIn: int


class AuthSignupResult(JsonPayload):
    userId: str
    userNm: str


class AuthMeResult(JsonPayload):
    username: str


class PasswordResetRequestResult(JsonPayload):
    accepted: Literal[True]


class PasswordResetCompleteResult(JsonPayload):
    completed: Literal[True]


class PasswordChangeResult(JsonPayload):
    changed: Literal[True]


class AuthAppTokenResponse(SuccessResponse[AuthAppTokenResult]):
    pass


class AuthSignupResponse(SuccessResponse[AuthSignupResult]):
    pass


class AuthMeResponse(SuccessResponse[AuthMeResult]):
    pass


class PasswordResetRequestResponse(SuccessResponse[PasswordResetRequestResult]):
    pass


class PasswordResetCompleteResponse(SuccessResponse[PasswordResetCompleteResult]):
    pass


class PasswordChangeResponse(SuccessResponse[PasswordChangeResult]):
    pass
