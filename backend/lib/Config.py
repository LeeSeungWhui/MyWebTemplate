"""
파일명: backend/lib/Config.py
작성자: LSH
갱신일: 2026-12-13
설명: 구성 로더 + server. config 접근 헬퍼
 - loadConfig: backend 기준 상대 경로로 INI 로드
 - get: server.config 노출 값을 간편히 읽기
"""

from __future__ import annotations

from configparser import ConfigParser, RawConfigParser
import ipaddress
import math
import os
from pathlib import Path
from threading import RLock
from typing import TypedDict
from urllib.parse import quote, urlsplit

from .Logger import logger
from .Project import LOCAL_CORE_DEV_ORIGIN, runtimeProject


configCache: ConfigParser | None = None
configCachePath: str | None = None
configCacheLock = RLock()


class DatabasePoolSettings(TypedDict):
    pool_size: int
    max_overflow: int
    pool_timeout: float


def getDatabasePoolSettings(config: ConfigParser, section: str) -> DatabasePoolSettings:
    """Resolve per-database queue pool settings using SQLAlchemy's default sizing."""
    try:
        size = config.getint(section, "pool_size", fallback=5)
        overflow = config.getint(section, "max_overflow", fallback=10)
        timeout = config.getfloat(section, "pool_timeout", fallback=30.0)
    except ValueError:
        raise ValueError(f"Invalid {section} database pool settings.") from None
    if size < 1 or overflow < 0 or not math.isfinite(timeout) or timeout < 0:
        raise ValueError(f"Invalid {section} database pool settings.")
    return {"pool_size": size, "max_overflow": overflow, "pool_timeout": timeout}


def effectiveListSize(config: ConfigParser, requested: int, *, section: str = "API_POLICY", maximum: int = 50) -> int:
    """설명: 양수 요청 크기와 전체 절대 한도, API별 최대 크기 중 최솟값 적용. 갱신일: 2026-12-13"""
    try:
        absolute = config.getint("API_POLICY", "absolute_list_size_cap", fallback=500)
    except ValueError:
        absolute = 500
    policy = section if config.has_option(section, "list_size_max") else "API_POLICY"
    try:
        configured = config.getint(policy, "list_size_max", fallback=50)
    except ValueError:
        configured = 50
    return max(1, min(requested, absolute, configured, maximum))


def getOpenApiServers(config: ConfigParser) -> list[dict[str, str]]:
    """Use the configured public backend URL and any additional advertised servers."""
    section = config["SERVER"]
    primary = section.get("backendHost") or section.get("base_url") or section.get("host") or ""
    urls = dict.fromkeys(url for candidate in (primary, *section.get("servers", "").split(","))
                        if (url := candidate.strip()))
    return [{"url": url} for url in urls or ("http://localhost:4001",)]


def isTestRuntime(config: RawConfigParser | None = None) -> bool:
    """SQLite requires explicit APP_ENV=test and no conflicting runtime source."""
    if os.getenv("APP_ENV", "").strip().upper() != "TEST":
        return False
    if config is None:
        config = getConfig() if configCache is not None or os.getenv("BACKEND_CONFIG") else ConfigParser()
    return resolveRuntimeMode(config) == "TEST"


def asyncDatabaseDriver(dbType: str, config: RawConfigParser | None = None) -> str:
    """Reject unsupported dialects before creating an engine or loading a driver."""
    if dbType == "postgresql":
        return "postgresql+asyncpg"
    if not dbType:
        raise RuntimeError("Missing database target type. Set type = postgresql in the database section.")
    if dbType == "sqlite":
        if isTestRuntime(config):
            return "sqlite+aiosqlite"
        raise RuntimeError("Unsupported database target type. SQLite requires APP_ENV=test and a test runtime.")
    raise RuntimeError("Unsupported database target type. Set type = postgresql in the database section.")


