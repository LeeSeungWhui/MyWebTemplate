"""Private loopback BFF session request and response contracts."""

from typing import Annotated, Literal

from pydantic import Field

from dto.Auth import AuthAppLoginRequest
from dto.Common import JsonPayload


class BffLoginRequest(AuthAppLoginRequest):
    """The App credentials shape, with bounds appropriate for the private client."""

    username: Annotated[str, Field(min_length=3, max_length=254)]
    password: Annotated[str, Field(min_length=8, max_length=4096)]


class BffSessionRequest(JsonPayload):
    """Opaque 32-byte SID encoded as unpadded base64url."""

    sid: Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{43}$")]


class BffLoginResult(JsonPayload):
    """The SID is disclosed once at creation, never returned by authorize."""

    sid: str
    expiresIn: int


class BffAuthorizeResult(JsonPayload):
    """Only a short access Bearer can leave the session store."""

    accessToken: str
    tokenType: Literal["bearer"] = "bearer"
    expiresIn: int
