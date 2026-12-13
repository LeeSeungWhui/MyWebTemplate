"""Keep legacy body error codes while FastAPI binds Pydantic request DTOs."""

from collections.abc import Callable, Coroutine
from typing import Any, get_args

from fastapi import HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from dto.Common import JsonPayload
from lib.I18n import detectLocale, translate
from lib.Response import errorResponse


_INVALID_JSON = object()


class JsonPayloadRequest(Request):
    """Present decoding failures to FastAPI as invalid DTO input, not parser exceptions."""

    async def json(self) -> Any:
        try:
            return await super().json()
        except (ValueError, RecursionError):
            # FastAPI resolves auth dependencies before validating the decoded value.
            return _INVALID_JSON


async def rejectNullJsonPayload(request: Request, payload: JsonPayload | None) -> None:
    """For an optional DTO, distinguish no body from an explicit JSON null.

    FastAPI has already parsed and type-checked the body. Both cases bind the
    default None; only the latter has bytes in the cached request body.
    """
    if payload is None and await request.body():
        raise RequestValidationError([{"loc": ("body",), "type": "model_type", "msg": "Expected a JSON object"}])


async def requireEmptyRequest(request: Request) -> None:
    """Reject body framing or payload bytes without requiring a media type for empty POSTs."""
    if "transfer-encoding" in request.headers or request.headers.getlist("content-length") not in ([], ["0"]):
        raise HTTPException(status_code=415)
    async for chunk in request.stream():
        if chunk:
            raise HTTPException(status_code=415)


class JsonPayloadRoute(APIRoute):
    """Apply domain-specific formatting to body validation, never to URL errors."""

    bodyErrorCode = "VALID_422_REQUEST"

    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        """Compose FastAPI's own parser and validator with the legacy error boundary."""
        handle = super().get_route_handler()
        if not self.dependant.body_params:
            return handle
        annotation = self.dependant.body_params[0].field_info.annotation
        payloadModel = next(
            model for model in get_args(annotation) or (annotation,)
            if isinstance(model, type) and issubclass(model, JsonPayload)
        )

        async def validateBody(request: Request) -> Response:
            try:
                return await handle(JsonPayloadRequest(request.scope, receive=request.receive))
            except RequestValidationError as exc:
                if any(not error["loc"] or error["loc"][0] != "body" for error in exc.errors()):
                    raise
                return self.invalidBody(request, payloadModel)

        return validateBody

    def invalidBody(self, request: Request, payloadModel: type[JsonPayload]) -> JSONResponse:
        """Never echo validation errors, input values or validator context from bodies."""
        return JSONResponse(
            status_code=422,
            content=errorResponse(
                message=translate("error.invalid_input", "잘못된 입력입니다", detectLocale(request)), code=self.bodyErrorCode,
            ),
            headers={"Cache-Control": "no-store"},
        )
