"""
파일명: backend/lib/OriginPolicy.py
작성자: LSH
갱신일: 2026-12-25
설명: [CORS] 설정 하나로 CORS 미들웨어와 Web 요청 출처를 함께 판정하는 유일한 정책
"""

import re
from configparser import ConfigParser
from dataclasses import dataclass
from functools import lru_cache
from urllib.parse import urlsplit

from fastapi import Request

from lib.Config import getConfig
from lib.ServiceError import ServiceError

DEFAULT_PORTS = {"http": 80, "https": 443}
BROAD_ORIGIN_SUFFIXES = ("com", "net", "org", "io", "dev", "app", "co.kr")


@dataclass(frozen=True)
class OriginPolicy:
    """설명: 기동할 때 확정되는 허용 출처. 갱신일: 2026-12-25"""

    originList: tuple[str, ...]
    originRegex: str | None
    allowCredentials: bool

    def allows(self, origin: str) -> bool:
        """설명: 정규화된 출처가 목록 또는 정규식 전체 일치로 허용되는지 확인. 갱신일: 2026-12-25"""
        return origin in self.originList or (
            self.originRegex is not None and re.fullmatch(self.originRegex, origin) is not None
        )


def normalizeOrigin(value: str) -> str | None:
    """
    설명: Origin·Referer·설정값을 브라우저가 보내는 scheme://host[:port] 형태로 정규화
    반환값: HTTP(S) 주소가 아니면 None. 기본 포트는 생략
    갱신일: 2026-12-25
    """
    try:
        parsed = urlsplit(value.strip())
        port = parsed.port
    except ValueError:
        return None
    if parsed.scheme not in DEFAULT_PORTS or not parsed.hostname:
        return None
    host = f"[{parsed.hostname}]" if ":" in parsed.hostname else parsed.hostname
    portPart = f":{port}" if port is not None and port != DEFAULT_PORTS[parsed.scheme] else ""
    return f"{parsed.scheme}://{host}{portPart}"


def validateOriginRegex(value: str) -> str | None:
    """
    설명: 출처 정규식의 문법과 과도하게 넓은 허용 범위를 기동 전에 검증
    처리 규칙: 서로 무관한 공개 도메인을 함께 허용하거나 null 출처를 허용하면 거부
    반환값: 빈 값은 None, 유효한 정규식은 원문
    갱신일: 2026-12-25
    """
    if not value:
        return None
    try:
        pattern = re.compile(value)
    except re.error as error:
        raise ValueError(f"CORS misconfig: invalid allow_origin_regex: {error}") from error
    isBroad = any(
        all(pattern.fullmatch(f"{scheme}://{host}.{suffix}{port}") for host in ("cors-probe-a", "unrelated-probe-b"))
        for scheme in DEFAULT_PORTS
        for suffix in BROAD_ORIGIN_SUFFIXES
        for port in ("", ":49152")
    )
    if isBroad or pattern.fullmatch("null"):
        raise ValueError(
            "CORS misconfig: allow_origin_regex is too broad. Use a regex restricted to trusted hosts instead."
        )
    return value


def loadOriginPolicy(config: ConfigParser) -> OriginPolicy:
    """
    설명: [CORS] 설정을 검증해 출처 정책 생성
    실패 동작: 와일드카드를 포함해 명시적 HTTP(S) 출처가 아닌 항목은 ValueError로 기동 거부
    갱신일: 2026-12-25
    """
    section = config["CORS"]
    originList = []
    for entry in filter(None, map(str.strip, section.get("allow_origins", "").split(","))):
        origin = normalizeOrigin(entry)
        if origin is None or "*" in origin:
            raise ValueError("CORS misconfig: allow_origins accepts only explicit HTTP(S) origins.")
        originList.append(origin)
    try:
        allowCredentials = section.getboolean("allow_credentials", True)
    except ValueError:
        raise ValueError("Invalid CORS allow_credentials setting.") from None
    originRegex = validateOriginRegex(section.get("allow_origin_regex", "").strip())
    return OriginPolicy(tuple(originList), originRegex, allowCredentials)


@lru_cache(maxsize=1)
def getOriginPolicy() -> OriginPolicy:
    """설명: 프로세스 설정으로 만든 출처 정책을 한 번만 생성. 갱신일: 2026-12-25"""
    return loadOriginPolicy(getConfig())


def requireWebOrigin(request: Request, *, required: bool = False) -> None:
    """
    설명: Web 요청의 Origin을, 없으면 Referer를 허용 정책과 대조
    처리 규칙: 두 헤더가 모두 없으면 required일 때만 거부. 형식이 깨진 값은 항상 거부
    갱신일: 2026-12-25
    """
    supplied = request.headers.get("origin", request.headers.get("referer"))
    if supplied is None:
        if required:
            raise ServiceError("AUTH_403_ORIGIN_REQUIRED")
        return
    origin = normalizeOrigin(supplied)
    if origin is None or not getOriginPolicy().allows(origin):
        raise ServiceError("AUTH_403_ORIGIN_DENIED")