def ensureAllowedDatabaseTarget(dbType: str, database: str | None, config: RawConfigParser | None = None) -> str:
    """Refuse network DB names or SQLite file stems not ending in `_test` before opening a connection.

    Startup and migration entrypoints must pass the actual target, not its configured alias.
    SQLite `:memory:` is isolated by construction.
    """
    driver = asyncDatabaseDriver(dbType, config)
    if not database:
        raise RuntimeError("A database target must be configured before connecting.")
    if dbType == "sqlite":
        if database == ":memory:":
            return driver
        dbName = Path(database).resolve().stem
    else:
        dbName = database
    if not dbName.endswith("_test") and os.getenv("MYWEB_ALLOW_NON_TEST_DB") != "1":
        raise RuntimeError("Non-test database target requires MYWEB_ALLOW_NON_TEST_DB=1.")
    return driver


def encodeDsnUserInfo(value: object) -> str:
    """
    설명: DB URL 계정 정보를 파서가 복원할 수 있게 인코딩
    처리 규칙: None 입력은 빈 문자열로 처리하고 공백도 percent-encode
    반환값: SQLAlchemy URL 파서와 호환되는 계정 정보 문자열
    갱신일: 2026-12-08
    """
    if value is None:
        return ""
    return quote(str(value), safe="")


def buildNetworkDbUrl(
    scheme: str,
    host: str,
    port: str,
    database: str,
    user: str,
    password: str,
) -> str:
    """
    설명: PostgreSQL 접속에 사용하는 DSN 문자열 조합 유틸(계정 정보 URL 인코딩 포함)
    처리 규칙: 사용자명/비밀번호는 encodeDsnUserInfo로 선인코딩해 특수문자 충돌을 방지
    반환값: SQLAlchemy가 해석할 접속 URL 문자열
    갱신일: 2026-02-24
    """
    safeUser = encodeDsnUserInfo(user)
    safePassword = encodeDsnUserInfo(password)
    safeHost = normalizeNetworkDbHost(host)
    return f"{scheme}://{safeUser}:{safePassword}@{safeHost}:{port}/{database}"


def normalizeNetworkDbHost(host: object) -> str:
    """
    설명: 네트워크 DB host 문자열을 DSN 규격에 맞게 정규화
    처리 규칙: IPv6 literal 입력은 RFC 3986 규칙에 맞춰 대괄호([])를 감싸서 반환
    반환값: DSN host 구간에 안전하게 삽입 가능한 host 문자열
    갱신일: 2026-03-02
    """
    rawHost = str(host or "").strip()
    if not rawHost:
        return "localhost"
    if rawHost.startswith("[") and rawHost.endswith("]"):
        return rawHost
    try:
        ip = ipaddress.ip_address(rawHost)
        if ip.version == 6:
            return f"[{rawHost}]"
    except ValueError:
        pass
    return rawHost


def getDatabaseTargets(config: ConfigParser) -> dict[str, str]:
    """Validate every configured target before startup creates a manager or connects."""
    backendPath = Path(backendDir())
    dbTargets: dict[str, str] = {}
    for section in config.sections():
        if not section.startswith("DATABASE") or section == "DATABASE_MIGRATOR":
            continue
        dbConfig = config[section]
        dbName = dbConfig.get("name", section.lower())
        dbType = dbConfig.get("type", "").strip().lower()
        database = dbConfig.get("database", "").strip()
        if dbType == "sqlite":
            if database != ":memory:":
                if not database:
                    raise RuntimeError("A SQLite database file must be configured before connecting.")
                database = str((backendPath / database).resolve())
                if any(delimiter in database for delimiter in "?#%"):
                    raise RuntimeError("SQLite database file must be a plain path.")
            ensureAllowedDatabaseTarget(dbType, database, config)
            dbTargets[dbName] = f"sqlite:///{database}"
        else:
            ensureAllowedDatabaseTarget(dbType, database, config)
            dbUrl = buildNetworkDbUrl(
                scheme="postgresql",
                host=dbConfig.get("host", "localhost"),
                port=str(dbConfig.getint("port", 5432)),
                database=database,
                user=dbConfig.get("user", ""),
                password=dbConfig.get("password", ""),
            )
            urlParts = urlsplit(dbUrl)
            if urlParts.path != f"/{database}" or any(char in database for char in "/?#%"):
                raise RuntimeError("Network database target must be a plain database name.")
            dbTargets[dbName] = dbUrl
    return dbTargets


