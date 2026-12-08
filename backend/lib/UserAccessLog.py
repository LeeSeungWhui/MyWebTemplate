"""
파일명: backend/lib/UserAccessLog.py
작성자: LSH
갱신일: 2026-02-25
설명: 인증 사용자 접근 로그를 DB 테이블(T_USER_LOG)에 적재
"""

from __future__ import annotations

import asyncio
import ipaddress
import json
import os
import time
import uuid
from configparser import ConfigParser, Error as ConfigError
from dataclasses import dataclass
from typing import Optional

import httpx

from lib import Database as DB
from lib.Logger import logger
from .Masking import maskUserIdentifierForLog
from .Config import getConfig


IP_GEO_DEFAULT_TIMEOUT_MS = 5000
IP_GEO_MIN_TIMEOUT_MS = 100
IP_GEO_DEFAULT_CACHE_MAX_ENTRIES = 1024
IP_GEO_PROVIDER_TARGET = "ipwho.is"


@dataclass(frozen=True, slots=True)
class IpGeoCacheEntry:
    location: str
    expiresAtMs: int


def parseBool(rawValue: object, defaultValue: bool = False) -> bool:
    """
    설명: 다양한 입력값을 bool로 파싱
    처리 규칙: 문자열은 소문자 정규화 후 truthy 집합(1/true/yes/on)으로 판별
    반환값: 파싱 실패/None 입력 시 defaultValue를 반환
    갱신일: 2026-02-22
    """
    if rawValue is None:
        return defaultValue
    return str(rawValue).strip().lower() in {"1", "true", "yes", "on"}


def parsePositiveInt(rawValue: object, defaultValue: int) -> int:
    """
    설명: 양의 정수만 허용해 파싱하고, 실패 시 기본값 반환
    갱신일: 2026-02-22
    """
    try:
        value = int(str(rawValue).strip())
        if value <= 0:
            return defaultValue
        return value
    except ValueError:
        return defaultValue


def parseOptionalPositiveInt(rawValue: object) -> Optional[int]:
    """설명: 양의 정수를 파싱하고 유효하지 않으면 None을 반환"""
    try:
        value = int(str(rawValue).strip())
        return value if value > 0 else None
    except ValueError:
        return None


def getIpGeoConfig() -> ConfigParser | None:
    """Report unreadable optional telemetry settings without exposing config contents."""
    try:
        return getConfig()
    except (OSError, ConfigError) as exc:
        logger.warning(json.dumps({"event": "ip_geo.config_unavailable", "errorType": type(exc).__name__}))
        return None


def getIpGeoEnabled() -> bool:
    """
    설명: IP 위치 추정 기능 on/off 판단 규칙(환경변수 우선)을 담당하는 설정 조회 유틸
    우선순위: 환경변수(IP_GEO_ENABLED) > config(OBSERVABILITY.ip_geo_enabled)
    갱신일: 2026-02-22
    """
    envValue = os.getenv("IP_GEO_ENABLED")
    if envValue is not None:
        return parseBool(envValue, False)
    config = getIpGeoConfig()
    return config is not None and parseBool(config.get("OBSERVABILITY", "ip_geo_enabled", fallback=None))


def getIpGeoTimeoutMs() -> int:
    """
    설명: 외부 IP 위치 조회 타임아웃(ms) 결정 규칙(환경변수 우선) 유틸
    우선순위: 환경변수 > OBSERVABILITY(ms) > IP 위치 정책(초) > 공통 정책(초)
    갱신일: 2026-07-11
    """
    envValue = os.getenv("IP_GEO_TIMEOUT_MS")
    if envValue is not None:
        parsedEnvValue = parseOptionalPositiveInt(envValue)
        if parsedEnvValue is not None:
            return max(IP_GEO_MIN_TIMEOUT_MS, parsedEnvValue)
    config = getIpGeoConfig()
    if config is not None:
        timeoutMs = parseOptionalPositiveInt(config.get("OBSERVABILITY", "ip_geo_timeout_ms", fallback=None))
        if timeoutMs is not None:
            return max(IP_GEO_MIN_TIMEOUT_MS, timeoutMs)
        for section in ("API_POLICY.ipGeoLookup", "API_POLICY"):
            timeoutSec = parseOptionalPositiveInt(config.get(section, "request_timeout_sec", fallback=None))
            if timeoutSec is not None:
                return max(IP_GEO_MIN_TIMEOUT_MS, timeoutSec * 1000)
    return IP_GEO_DEFAULT_TIMEOUT_MS


