"""
파일명: backend/lib/QueryRegistry.py
작성자: LSH
갱신일: 2026-12-25
설명: query/*.sql의 `-- name:` 블록을 읽어 이름으로 SQL을 찾는 등록부
"""

import json
import os
import time

from lib.Logger import logger

NAME_MARK = "-- name:"


def parseSqlFile(filePath: str) -> list[tuple[str, str]]:
    """
    설명: SQL 파일 하나를 (이름, SQL) 목록으로 분해
    실패 동작: 빈 이름과 파일 안의 중복 이름은 ValueError
    갱신일: 2026-12-25
    """
    entries: dict[str, str] = {}
    currentName: str | None = None
    buffer: list[str] = []

    def flush() -> None:
        sql = "".join(buffer).strip()
        if currentName is not None and sql:
            entries[currentName] = sql
        buffer.clear()

    with open(filePath, encoding="utf-8") as file:
        for line in file:
            if NAME_MARK not in line:
                buffer.append(line)
                continue
            flush()
            currentName = line.split(NAME_MARK, 1)[1].strip()
            if not currentName:
                raise ValueError(f"empty query name in file: {filePath}")
            if currentName in entries:
                raise ValueError(f"duplicate query name in {filePath}: {currentName}")
    flush()
    return list(entries.items())


def scanSqlQueries(queryDir: str) -> tuple[dict[str, str], dict[str, str], dict[str, set[str]]]:
    """
    설명: 폴더 전체를 읽어 이름별 SQL, 이름별 파일, 파일별 이름을 구성
    실패 동작: 파일 사이의 중복 이름과 해석 오류는 파일을 로그에 남기고 전파
    갱신일: 2026-12-25
    """
    queries: dict[str, str] = {}
    nameToFile: dict[str, str] = {}
    fileToNames: dict[str, set[str]] = {}
    for root, _, files in os.walk(queryDir):
        for fileName in files:
            if not fileName.lower().endswith(".sql"):
                continue
            filePath = os.path.join(root, fileName)
            try:
                pairs = parseSqlFile(filePath)
                for name, sql in pairs:
                    if name in queries:
                        raise ValueError(f"duplicate query key detected: {name} from {filePath}")
                    queries[name] = sql
                    nameToFile[name] = filePath
            except Exception as error:
                logger.error(f"sql.load.error file={filePath} msg={error}")
                raise
            fileToNames[filePath] = {name for name, _ in pairs}
    return queries, nameToFile, fileToNames


class QueryRegistry:
    """설명: 현재 게시된 SQL과 그 출처 파일. 갱신은 항상 세 사전을 함께 교체한다. 갱신일: 2026-12-25"""

    def __init__(self) -> None:
        self.queries: dict[str, str] = {}
        self.nameToFile: dict[str, str] = {}
        self.fileToNames: dict[str, set[str]] = {}

    def setAll(self, queries: dict[str, str], nameToFile: dict[str, str], fileToNames: dict[str, set[str]]) -> None:
        """설명: 새 스냅샷을 게시. 호출자는 넘긴 사전을 더 고치지 않는다. 갱신일: 2026-12-25"""
        self.queries, self.nameToFile, self.fileToNames = queries, nameToFile, fileToNames

    def requireQuery(self, queryName: str) -> str:
        """설명: 이름으로 SQL을 찾음. 없으면 드라이버를 부르기 전에 ValueError. 갱신일: 2026-12-25"""
        query = self.queries.get(queryName)
        if query is None:
            raise ValueError(f"Query not found: {queryName}")
        return query


queryRegistry = QueryRegistry()


def loadQueries(queryDir: str) -> int:
    """
    설명: 폴더를 읽어 등록부 전체를 교체하고 등록한 쿼리 수를 반환
    실패 동작: 없는 폴더는 빈 등록부로 기동하지 않도록 FileNotFoundError
    갱신일: 2026-12-25
    """
    if not os.path.isdir(queryDir):
        raise FileNotFoundError(f"query directory not found: {queryDir}")
    started = time.perf_counter()
    queryRegistry.setAll(*scanSqlQueries(queryDir))
    count = len(queryRegistry.queries)
    logger.info(json.dumps({
        "event": "query.load",
        "file": queryDir,
        "count": count,
        "duration_ms": int((time.perf_counter() - started) * 1000),
    }, ensure_ascii=False))
    return count