def resolveRuntimeMode(config: RawConfigParser) -> str:
    """Resolve one security mode; PROD, unknown, and DEV veto test-only allowances."""
    modes = tuple(mode.strip().upper() for mode in (
        os.getenv("APP_ENV", ""), os.getenv("ENV", ""), config.get("SERVER", "runtime", fallback=""),
    ) if mode.strip())
    if not modes or any(mode not in {"DEV", "TEST", "CI"} for mode in modes):
        return "PROD"
    return "DEV" if "DEV" in modes else modes[0]


def isApiDocsEnabled(config: ConfigParser) -> bool:
    """Expose API docs only in a known non-production mode."""
    return resolveRuntimeMode(config) != "PROD"


def configureAuth(config: ConfigParser) -> None:
    """Initialize the same JWT contract in both public and private processes."""
    from lib.Auth import AuthConfig, isStrongAuthSecret, parseAuthExpireSeconds, resolveAuthRuntimePolicy

    authConfig = config["AUTH"]
    runtime = resolveRuntimeMode(config)

    # Refresh 토큰 회전 직후 경합(동시 탭/네트워크 재시도)을 완화하기 위한 유예 시간(ms)
    try:
        refreshGraceMs = authConfig.getint("refresh_grace_ms", 10_000)
    except ValueError:
        raise ValueError("Invalid AUTH refresh_grace_ms setting.") from None
    secretKey = authConfig.get("secret_key", "")
    tokenEnable = authConfig.getboolean("token_enable", True)
    allowWeakAuthSecretRequested = str(os.getenv("ALLOW_WEAK_AUTH_SECRET", "")).strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }
    try:
        runtime, strictSecretValidation = resolveAuthRuntimePolicy(
            runtime=runtime,
            tokenEnable=tokenEnable,
            allowWeakAuthSecret=allowWeakAuthSecretRequested,
        )
        accessExpireMinutes = parseAuthExpireSeconds(
            authConfig.getint("token_expire", 3600),
            tokenType="access",
        )
        refreshExpireMinutes = parseAuthExpireSeconds(
            authConfig.getint("refresh_expire", 3600 * 24 * 7),
            tokenType="refresh",
        )
    except (TypeError, ValueError) as error:
        raise RuntimeError(f"invalid AUTH configuration: {error}") from error

    if strictSecretValidation and not isStrongAuthSecret(secretKey):
        raise RuntimeError(
            "AUTH secret_key is too weak. Use 32+ chars strong random secret and restart."
        )
    if tokenEnable and not strictSecretValidation and not isStrongAuthSecret(secretKey):
        logger.warning(
            "weak AUTH secret_key allowed for TEST/CI runtime only."
        )
    AuthConfig.initConfig(
        secretKey=secretKey,
        accessExpireMinutes=accessExpireMinutes,
        refreshExpireMinutes=refreshExpireMinutes,
        refreshGraceMs=refreshGraceMs,
        tokenEnable=tokenEnable,
        accessCookie=authConfig.get("access_cookie", "access_token"),
        refreshCookie=authConfig.get("refresh_cookie", "refresh_token"),
        strictSecretValidation=strictSecretValidation,
        runtime=runtime,
        allowWeakAuthSecret=allowWeakAuthSecretRequested,
    )


def runtimeConfigChangeError(reason: str) -> RuntimeError:
    """설명: 런타임 설정 변경 거부 예외 생성 반환값: 프로세스 재시작 안내 RuntimeError. 갱신일: 2026-07-11"""
    return RuntimeError(
        f"{reason}. Runtime configuration is immutable after initialization; "
        "restart the process to apply configuration changes."
    )


def backendDir() -> str:
    """
    설명: 현재 모듈(__file__) 기준으로 계산한 backend 루트 절대 경로
    처리 규칙: 입력값을 검증하고 실패 시 예외/기본값 경로로 수렴
    갱신일: 2026-02-24
    """
    return os.path.dirname(os.path.dirname(__file__))