def getIpGeoCacheTtlSec() -> int:
    """
    설명: IP 위치 조회 캐시 TTL(초) 결정 규칙(환경변수 우선) 유틸
    우선순위: 환경변수(IP_GEO_CACHE_TTL_SEC) > config(OBSERVABILITY.ip_geo_cache_ttl_sec)
    갱신일: 2026-02-22
    """
    envValue = os.getenv("IP_GEO_CACHE_TTL_SEC")
    if envValue is not None:
        return parsePositiveInt(envValue, 3600)
    config = getIpGeoConfig()
    if config is not None:
        return parsePositiveInt(config.get("OBSERVABILITY", "ip_geo_cache_ttl_sec", fallback=None), 3600)
    return 3600


def getIpGeoCacheMaxEntries() -> int:
    """
    설명: IP 위치 캐시 최대 항목 수 결정 규칙(환경변수 우선) 유틸
    우선순위: 환경변수(IP_GEO_CACHE_MAX_ENTRIES) > config(OBSERVABILITY.ip_geo_cache_max_entries)
    갱신일: 2026-07-11
    """
    envValue = os.getenv("IP_GEO_CACHE_MAX_ENTRIES")
    if envValue is not None:
        parsedEnvValue = parseOptionalPositiveInt(envValue)
        if parsedEnvValue is not None:
            return parsedEnvValue
    config = getIpGeoConfig()
    if config is not None:
        rawMaxEntries = config.get("OBSERVABILITY", "ip_geo_cache_max_entries", fallback=None)
        return parsePositiveInt(rawMaxEntries, IP_GEO_DEFAULT_CACHE_MAX_ENTRIES)
    return IP_GEO_DEFAULT_CACHE_MAX_ENTRIES


def normalizeIp(clientIp: Optional[str]) -> Optional[str]:
    """
    설명: 원본 클라이언트 IP 문자열 표준화(공백/브래킷 제거) 유틸
    처리 규칙: 공백/대괄호([::1])를 제거하고 비어 있으면 None으로 반환
    반환값: 정규화된 IP 문자열 또는 None을 반환
    갱신일: 2026-02-22
    """
    rawIp = (clientIp or "").strip()
    if not rawIp:
        return None

    # IPv6 bracket 제거([::1] 형태 대비)
    if rawIp.startswith("[") and rawIp.endswith("]"):
        rawIp = rawIp[1:-1]
    return rawIp or None


def classifyIpLocal(ipValue: str) -> tuple[str, str]:
    """
    설명: 사설/루프백/예약 IP 여부 분류
    반환: (위치텍스트, 소스)
    갱신일: 2026-02-22
    """
    try:
        addr = ipaddress.ip_address(ipValue)
    except ValueError:
        return ("IP_INVALID", "IP_PARSE")
    if addr.is_loopback:
        return ("LOOPBACK", "IP_LOCAL")
    if addr.is_private:
        return ("PRIVATE_NET", "IP_LOCAL")
    if addr.is_link_local:
        return ("LINK_LOCAL", "IP_LOCAL")
    if addr.is_reserved:
        return ("RESERVED", "IP_LOCAL")
    if addr.is_multicast:
        return ("MULTICAST", "IP_LOCAL")
    if addr.is_unspecified:
        return ("UNSPECIFIED", "IP_LOCAL")
    return ("PUBLIC_IP", "IP_LOCAL")


def buildLocationText(geoJson: dict) -> str:
    """
    설명: 외부 IP 위치 조회 결과를 로그 저장용 위치 문자열로 조합하 포매터
    처리 규칙: country/region/city를 순서대로 조합하고 값이 없으면 PUBLIC_IP를 사용
    반환값: 로그 적재용 위치 문자열을 반환
    갱신일: 2026-02-22
    """
    countryCode = str(geoJson.get("country_code") or "").strip()
    countryName = str(geoJson.get("country") or "").strip()
    regionName = str(geoJson.get("region") or "").strip()
    cityName = str(geoJson.get("city") or "").strip()
    parts = []
    if countryCode:
        parts.append(countryCode)
    elif countryName:
        parts.append(countryName)
    if regionName:
        parts.append(regionName)
    if cityName:
        parts.append(cityName)
    if parts:
        return " / ".join(parts)
    return "PUBLIC_IP"


