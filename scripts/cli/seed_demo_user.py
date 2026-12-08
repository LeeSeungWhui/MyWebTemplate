#!/usr/bin/env python3
"""
파일명: scripts/cli/seed_demo_user.py
작성자: LSH
갱신일: 2026-04-08
설명: Alembic 스키마 기반 Argon2id 데모 사용자 시드(DML 전용)
"""

from __future__ import annotations

import argparse
import asyncio
import os
import sys
from configparser import ConfigParser
from configparser import Error as ConfigError

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
DEFAULT_DEMO_PASSWORD = "password123"

if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


def resolveQueryDir(config: ConfigParser) -> str:
    """
    설명: config 기준 쿼리 디렉터리 절대경로를 계산
    반환값: SQL query 디렉터리 절대경로
    갱신일: 2026-04-08
    """
    queryDirRaw = (config["DATABASE"].get("query_dir") or "query").strip()
    if os.path.isabs(queryDirRaw):
        return queryDirRaw
    return os.path.join(BACKEND_DIR, queryDirRaw)


async def runSeed(args: argparse.Namespace, config: ConfigParser) -> int:
    """
    설명: Alembic이 제공한 스키마에만 데모 사용자 DML을 실행한다.
    """
    from db.target import configuredDatabaseUrl
    from lib import Database as DB
    from lib.Database import DatabaseManager, loadQueries, setQueryConfig
    from service import AuthService

    dbUrl = configuredDatabaseUrl(config["DATABASE"])
    queryDir = resolveQueryDir(config)
    setQueryConfig(queryDir, False, 150)
    loadQueries()

    dbName = config["DATABASE"].get("name", "main_db")
    DB.setPrimaryDbName(dbName)

    manager = DatabaseManager(dbUrl)
    try:
        await DB.dbManagers.start(dbName, manager)
        result = await AuthService.ensureSeedUser(
            {
                "name": args.name,
                "email": args.email,
                "password": args.password,
                "roleCd": args.role,
            }
        )
    finally:
        await DB.dbManagers.close()

    print(f"seed_demo_user: action={result['action']}")
    return 0


def buildParser() -> argparse.ArgumentParser:
    """
    설명: demo user seed CLI 인자 파서를 생성
    반환값: argparse.ArgumentParser
    갱신일: 2026-04-08
    """
    parser = argparse.ArgumentParser(description="Seed demo user for MyWebTemplate backend")
    parser.add_argument("--email", default="demo@demo.demo")
    parser.add_argument("--name", default="Demo User")
    password = parser.add_mutually_exclusive_group()
    password.add_argument("--password-stdin", action="store_true", help="Read a password line from stdin (overrides env)")
    password.add_argument("--password", help="Legacy argv password (overrides env; prefer stdin or MYWEB_DEMO_PASSWORD)")
    parser.add_argument("--role", default="user")
    return parser


def resolvePassword(args: argparse.Namespace, runtimeMode: str) -> str:
    """Prefer explicit password sources; only known non-production modes allow the built-in password."""
    allowDefault = runtimeMode in {"TEST", "CI", "DEV"}
    if args.password_stdin:
        password = sys.stdin.readline().removesuffix("\n").removesuffix("\r")
    elif args.password is not None:
        password = args.password
    else:
        password = os.getenv("MYWEB_DEMO_PASSWORD")
        if password is None and allowDefault:
            password = DEFAULT_DEMO_PASSWORD
    if not password or (not allowDefault and password == DEFAULT_DEMO_PASSWORD):
        raise ValueError("A non-empty password is required; production also rejects the built-in demo password.")
    return password


def main() -> int:
    """
    설명: CLI 엔트리포인트에서 인자를 파싱하고 비동기 시드 작업을 실행
    반환값: 프로세스 종료코드
    갱신일: 2026-04-08
    """
    parser = buildParser()
    args = parser.parse_args()
    from asyncpg import PostgresError
    from lib.Config import loadConfig, resolveRuntimeMode
    from lib.ServiceError import ServiceError
    from sqlalchemy.exc import SQLAlchemyError

    try:
        configPath = os.getenv("BACKEND_CONFIG")
        if not configPath:
            raise RuntimeError("Set BACKEND_CONFIG before seeding.")
        config = loadConfig(configPath)
        try:
            args.password = resolvePassword(args, resolveRuntimeMode(config))
        except ValueError as exc:
            parser.error(str(exc))

        return asyncio.run(runSeed(args, config))
    except (ConfigError, KeyError, OSError, PostgresError, RuntimeError, ServiceError, SQLAlchemyError, ValueError) as exc:
        print(f"seed_demo_user: failed: {type(exc).__name__}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
