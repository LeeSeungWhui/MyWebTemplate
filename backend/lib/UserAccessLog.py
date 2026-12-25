"""
파일명: backend/lib/UserAccessLog.py
작성자: LSH
갱신일: 2026-12-25
설명: 인증 사용자의 접근 로그를 T_USER_LOG에 저장하고 IP 위치를 보강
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
    """설명: 위치 조회 결과 하나와 만료 시각. 갱신일: 2026-12-25"""
    location: str
    expiresAtMs: int


def parseBool(rawValue: object, defaultValue: bool = False) -> bool:
    """설명: 1·true·yes·on만 참으로 해석. None은 defaultValue. 갱신일: 2026-12-25"""
    if rawValue is None:
        return defaultValue
    return str(rawValue).strip().lower() in {"1", "true", "yes", "on"}


def parsePositiveInt(rawValue: object, defaultValue: int) -> int:
    """설명: 양의 정수로 해석. 그 밖의 값은 defaultValue. 갱신일: 2026-12-25"""
    try:
        value = int(str(rawValue).strip())
        if value <= 0:
            return defaultValue
        return value
    except ValueError:
        return defaultValue


def parseOptionalPositiveInt(rawValue: object) -> Optional[int]:
    """설명: 양의 정수로 해석. 그 밖의 값은 None. 갱신일: 2026-12-25"""
    try:
        value = int(str(rawValue).strip())
        return value if value > 0 else None
    except ValueError:
        return None


def getIpGeoConfig() -> ConfigParser | None:
    """설명: 위치 조회에 쓸 설정. 읽을 수 없으면 오류 종류만 기록하고 None. 갱신일: 2026-12-25"""
    try:
        return getConfig()
    except (OSError, ConfigError) as exc:
        logger.warning(json.dumps({"event": "ip_geo.config_unavailable", "errorType": type(exc).__name__}))
        return None


def getIpGeoEnabled() -> bool:
    """설명: 외부 IP 위치 조회 사용 여부. 환경변수, [OBSERVABILITY] 순서로 읽고 둘 다 없으면 끔. 갱신일: 2026-12-25"""
    envValue = os.getenv("IP_GEO_ENABLED")
    if envValue is not None:
        return parseBool(envValue, False)
    config = getIpGeoConfig()
    return config is not None and parseBool(config.get("OBSERVABILITY", "ip_geo_enabled", fallback=None))


def getIpGeoTimeoutMs() -> int:
    """
    설명: 외부 위치 조회 제한 시간(ms). 100ms보다 짧게 줄이지 않는다
    처리 규칙: 환경변수, [OBSERVABILITY], [API_POLICY.ipGeoLookup], [API_POLICY] 순서로 처음 찾은 값
    갱신일: 2026-12-25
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
    """설명: 위치 캐시 수명(초). 환경변수, [OBSERVABILITY] 순서로 읽고 잘못된 값은 기본값을 쓴다. 갱신일: 2026-12-25"""
    envValue = os.getenv("IP_GEO_CACHE_TTL_SEC")
    if envValue is not None:
        return parsePositiveInt(envValue, 3600)
    config = getIpGeoConfig()
    if config is not None:
        return parsePositiveInt(config.get("OBSERVABILITY", "ip_geo_cache_ttl_sec", fallback=None), 3600)
    return 3600


def getIpGeoCacheMaxEntries() -> int:
    """설명: 위치 캐시의 최대 항목 수. 환경변수, [OBSERVABILITY] 순서로 처음 찾은 양의 정수이며 없으면 기본값. 갱신일: 2026-12-25"""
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
    """설명: 주소의 공백과 IPv6 대괄호를 제거. 비어 있으면 None. 갱신일: 2026-12-25"""
    rawIp = (clientIp or "").strip()
    if not rawIp:
        return None

    if rawIp.startswith("[") and rawIp.endswith("]"):
        rawIp = rawIp[1:-1]
    return rawIp or None