async def getIpGeoFromRemote(ipValue: str, requestId: Optional[str] = None) -> Optional[dict]:
    """
    설명: 외부 API(ipwho.is) 호출로 공인 IP의 대략 위치를 가져오는 원격 조회 함수
    처리 규칙: 200 응답 + success=true dict일 때만 결과를 채택
    실패 동작: 타임아웃/비정상 응답/파싱 실패 시 None을 반환
    갱신일: 2026-02-22
    """
    timeoutMs = getIpGeoTimeoutMs()
    timeoutSec = max(0.1, timeoutMs / 1000.0)
    url = f"https://ipwho.is/{ipValue}"
    try:
        async with httpx.AsyncClient(timeout=timeoutSec) as client:
            response = await client.get(url, headers={"Accept": "application/json"})
            if response.status_code != 200:
                logger.warning(
                    json.dumps(
                        {
                            "event": "ip_geo.lookup.failed",
                            "target": IP_GEO_PROVIDER_TARGET,
                            "timeoutMs": timeoutMs,
                            "requestId": requestId,
                            "statusCode": response.status_code,
                        },
                        ensure_ascii=False,
                    )
                )
                return None
            geoJson = response.json()
            if not isinstance(geoJson, dict):
                logger.warning(
                    json.dumps(
                        {
                            "event": "ip_geo.lookup.failed",
                            "target": IP_GEO_PROVIDER_TARGET,
                            "timeoutMs": timeoutMs,
                            "requestId": requestId,
                            "reason": "INVALID_JSON_BODY",
                        },
                        ensure_ascii=False,
                    )
                )
                return None
            if geoJson.get("success") is False:
                logger.warning(
                    json.dumps(
                        {
                            "event": "ip_geo.lookup.failed",
                            "target": IP_GEO_PROVIDER_TARGET,
                            "timeoutMs": timeoutMs,
                            "requestId": requestId,
                            "reason": "REMOTE_SUCCESS_FALSE",
                        },
                        ensure_ascii=False,
                    )
                )
                return None
            return geoJson
    except Exception as exc:
        logger.warning(
            json.dumps(
                {
                    "event": "ip_geo.lookup.failed",
                    "target": IP_GEO_PROVIDER_TARGET,
                    "timeoutMs": timeoutMs,
                    "requestId": requestId,
                    "reason": type(exc).__name__,
                },
                ensure_ascii=False,
            )
        )
        raise


class IpGeoLookup:
    """Own an app's expiring telemetry cache and remote work on its event loop."""

    def __init__(self) -> None:
        self.cache: dict[str, IpGeoCacheEntry] = {}
        self.inFlight: dict[str, asyncio.Task[tuple[str, str]]] = {}

    def sweepCache(self, nowMs: int, maxEntries: int) -> None:
        """Expire stale entries and evict earliest expiry first, breaking ties by IP."""
        expiredKeys = [key for key, entry in self.cache.items() if entry.expiresAtMs <= nowMs]
        for key in expiredKeys:
            del self.cache[key]
        overflow = len(self.cache) - maxEntries
        if overflow > 0:
            evictionKeys = sorted(self.cache, key=lambda key: (self.cache[key].expiresAtMs, key))
            for key in evictionKeys[:overflow]:
                del self.cache[key]

    async def close(self) -> None:
        """Cancel shielded lookups left after access log tasks drain and release cached IPs."""
        taskList = tuple(self.inFlight.values())
        for task in taskList:
            task.cancel()
        if taskList:
            await asyncio.gather(*taskList, return_exceptions=True)
            self.inFlight.clear()
        self.cache.clear()

    async def fetchAndCache(self, ipValue: str, requestId: str | None, maxEntries: int) -> tuple[str, str]:
        """Publish successful remote results before releasing the single-flight slot."""
        try:
            geoJson = await getIpGeoFromRemote(ipValue, requestId=requestId)
            if not geoJson:
                return ("PUBLIC_IP", "IP_GEO_MISS")
            location = buildLocationText(geoJson)
            ttlSec = getIpGeoCacheTtlSec()
            nowMs = int(time.time() * 1000)
            self.cache[ipValue] = IpGeoCacheEntry(location, nowMs + ttlSec * 1000)
            self.sweepCache(nowMs, maxEntries)
            return (location, "IP_GEO_REMOTE")
        except Exception as exc:
            logger.warning(json.dumps({
                "event": "ip_geo.enrichment_failed",
                "requestId": requestId,
                "errorType": type(exc).__name__,
            }))
            return ("PUBLIC_IP", "IP_GEO_FAIL")
        finally:
            del self.inFlight[ipValue]

    async def resolveIpLocation(self, clientIp: str | None, requestId: str | None = None) -> tuple[str | None, str | None]:
        """Classify local IPs directly and coalesce concurrent misses for the same public IP."""
        ipValue = normalizeIp(clientIp)
        if not ipValue:
            return (None, None)
        localLocTxt, localSource = classifyIpLocal(ipValue)
        if localLocTxt != "PUBLIC_IP":
            return (localLocTxt, localSource)
        if not getIpGeoEnabled():
            return ("PUBLIC_IP", "IP_PUBLIC")

        maxEntries = getIpGeoCacheMaxEntries()
        self.sweepCache(int(time.time() * 1000), maxEntries)
        cached = self.cache.get(ipValue)
        if cached:
            return (cached.location, "IP_GEO_REMOTE")
        remoteTask = self.inFlight.get(ipValue)
        if remoteTask is None:
            remoteTask = asyncio.create_task(self.fetchAndCache(ipValue, requestId, maxEntries))
            self.inFlight[ipValue] = remoteTask
        return await asyncio.shield(remoteTask)


