"""Shared envelope, validation and HTTP response metadata."""

from http import HTTPStatus
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict


class JsonPayload(BaseModel):
    """Accept only JSON fields with the types declared by the endpoint."""

    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False, hide_input_in_errors=True)


class PageQuery(BaseModel):
    """URL pagination values; normalize bounds in the service."""

    page: int | None = None
    size: int | None = None


class SuccessResponse[T](BaseModel):
    """Standard success envelope; the result key is always present."""

    status: Literal[True]
    message: str
    result: T
    requestId: str | None = None


class CountedResponse[T](SuccessResponse[T]):
    """Paginated result with the legacy top-level count."""

    count: int


class ValidationIssue(BaseModel):
    loc: list[str | int]
    msg: str
    type: str


class RequestValidationResult(BaseModel):
    path: str
    detail: list[ValidationIssue]


class HttpErrorResult(BaseModel):
    path: str
    detail: str | None = None


class ErrorEnvelope(BaseModel):
    """Common required fields for all public errors."""

    status: Literal[False]
    message: str
    code: str
    requestId: str | None = None


class ErrorResponse(ErrorEnvelope):
    result: RequestValidationResult | HttpErrorResult | None = None


NO_STORE_HEADERS = {"Cache-Control": {"schema": {"type": "string", "example": "no-store"}}}
COOKIE_HEADERS = {**NO_STORE_HEADERS, "Set-Cookie": {"schema": {"type": "string"}}}


def apiErrorResponses(*statuses: int) -> dict[int | str, dict[str, Any]]:
    """Describe alternate HTTP responses without FastAPI's raw validation schema."""
    responses: dict[int | str, dict[str, Any]] = {}
    for status in statuses:
        headers = dict(NO_STORE_HEADERS)
        if status == 401:
            headers["WWW-Authenticate"] = {"schema": {"type": "string", "example": "Bearer"}}
        if status == 429:
            headers["Retry-After"] = {"schema": {"type": "integer"}}
        responses[status] = {"description": HTTPStatus(status).phrase, "model": ErrorResponse, "headers": headers}
    return responses


def apiResponses(
    *errors: int,
    status: int = 200,
    cookies: bool = False,
) -> dict[int | str, dict[str, Any]]:
    """Document the status and headers of the JSON or no-content success response."""
    return {
        status: {"headers": COOKIE_HEADERS if cookies else NO_STORE_HEADERS},
        **apiErrorResponses(*errors),
    }
