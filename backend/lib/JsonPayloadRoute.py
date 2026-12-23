"""
파일명: backend/lib/JsonPayloadRoute.py
작성자: LSH
갱신일: 2026-12-22
설명: JSON 본문을 한 번 읽어 검사하는 공용 입력 경계와 도메인별 422 응답
"""

import json
import math
import re
from collections.abc import Callable, Coroutine, Mapping
from email.message import Message
from types import MappingProxyType
from typing import Any

from fastapi import HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from starlette.requests import ClientDisconnect

from lib.I18n import detectLocale, translate
from lib.Response import errorResponse

MAX_BODY_BYTES = 1_048_576
LONE_SURROGATE_PATTERN = re.compile("[\ud800-\udfff]")


class InvalidJsonBody(Exception):
    """본문 입력 오류. 값을 담지 않으며 트랜잭션을 열기 전에만 던진다(이후에 던지면 422와 함께 커밋된다)."""


def isJsonMediaType(value: str) -> bool:
    """설명: application/json 또는 application/*+json 여부. 갱신일: 2026-12-22"""
    message = Message()
    message["content-type"] = value
    subtype = message.get_content_subtype()
    return message.get_content_maintype() == "application" and (subtype == "json" or subtype.endswith("+json"))


def buildUniqueObject(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    """설명: 중복 키가 있는 JSON 객체를 거절. 갱신일: 2026-12-22"""
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError
    return result


def rejectConstant(name: str) -> None:
    """설명: JSON 표준에 없는 NaN·Infinity를 거절. 갱신일: 2026-12-22"""
    raise ValueError


def parseFiniteFloat(text: str) -> float:
    """설명: 1e999처럼 무한대가 되는 숫자를 거절. 갱신일: 2026-12-22"""
    value = float(text)
    if not math.isfinite(value):
        raise ValueError
    return value


async def readJsonObject(request: Request, *, allowEmpty: bool = False) -> dict[str, Any]:
    """
    설명: 본문을 한 번 읽어 JSON 객체로 반환
    처리 규칙: 길이 헤더와 무관하게 받은 바이트를 세어 1 MiB를 넘으면 413, 그 밖의 형식 오류는 InvalidJsonBody
    반환값: 검사 전 객체. allowEmpty이고 0바이트면 빈 객체
    갱신일: 2026-12-22
    """
    raw = bytearray()
    try:
        async for chunk in request.stream():
            raw += chunk
            if len(raw) > MAX_BODY_BYTES:
                raise HTTPException(status_code=413)
    except ClientDisconnect:
        raise HTTPException(status_code=400) from None
    if not raw and allowEmpty:
        return {}
    if not isJsonMediaType(request.headers.get("content-type", "")):
        raise InvalidJsonBody
    try:
        value = json.loads(
            raw.decode("utf-8"),
            object_pairs_hook=buildUniqueObject,
            parse_constant=rejectConstant,
            parse_float=parseFiniteFloat,
        )
    except (ValueError, RecursionError):
        raise InvalidJsonBody from None
    if not isinstance(value, dict):
        raise InvalidJsonBody
    return value


def checkKeys(payload: dict[str, Any], *, required: tuple[str, ...], optional: tuple[str, ...] = ()) -> None:
    """설명: 필수 키 누락과 미등록 키를 거절. 갱신일: 2026-12-22"""
    if not payload.keys() >= set(required) or not payload.keys() <= {*required, *optional}:
        raise InvalidJsonBody


def readText(value: object, *, minLength: int = 0, maxLength: int | None = None) -> str:
    """설명: 문자열과 코드포인트 길이를 검사하고 고립 surrogate를 거절. 갱신일: 2026-12-22"""
    if (
        not isinstance(value, str)
        or len(value) < minLength
        or (maxLength is not None and len(value) > maxLength)
        or LONE_SURROGATE_PATTERN.search(value)
    ):
        raise InvalidJsonBody
    return value


def readInteger(value: object) -> int:
    """설명: 정수만 허용. true와 1.0은 정수가 아니다. 갱신일: 2026-12-22"""
    if type(value) is not int:
        raise InvalidJsonBody
    return value


def readNumber(value: object) -> int | float:
    """설명: 정수·실수만 허용. 비유한 실수는 디코딩에서 이미 거절된다. 갱신일: 2026-12-22"""
    if type(value) is int or type(value) is float:
        return value
    raise InvalidJsonBody


def readFlag(value: object) -> bool:
    """설명: true·false만 허용. 갱신일: 2026-12-22"""
    if not isinstance(value, bool):
        raise InvalidJsonBody
    return value


def readTextList(value: object) -> list[str]:
    """설명: 문자열만 담은 목록을 허용. 갱신일: 2026-12-22"""
    if not isinstance(value, list):
        raise InvalidJsonBody
    return [readText(item) for item in value]


def readOptional[T](payload: dict[str, Any], key: str, read: Callable[[object], T]) -> T | None:
    """설명: 생략과 null은 None, 그 밖의 값은 지정한 읽기 함수로 검사. 갱신일: 2026-12-22"""
    value = payload.get(key)
    return None if value is None else read(value)


async def requireEmptyRequest(request: Request) -> None:
    """Reject body framing or payload bytes without requiring a media type for empty POSTs."""
    if "transfer-encoding" in request.headers or request.headers.getlist("content-length") not in ([], ["0"]):
        raise HTTPException(status_code=415)
    async for chunk in request.stream():
        if chunk:
            raise HTTPException(status_code=415)


class JsonPayloadRoute(APIRoute):
    """본문 입력 오류만 도메인 코드의 422로 바꾼다. URL 오류와 출력 오류는 건드리지 않는다."""

    bodyErrorCode = "VALID_422_REQUEST"
    bodyErrorHeaders: Mapping[str, str] = MappingProxyType({})

    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        """설명: 입력값과 필드명을 담지 않은 도메인 422 응답을 연결. 갱신일: 2026-12-22"""
        handle = super().get_route_handler()

        async def handleRequest(request: Request) -> Response:
            try:
                return await handle(request)
            except InvalidJsonBody:
                return JSONResponse(
                    status_code=422,
                    content=errorResponse(
                        message=translate("error.invalid_input", "잘못된 입력입니다", detectLocale(request)),
                        code=self.bodyErrorCode,
                    ),
                    headers={**self.bodyErrorHeaders, "Cache-Control": "no-store"},
                )

        return handleRequest