def resolvePath(filename: str) -> str:
    """설명: 설정 파일 경로를 backend 기준 절대 경로로 해석 반환값: 절대 경로 문자열. 갱신일: 2026-02-24"""
    if os.path.isabs(filename):
        return filename
    return os.path.join(backendDir(), filename)


def get(section: str, key: str, default: str | None = None) -> str:
    """설명: 지정 섹션/키 값 조회 반환값: 존재하는 설정값 또는 기본값. 갱신일: 2025-11-12"""
    conf = getConfig()
    sec = conf[section]
    return sec.get(key, default) if default is not None else sec[key]


def getAuth(key: str, default: str | None = None) -> str:
    """설명: AUTH 섹션 키 조회 반환값: AUTH 섹션의 설정값 또는 기본값. 갱신일: 2025-11-12"""
    return get("AUTH", key, default)


def loadConfig(filename: str) -> ConfigParser:
    """
    설명: backend 상대 경로 또는 절대 경로에서 읽은 설정의 @project.* 공개 주소를 제자리에서 치환
    처리 규칙: PROD는 live, 그 외에는 local을 사용하며 로컬 web에는 개발 서버 주소도 포함
    실패 동작: 잘못된 참조 또는 공개 프로젝트 설정은 ValueError 발생
    반환값: 주소 치환이 끝난 ConfigParser 인스턴스
    갱신일: 2026-12-13
    """
    logger.info("config load start")

    config = ConfigParser(interpolation=None)

    # 설정 파일 경로는 backend 기준으로 계산한다.
    configPath = resolvePath(filename)
    with open(configPath, "r", encoding="utf-8") as f:
        config.read_file(f)

    publicFields = (
        ("SERVER", "backendHost", "api"), ("SERVER", "frontendHost", "web"),
        ("CORS", "allow_origins", "web"), ("PASSWORD_RESET", "public_origin", "core"),
    )
    origins = None
    for section, field, key in publicFields:
        configured = config.get(section, field, fallback="")
        if "@project." not in configured:
            continue
        if configured != f"@project.{key}":
            raise ValueError(f"Invalid project reference in [{section}] {field}; expected @project.{key}.")
        if origins is None:
            live = resolveRuntimeMode(config) == "PROD"
            projectObj = runtimeProject()
            origins = (projectObj["live"] if live else projectObj["local"]).copy()
            origins["web"] = origins["core"] if live else LOCAL_CORE_DEV_ORIGIN + "," + origins["core"]
        config[section][field] = origins[key]

    logger.info("config load done")
    return config


def getConfig(path: str | None = None, forceReload: bool = False) -> ConfigParser:
    """
    설명: 최초 설정을 원자적으로 로드한 뒤 프로세스 수명 동안 동일 캐시 반환
    처리 규칙: path 미지정이면 BACKEND_CONFIG 또는 기존 캐시 경로를 우선 사용
    처리 규칙: forceReload와 최초 로드 이후 경로 변경은 프로세스 재시작 안내와 함께 거부
    부작용: 최초 로드 시 configCache/configCachePath를 원자적으로 갱신
    반환값: 현재 유효한 ConfigParser 인스턴스
    갱신일: 2026-07-11
    """
    global configCache, configCachePath

    if forceReload:
        raise runtimeConfigChangeError("Runtime configuration reload is disabled")

    with configCacheLock:
        if path is None:
            path = os.getenv("BACKEND_CONFIG", configCachePath or "config.ini")

        resolved = resolvePath(path)
        if configCache is not None:
            if configCachePath != resolved:
                raise runtimeConfigChangeError(
                    f"Runtime configuration path change is disabled ({configCachePath} -> {resolved})"
                )
            return configCache

        loadedConfig = loadConfig(resolved)
        configCache = loadedConfig
        configCachePath = resolved
        return loadedConfig


def reloadConfig() -> ConfigParser:
    """설명: 런타임 재로딩을 거부하고 프로세스 재시작을 안내. 갱신일: 2026-07-11"""
    raise runtimeConfigChangeError("Runtime configuration reload is disabled")
