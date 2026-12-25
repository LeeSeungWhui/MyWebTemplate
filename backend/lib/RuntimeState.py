"""Shared configuration policy for the PostgreSQL runtime-state stores."""

import os

from lib.Logger import logger


class RuntimeStateConfigurationError(RuntimeError):
    """An invalid runtime store setting; diagnostics name only the setting."""


def requireRuntimeStateConfiguration() -> bytes:
    """설명: 상태 저장소 태그 키를 읽음. 없거나 32바이트 미만이면 설정 이름만 담은 RuntimeStateConfigurationError. 갱신일: 2026-12-25"""
    keyName = "MYWEB_STATE_TAG_SECRET"
    try:
        key = os.getenv(keyName, "").encode("utf-8")
    except UnicodeError:
        key = b""
    if len(key) < 32:
        logger.error("invalid runtime state configuration: %s", keyName)
        raise RuntimeStateConfigurationError(f"{keyName} requires at least 32 UTF-8 bytes")
    return key
