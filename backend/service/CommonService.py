"""
파일명: backend/service/CommonService.py
작성자: LSH
갱신일: 2026-12-25
설명: 공통(헬스체크 및 레디니스) 서비스 로직
"""

import asyncio
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict

from lib import Database as DB
from lib.RuntimeState import RuntimeStateConfigurationError, requireRuntimeStateConfiguration
from lib.ServiceError import ServiceError

startedAt = datetime.now(timezone.utc)


def versionInfo() -> Dict[str, str]:
    """설명: 배포 버전·커밋·프로세스 시작 시각. 환경변수가 없으면 dev와 unknown. 갱신일: 2026-12-25"""
    version = os.getenv("APP_VERSION", "dev")
    gitSha = os.getenv("GIT_SHA", "unknown")
    return {
        "version": version,
        "gitSha": gitSha,
        "startedAt": startedAt.isoformat(),
    }


def parseReadyzTimeoutMs(defaultValue: int = 300) -> int:
    """설명: READYZ_TIMEOUT_MS로 정한 준비 확인 제한 시간(ms). 양의 정수가 아니면 defaultValue. 갱신일: 2026-12-25"""
    rawValue = os.getenv("READYZ_TIMEOUT_MS", str(defaultValue))
    try:
        timeoutMs = int(str(rawValue).strip())
    except ValueError:
        return int(defaultValue)
    if timeoutMs <= 0:
        return int(defaultValue)
    return timeoutMs


async def healthz(_: Dict | None = None) -> Dict[str, str | int | bool]:
    """설명: DB와 무관한 프로세스 상태, 버전 정보, 기동 후 지난 초. 갱신일: 2026-12-25"""
    now = datetime.now(timezone.utc)
    uptimeSeconds = int((now - startedAt).total_seconds())
    return {
        "ok": True,
        **versionInfo(),
        "uptimeSeconds": uptimeSeconds,
    }


async def readyz() -> dict[str, Any]:
    """
    설명: 런타임 상태 설정과 기본 DB의 응답을 제한 시간 안에 확인
    실패 동작: 점검 모드, 잘못된 설정, DB 무응답은 상태 정보를 담은 OBS_503_NOT_READY
    반환값: DB 지연 시간을 포함한 준비 상태
    갱신일: 2026-12-25
    """
    maintenance = os.getenv("MAINTENANCE_MODE", "false").lower() in ("1", "true", "yes")
    if maintenance:
        raise ServiceError("OBS_503_NOT_READY", result={"ok": False})

    timeoutMs = parseReadyzTimeoutMs()
    manager = DB.getManager()
    result: dict[str, Any] = {"ok": False, "db": "down", "dbTimeoutMs": timeoutMs}
    if manager is None:
        raise ServiceError("OBS_503_NOT_READY", result=result)

    try:
        requireRuntimeStateConfiguration()
    except RuntimeStateConfigurationError:
        result["db"] = "skipped"
        raise ServiceError("OBS_503_NOT_READY", result=result) from None
    started = time.perf_counter()
    try:
        await asyncio.wait_for(manager.fetchOneQuery("common.ping"), timeout=timeoutMs / 1000)
    except Exception as error:
        raise ServiceError("OBS_503_NOT_READY", result=result) from error
    result.update(ok=True, db="up", dbLatencyMs=int((time.perf_counter() - started) * 1000))
    return result
