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
    """
    설명: 버전/시작 시각 메타 정보를 반환. 호출 맥락의 제약을 기준으로 동작 기준 확정
    반환값: version/gitSha/startedAt를 포함한 진단용 메타 dict를 반환
    갱신일: 2026-02-24
    """
    version = os.getenv("APP_VERSION", "dev")
    gitSha = os.getenv("GIT_SHA", "unknown")
    return {
        "version": version,
        "gitSha": gitSha,
        "startedAt": startedAt.isoformat(),
    }


def parseReadyzTimeoutMs(defaultValue: int = 300) -> int:
    """
    설명: READYZ_TIMEOUT_MS 환경변수를 readiness timeout(ms) 정수로 파싱
    처리 규칙: 숫자가 아니거나 0 이하 값이면 defaultValue로 폴백
    반환값: 양수 timeout(ms) 정수
    갱신일: 2026-03-02
    """
    rawValue = os.getenv("READYZ_TIMEOUT_MS", str(defaultValue))
    try:
        timeoutMs = int(str(rawValue).strip())
    except ValueError:
        return int(defaultValue)
    if timeoutMs <= 0:
        return int(defaultValue)
    return timeoutMs


async def healthz(_: Dict | None = None) -> Dict[str, str | int | bool]:
    """
    설명: 프로세스 기동 상태와 업타임 정보를 반환. 호출 맥락의 제약을 기준으로 동작 기준 확정
    처리 규칙: 현재 UTC 시각 기준으로 startedAt과의 차이를 계산해 uptimeSeconds를 생성
    반환값: ok/version/gitSha/startedAt/uptimeSeconds를 포함한 헬스 payload dict
    갱신일: 2026-02-28
    """
    now = datetime.now(timezone.utc)
    uptimeSeconds = int((now - startedAt).total_seconds())
    return {
        "ok": True,
        **versionInfo(),
        "uptimeSeconds": uptimeSeconds,
    }


async def readyz() -> dict[str, Any]:
    """
    설명: 레디니스 체크. DB 핑 및 타임아웃/지표를 포함해 관측성 확장
    실패 동작: 유지보수, 런타임 상태 저장소 설정 오류 또는 DB ping 실패는 상태 payload를 담은 OBS_503_NOT_READY
    반환값: 준비된 상태 payload
    갱신일: 2026-12-25
    """
    maintenance = os.getenv("MAINTENANCE_MODE", "false").lower() in ("1", "true", "yes")
    if maintenance:
        raise ServiceError("OBS_503_NOT_READY", result={"ok": False})

    timeoutMs = parseReadyzTimeoutMs()
    primary = DB.getPrimaryDbName()
    manager = DB.getManager(primary)
    result: dict[str, Any] = {
        "ok": False, "db": "down", "dbTimeoutMs": timeoutMs,
        "dbTargets": [primary] if manager is not None else [],
    }
    if manager is None:
        raise ServiceError("OBS_503_NOT_READY", result=result)

    try:
        requireRuntimeStateConfiguration(manager.dialectName)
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
