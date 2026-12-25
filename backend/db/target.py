"""
파일명: backend/db/target.py
작성자: LSH
갱신일: 2026-12-25
설명: 서버·마이그레이션·시드가 연결 전에 쓰는 DB 대상 검사와 URL 구성
"""

import re
from configparser import SectionProxy

from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

from lib.Config import ensureAllowedDatabaseTarget


def configuredDatabaseUrl(section: SectionProxy) -> URL:
    """설명: 설정 구역 하나를 검사해 접속 URL로 변환. 계정 정보는 URL 문자열로 이어 붙이지 않는다. 갱신일: 2026-12-25"""
    dbType = section.get("type", "").strip().lower()
    database = section.get("database", "").strip()
    driver = ensureAllowedDatabaseTarget(dbType, database)
    if any(delimiter in database for delimiter in "/?#%"):
        raise RuntimeError("Database target must be a plain database name.")
    return URL.create(
        driver,
        username=section.get("user"),
        password=section.get("password"),
        host=section.get("host", "").strip().strip("[]") or "localhost",
        port=section.getint("port", fallback=5432),
        database=database,
    )


def explicitDatabaseUrl(rawUrl: str | URL) -> URL:
    """설명: Alembic에 직접 넘긴 URL을 검사. 검사한 DB 이름을 덮어쓸 수 있는 쿼리 옵션은 거부. 갱신일: 2026-12-25"""
    try:
        url = make_url(rawUrl)
    except (ArgumentError, ValueError):
        raise RuntimeError("Invalid Alembic database URL.") from None
    if url.query:
        raise RuntimeError(
            "Alembic database URLs must not contain driver query options."
        )
    return url.set(drivername=ensureAllowedDatabaseTarget(url.get_backend_name(), url.database))


def quotePostgresqlRole(role: str | None) -> str:
    """설명: DDL에 넣을 역할 이름을 검사해 큰따옴표로 감쌈. 영문자·숫자·밑줄 63자를 벗어나면 ValueError. 갱신일: 2026-12-25"""
    if (
        not role
        or len(role) > 63
        or re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", role) is None
    ):
        raise ValueError("Invalid PostgreSQL role identifier.")
    return f'"{role}"'