def classifyIpLocal(ipValue: str) -> tuple[str, str]:
    """
    설명: 외부에 묻지 않고 판별할 수 있는 주소 종류
    반환값: 위치 표시와 판별 근거. 공인 주소는 PUBLIC_IP
    갱신일: 2026-12-25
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
    """설명: 조회 결과를 국가 / 지역 / 도시 순서로 조합. 모두 비어 있으면 PUBLIC_IP. 갱신일: 2026-12-25"""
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
    설명: 공인 IP의 대략적인 위치를 ipwho.is에서 조회
    처리 규칙: 200이 아니거나 success가 false면 None
    실패 동작: 연결과 해석 오류는 주소 없이 종류만 기록하고 그대로 전파
    갱신일: 2026-12-25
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
    """설명: 앱 하나의 위치 캐시와 진행 중인 조회. 같은 이벤트 루프에서만 쓴다. 갱신일: 2026-12-25"""

    def __init__(self) -> None:
        self.cache: dict[str, IpGeoCacheEntry] = {}
        self.inFlight: dict[str, asyncio.Task[tuple[str, str]]] = {}

    def sweepCache(self, nowMs: int, maxEntries: int) -> None:
        """설명: 만료 항목을 지우고, 그래도 상한을 넘으면 먼저 만료될 항목부터 제거. 갱신일: 2026-12-25"""
        expiredKeys = [key for key, entry in self.cache.items() if entry.expiresAtMs <= nowMs]
        for key in expiredKeys:
            del self.cache[key]
        overflow = len(self.cache) - maxEntries
        if overflow > 0:
            evictionKeys = sorted(self.cache, key=lambda key: (self.cache[key].expiresAtMs, key))
            for key in evictionKeys[:overflow]:
                del self.cache[key]

    async def close(self) -> None:
        """설명: 남은 조회를 취소하고 캐시를 비움. 접근 로그 작업이 모두 끝난 뒤에 부른다. 갱신일: 2026-12-25"""
        taskList = tuple(self.inFlight.values())
        for task in taskList:
            task.cancel()
        if taskList:
            await asyncio.gather(*taskList, return_exceptions=True)
            self.inFlight.clear()
        self.cache.clear()

    async def fetchAndCache(self, ipValue: str, requestId: str | None, maxEntries: int) -> tuple[str, str]:
        """설명: 위치를 조회해 캐시에 넣고 진행 중 표시를 해제. 실패는 로그만 남기고 PUBLIC_IP로 본다. 갱신일: 2026-12-25"""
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
        """
        설명: 접근 로그에 남길 위치와 판별 근거
        처리 규칙: 사설 주소는 바로 분류하고, 같은 공인 IP의 동시 조회는 하나로 합친다
        반환값: 주소가 없으면 두 값 모두 None
        갱신일: 2026-12-25
        """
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
) -> None:
    """
    설명: 인증 사용자의 접근 로그를 T_USER_LOG에 먼저 저장하고, 성공한 행에만 IP 위치를 보강
    처리 규칙: PostgreSQL이 저장할 수 없는 경로의 NUL은 %00으로 되돌려 기록을 잃지 않는다
    실패 동작: 저장과 보강 실패는 경고 로그만 남기고 요청에는 전파하지 않는다
    갱신일: 2026-12-25
    """
    userId = (username or "").strip()
    if not userId:
        return

    db = DB.getManager()
    if not db:
        return

    bindValues = {
        "logId": uuid.uuid4().hex,
        "userId": userId,
        "reqId": (requestId or "").strip() or None,
        "reqMethodCd": (method or "").strip() or "UNKNOWN",
        "reqPathTxt": (path or "").replace("\x00", "%00").strip() or "/",
        "resCd": int(statusCode),
        "latencyMsCnt": max(0, int(latencyMs)),
        "sqlCnt": max(0, int(sqlCount)),
        "clientIpTxt": (clientIp or "").strip() or None,
        "ipLocTxt": None,
        "ipLocSrcCd": None,
    }
    try:
        await db.executeQuery("common.userAccessLogInsert", bindValues)
    except Exception as e:
        logger.warning(
            json.dumps(
                {
                    "event": "db.user_log.insert.failed",
                    "requestId": requestId,
                    "usernameMasked": maskUserIdentifierForLog(userId),
                    "error": type(e).__name__,
                },
                ensure_ascii=False,
            )
        )
        return

    ipLocTxt, ipLocSrc = await ipGeoLookup.resolveIpLocation(bindValues["clientIpTxt"], requestId=bindValues["reqId"])
    if ipLocTxt is None and ipLocSrc is None:
        return
    try:
        await db.executeQuery(
            "common.userAccessLogLocationUpdate",
            {
                "logId": bindValues["logId"],
                "ipLocTxt": ipLocTxt,
                "ipLocSrcCd": ipLocSrc,
            },
        )
    except Exception as e:
        logger.warning(
            json.dumps(
                {
                    "event": "db.user_log.location_update.failed",
                    "requestId": requestId,
                    "usernameMasked": maskUserIdentifierForLog(userId),
                    "error": type(e).__name__,
                },
                ensure_ascii=False,
            )
        )
