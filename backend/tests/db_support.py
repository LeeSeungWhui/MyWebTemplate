"""
파일명: backend/tests/db_support.py
작성자: LSH
갱신일: 2026-04-08
설명: PostgreSQL 기반 백엔드 테스트용 설정/쿼리 헬퍼
"""

import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path
from configparser import ConfigParser
from typing import Any

import asyncpg
from fastapi.testclient import TestClient


TEST_DB_MUTATION_APPROVAL_ENV = "MYWEB_TEST_DB_MUTATION_APPROVED"
LOOPBACK_TEST_HOSTS = {"127.0.0.1", "localhost", "::1"}


def loginAs(client: TestClient, username: str, password: str) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/app/login",
        json={"username": username, "password": password, "rememberMe": True},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['result']['accessToken']}"}


def loginAsDemo(client: TestClient) -> dict[str, str]:
    return loginAs(client, "demo@demo.demo", "password123")


def ensureSignup(client: TestClient, *, name: str, email: str, password: str) -> None:
    response = client.post(
        "/api/v1/auth/signup",
        json={"userNm": name, "emailTxt": email, "password": password},
    )
    assert response.status_code in (201, 409)


def readConfig(path: str) -> ConfigParser:
    """
    설명: INI 파일을 UTF-8 기준으로 읽어 ConfigParser로 반환
    반환값: 로딩된 ConfigParser 인스턴스
    갱신일: 2026-04-08
    """
    config = ConfigParser(interpolation=None)
    config.read(path, encoding="utf-8")
    return config


def resolvePgTestSettings(baseDir: str, section: str = "DATABASE") -> tuple[dict[str, Any] | None, str | None]:
    """
    설명: 백엔드 테스트용 PostgreSQL 접속 설정을 config 파일에서 해석
    실패 동작: 설정 누락/불완전 시 (None, 사유) 반환
    반환값: 접속 설정 dict 또는 오류 사유 tuple
    갱신일: 2026-04-08
    """
    configPath = os.path.join(baseDir, "config.test.ini")
    if os.getenv(TEST_DB_MUTATION_APPROVAL_ENV) != "1":
        return None, (
            "postgresql integration tests require explicit DB mutation approval: "
            f"set {TEST_DB_MUTATION_APPROVAL_ENV}=1 only after user approval"
        )
    if Path(configPath).resolve().name != "config.test.ini" or not os.path.isfile(configPath):
        return None, "Dedicated config.test.ini is required."

    config = readConfig(configPath)
    if section not in config:
        return None, f"{section} section missing from config.test.ini"

    dbConfig = config[section]
    if dbConfig.get("type", "").strip().lower() != "postgresql":
        return None, f"{section}.type must be postgresql in config.test.ini"

    host = dbConfig.get("host", "127.0.0.1").strip()
    portRaw = dbConfig.get("port", "5432").strip()
    database = dbConfig.get("database", "").strip()
    user = dbConfig.get("user", "").strip()
    password = dbConfig.get("password", "")
    if not database or not user:
        return None, f"postgresql test config incomplete: {configPath}"
    if host.lower() not in LOOPBACK_TEST_HOSTS:
        return None, f"postgresql test db host must be loopback: {host}"
    if not database.endswith("_test"):
        return None, "postgresql test database must end with '_test'"

    runtime = str(config.get("SERVER", "runtime", fallback="")).strip().upper()
    if runtime != "TEST":
        return None, f"postgresql test config SERVER.runtime must be TEST: {configPath}"

    try:
        port = int(portRaw)
    except ValueError:
        return None, f"invalid postgres port in test config: {configPath}"

    return {
        "configPath": configPath,
        "host": host,
        "port": port,
        "database": database,
        "user": user,
        "password": password,
    }, None


@asynccontextmanager
async def connectPg(settings: dict[str, Any] | None):
    """설명: 테스트 전용 연결 하나를 열고 항상 닫음. 승인된 DB 설정이 없으면 연결하지 않는다. 갱신일: 2026-12-25"""
    assert settings is not None, "approved test database settings are required"
    connection = await asyncpg.connect(
        host=settings["host"],
        port=settings["port"],
        database=settings["database"],
        user=settings["user"],
        password=settings["password"],
        timeout=5,
    )
    try:
        yield connection
    finally:
        await connection.close()

async def executePgAsync(settings: dict[str, Any] | None, sql: str, *args: Any) -> str:
    """
    설명: 단일 SQL 실행 결과 문자열을 비동기로 반환
    부작용: 새 asyncpg 연결을 열고 SQL을 실행한 뒤 즉시 닫는다.
    반환값: asyncpg execute 결과 문자열
    갱신일: 2026-04-08
    """
    async with connectPg(settings) as connection:
        return await connection.execute(sql, *args)


async def fetchRowPgAsync(settings: dict[str, Any] | None, sql: str, *args: Any) -> asyncpg.Record | None:
    """
    설명: 단일 행 조회를 비동기로 실행
    반환값: 조회된 첫 행 또는 None
    갱신일: 2026-04-08
    """
    async with connectPg(settings) as connection:
        return await connection.fetchrow(sql, *args)


async def fetchValPgAsync(settings: dict[str, Any] | None, sql: str, *args: Any) -> Any:
    """
    설명: 단일 스칼라 값 조회를 비동기로 실행
    반환값: 첫 컬럼 값 또는 None
    갱신일: 2026-04-08
    """
    async with connectPg(settings) as connection:
        return await connection.fetchval(sql, *args)


def executePg(settings: dict[str, Any] | None, sql: str, *args: Any) -> str:
    """
    설명: executePgAsync를 동기 테스트 코드에서 바로 호출할 수 있게 래핑
    반환값: asyncpg execute 결과 문자열
    갱신일: 2026-04-08
    """
    return asyncio.run(executePgAsync(settings, sql, *args))


def fetchRowPg(settings: dict[str, Any] | None, sql: str, *args: Any) -> asyncpg.Record | None:
    """
    설명: fetchRowPgAsync를 동기 테스트 코드에서 호출할 수 있게 래핑
    반환값: 조회된 첫 행 또는 None
    갱신일: 2026-04-08
    """
    return asyncio.run(fetchRowPgAsync(settings, sql, *args))


def fetchValPg(settings: dict[str, Any] | None, sql: str, *args: Any) -> Any:
    """
    설명: fetchValPgAsync를 동기 테스트 코드에서 호출할 수 있게 래핑
    반환값: 조회된 첫 컬럼 값 또는 None
    갱신일: 2026-04-08
    """
    return asyncio.run(fetchValPgAsync(settings, sql, *args))
