"""
파일명: backend/lib/Config.py
작성자: LSH
갱신일: 2026-12-25
설명: INI 구성 로더와 실행 모드·DB 대상·목록 한도 정책
"""

from __future__ import annotations

from configparser import ConfigParser, RawConfigParser
import math
import os
from threading import RLock
from typing import TypedDict

from .Logger import logger
from .Project import LOCAL_CORE_DEV_ORIGIN, runtimeProject


configCache: ConfigParser | None = None
configCachePath: str | None = None
configCacheLock = RLock()


class DatabasePoolSettings(TypedDict):
    """설명: SQLAlchemy 커넥션 풀의 크기와 대기 시간. 갱신일: 2026-12-25"""
    pool_size: int
    max_overflow: int
    pool_timeout: float


def getDatabasePoolSettings(config: ConfigParser, section: str) -> DatabasePoolSettings:
    """
    설명: DB 구역의 커넥션 풀 설정을 읽음. 생략한 값은 SQLAlchemy 기본값
    실패 동작: 범위를 벗어난 값은 구역 이름만 담은 ValueError
    갱신일: 2026-12-25
    """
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
    """설명: OpenAPI 문서에 표시할 공개 서버 주소. 설정한 대표 주소가 없으면 로컬 4001. 갱신일: 2026-12-25"""
    section = config["SERVER"]
    primary = section.get("backendHost") or section.get("base_url") or section.get("host") or ""
    urls = dict.fromkeys(url for candidate in (primary, *section.get("servers", "").split(","))
                        if (url := candidate.strip()))
    return [{"url": url} for url in urls or ("http://localhost:4001",)]


def asyncDatabaseDriver(dbType: str) -> str:
    """설명: PostgreSQL만 허용하고 비동기 드라이버 이름을 반환. 다른 종류는 엔진을 만들기 전에 RuntimeError. 갱신일: 2026-12-25"""
    if not dbType:
        raise RuntimeError("Missing database target type. Set type = postgresql in the database section.")
    if dbType != "postgresql":
        raise RuntimeError("Unsupported database target type. Set type = postgresql in the database section.")
    return "postgresql+asyncpg"


def ensureAllowedDatabaseTarget(dbType: str, database: str | None) -> str:
    """
    설명: 이름이 `_test`로 끝나지 않는 DB는 MYWEB_ALLOW_NON_TEST_DB=1일 때만 허용
    처리 규칙: 기동과 마이그레이션 진입점은 연결을 열기 전에 실제 DB 이름으로 검사
    반환값: 허용한 대상에 쓸 비동기 드라이버 이름
    갱신일: 2026-12-25
    """
    driver = asyncDatabaseDriver(dbType)
    if not database:
        raise RuntimeError("A database target must be configured before connecting.")
    if not database.endswith("_test") and os.getenv("MYWEB_ALLOW_NON_TEST_DB") != "1":
        raise RuntimeError("Non-test database target requires MYWEB_ALLOW_NON_TEST_DB=1.")
    return driver


def resolveRuntimeMode(config: RawConfigParser) -> str:
    """
    설명: APP_ENV, ENV, [SERVER] runtime을 하나의 보안 모드로 확정
    처리 규칙: 모두 비었거나 PROD·모르는 값이 하나라도 있으면 PROD, 아니면 하나라도 DEV일 때 DEV
    갱신일: 2026-12-25
    """
    modes = tuple(mode.strip().upper() for mode in (
        os.getenv("APP_ENV", ""), os.getenv("ENV", ""), config.get("SERVER", "runtime", fallback=""),
    ) if mode.strip())
    if not modes or any(mode not in {"DEV", "TEST", "CI"} for mode in modes):
        return "PROD"
    return "DEV" if "DEV" in modes else modes[0]


def isApiDocsEnabled(config: ConfigParser) -> bool:
    """설명: 운영이 아닌 실행 모드에서만 API 문서를 공개. 갱신일: 2026-12-25"""
    return resolveRuntimeMode(config) != "PROD"


def runtimeConfigChangeError(reason: str) -> RuntimeError:
    """설명: 초기화한 뒤 설정을 바꾸려 할 때 던질 RuntimeError. 문구로 프로세스 재시작을 안내. 갱신일: 2026-12-25"""
    return RuntimeError(
        f"{reason}. Runtime configuration is immutable after initialization; "
        "restart the process to apply configuration changes."
    )


def backendDir() -> str:
    """설명: 작업 디렉터리와 무관한 backend의 절대 경로. 갱신일: 2026-12-25"""
    return os.path.dirname(os.path.dirname(__file__))


def resolvePath(filename: str) -> str:
    """설명: 상대 경로를 backend 기준 절대 경로로 변환. 절대 경로는 그대로 둔다. 갱신일: 2026-12-25"""
    if os.path.isabs(filename):
        return filename
    return os.path.join(backendDir(), filename)


def getQueryDir(config: ConfigParser) -> str:
    """설명: [DATABASE] query_dir의 절대 경로. 상대 경로와 `backend/` 접두사는 backend 기준. 갱신일: 2026-12-25"""
    configured = config.get("DATABASE", "query_dir", fallback="").strip() or "query"
    return os.path.realpath(resolvePath(configured.removeprefix("backend/")))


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

    configPath = resolvePath(filename)
    with open(configPath, "r", encoding="utf-8") as f:
        config.read_file(f)

    publicFields = (
        ("SERVER", "backendHost", "api"), ("CORS", "allow_origins", "web"),
        ("PASSWORD_RESET", "public_origin", "core"),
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


def getConfig(path: str | None = None) -> ConfigParser:
    """
    설명: 최초 설정을 원자적으로 로드한 뒤 프로세스 수명 동안 동일 캐시 반환
    처리 규칙: path 미지정이면 BACKEND_CONFIG 또는 기존 캐시 경로를 우선 사용
    처리 규칙: 최초 로드 이후 경로 변경은 프로세스 재시작 안내와 함께 거부
    부작용: 최초 로드 시 configCache/configCachePath를 원자적으로 갱신
    반환값: 현재 유효한 ConfigParser 인스턴스
    갱신일: 2026-12-25
    """
    global configCache, configCachePath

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