async def writeUserAccessLog(
    *,
    ipGeoLookup: IpGeoLookup,
    username: Optional[str],
    requestId: Optional[str],
    method: Optional[str],
    path: Optional[str],
    statusCode: int,
    latencyMs: int,
    sqlCount: int,
    clientIp: Optional[str],
    dbName: Optional[str] = None,
) -> None:
    """
    설명: 인증 사용자 접근 로그를 T_USER_LOG에 저장
    처리 규칙: 기본 접근 로그를 먼저 저장하고, 위치 정보는 성공한 기본 행에 best-effort로 보강
    실패 동작: INSERT/위치 보강 실패는 warning 로그만 남기고 요청 흐름에는 예외를 전파하지 않음
    부작용: T_USER_LOG 테이블에 접근 로그 레코드를 적재
    갱신일: 2026-02-22
    """
    userId = (username or "").strip()
    if not userId:
        return

    targetDbName = (dbName or "").strip() or DB.getPrimaryDbName()
    db = DB.getManager(targetDbName)
    if not db:
        return

    bindValues = {
        "logId": uuid.uuid4().hex,
        "userId": userId,
        "reqId": (requestId or "").strip() or None,
        "reqMthd": (method or "").strip() or "UNKNOWN",
        "reqPath": (path or "").strip() or "/",
        "resCd": int(statusCode),
        "latencyMs": max(0, int(latencyMs)),
        "sqlCnt": max(0, int(sqlCount)),
        "clientIp": (clientIp or "").strip() or None,
        "ipLocTxt": None,
        "ipLocSrc": None,
    }
    try:
        await db.executeQuery("common.userAccessLogInsert", bindValues)
    except Exception as e:
        logger.warning(
            json.dumps(
                {
                    "event": "db.user_log.insert.failed",
                    "dbName": targetDbName,
                    "requestId": requestId,
                    "usernameMasked": maskUserIdentifierForLog(userId),
                    "error": type(e).__name__,
                },
                ensure_ascii=False,
            )
        )
        return

    ipLocTxt, ipLocSrc = await ipGeoLookup.resolveIpLocation(bindValues["clientIp"], requestId=bindValues["reqId"])
    if ipLocTxt is None and ipLocSrc is None:
        return
    try:
        await db.executeQuery(
            "common.userAccessLogLocationUpdate",
            {
                "logId": bindValues["logId"],
                "ipLocTxt": ipLocTxt,
                "ipLocSrc": ipLocSrc,
            },
        )
    except Exception as e:
        logger.warning(
            json.dumps(
                {
                    "event": "db.user_log.location_update.failed",
                    "dbName": targetDbName,
                    "requestId": requestId,
                    "usernameMasked": maskUserIdentifierForLog(userId),
                    "error": type(e).__name__,
                },
                ensure_ascii=False,
            )
        )
