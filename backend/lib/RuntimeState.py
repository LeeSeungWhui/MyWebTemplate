"""
파일명: backend/lib/RuntimeState.py
작성자: LSH
갱신일: 2026-12-25
설명: PostgreSQL 런타임 상태 저장소가 함께 쓰는 비밀값 설정 검사
"""

import os

from lib.Logger import logger


class RuntimeStateConfigurationError(RuntimeError):
    """설명: 런타임 비밀값의 잘못된 설정. 문구에는 설정 이름만 담는다. 갱신일: 2026-12-25"""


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
