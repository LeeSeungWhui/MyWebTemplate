"""
파일명: backend/lib/SqlLog.py
작성자: LSH
갱신일: 2026-12-25
설명: 실행한 SQL을 민감값을 가린 한 줄 JSON 로그로 기록
"""

import json
import os
import re
from typing import Any

from lib.Logger import logger
from lib.SqlLexer import SQL_NUMERIC_LITERAL_PATTERN, scanSqlSegments

SENSITIVE_SQL_PARAM_NAME_PATTERN = re.compile(
    r"(pass(word)?|pwd|secret|token|refresh|access|auth|cookie|session|ciphertext|csrf|email|eml|client_?ip|response|idempotency|phone|mobile|tel|ssn|rrn|card|account|acct|bank)",
    re.IGNORECASE,
)
EMAIL_LITERAL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
JWT_LITERAL_PATTERN = re.compile(r"^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$")
LOG_TOKEN_PATTERN = re.compile(
    rf"(?<!:):(?P<param>[a-zA-Z_][a-zA-Z0-9_]*)|(?P<number>{SQL_NUMERIC_LITERAL_PATTERN.pattern})",
    re.VERBOSE,
)


def normalizeQueryForLog(query: str) -> str:
    """설명: 빈 줄과 연속 공백, 끝의 세미콜론을 정리한 로그용 SQL. 갱신일: 2026-12-25"""
    rawLines = str(query or "").splitlines()
    lines: list[str] = []
    for rawLine in rawLines:
        line = re.sub(r"\s+", " ", rawLine).strip()
        if not line:
            continue
        lines.append(line)
    return "\n".join(lines).rstrip(";")


def truncateLogText(text: str, maxLength: int = 1200) -> str:
    """설명: 지나치게 긴 SQL 로그를 잘라 표시. 갱신일: 2026-12-25"""
    if len(text) <= maxLength:
        return text
    return f"{text[:maxLength]} …(truncated)"


def shouldRevealSqlLiteralValues() -> bool:
    """설명: SQL_LOG_LITERAL_VALUES=true|1|yes|on일 때만 민감하지 않은 값을 그대로 기록. 갱신일: 2026-12-25"""
    raw = str(os.getenv("SQL_LOG_LITERAL_VALUES", "")).strip().lower()
    return raw in {"1", "true", "yes", "on"}


def isSensitiveSqlParamName(paramName: str | None) -> bool:
    """설명: 바인드 이름만으로 민감정보일 가능성이 있는지 판별. 갱신일: 2026-12-25"""
    name = str(paramName or "").strip()
    if not name:
        return False
    return SENSITIVE_SQL_PARAM_NAME_PATTERN.search(name) is not None


def isSensitiveSqlStringValue(rawValue: str) -> bool:
    """설명: 값 자체가 Bearer·JWT·이메일인지 판별. 갱신일: 2026-12-25"""
    value = str(rawValue or "").strip()
    if not value:
        return False
    lowered = value.lower()
    if lowered.startswith("bearer "):
        return True
    if JWT_LITERAL_PATTERN.fullmatch(value) and len(value) >= 24:
        return True
    if EMAIL_LITERAL_PATTERN.fullmatch(value):
        return True
    return False


def shouldMaskSqlParamForLog(paramName: str | None, value: Any) -> bool:
    """설명: 이름이나 값 중 하나라도 민감하면 True. 갱신일: 2026-12-25"""
    if isSensitiveSqlParamName(paramName):
        return True
    if isinstance(value, str) and isSensitiveSqlStringValue(value):
        return True
    return False


def sanitizeSqlLogValue(value: Any) -> Any:
    """설명: dict·list 안의 민감한 이름과 값을 재귀적으로 가림. 갱신일: 2026-12-25"""
    if isinstance(value, str):
        return "***" if isSensitiveSqlStringValue(value) else value
    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for key, nested in value.items():
            keyText = str(key)
            if shouldMaskSqlParamForLog(keyText, nested):
                sanitized[keyText] = "***"
            else:
                sanitized[keyText] = sanitizeSqlLogValue(nested)
        return sanitized
    if isinstance(value, list):
        return [sanitizeSqlLogValue(item) for item in value]
    if isinstance(value, tuple):
        return tuple(sanitizeSqlLogValue(item) for item in value)
    return value


def toSqlLiteralForLog(value: Any, revealLiteral: bool, paramName: str | None = None) -> str:
    """설명: 바인드 값을 마스킹 정책이 적용된 로그용 SQL 리터럴로 변환. 갱신일: 2026-12-25"""
    if value is None:
        return "NULL"
    if shouldMaskSqlParamForLog(paramName, value):
        return "'***'"
    safeValue = sanitizeSqlLogValue(value)
    if not revealLiteral:
        if isinstance(safeValue, (int, float)) and not isinstance(safeValue, bool):
            return "?"
        if isinstance(safeValue, bool):
            return "?"
        return "'***'"
    if isinstance(safeValue, bool):
        return "TRUE" if safeValue else "FALSE"
    if isinstance(safeValue, (int, float)) and not isinstance(safeValue, bool):
        return str(safeValue)
    if isinstance(safeValue, (dict, list)):
        text = json.dumps(safeValue, ensure_ascii=False).replace("'", "''")
        return f"'{text}'"
    if isinstance(safeValue, (bytes, bytearray, memoryview)):
        return "'<binary>'"
    text = str(safeValue).replace("'", "''")
    return f"'{text}'"


def decodeSqlStringSegment(rawLiteral: str) -> str:
    """설명: 민감도 판정을 위해 단일·escape·dollar 문자열 리터럴의 내용만 복원. 갱신일: 2026-12-25"""
    raw = str(rawLiteral or "")
    delimiterMatch = re.match(r"\$(?:[a-zA-Z_][a-zA-Z0-9_]*)?\$", raw)
    if delimiterMatch is not None:
        delimiter = delimiterMatch.group(0)
        if raw.endswith(delimiter) and len(raw) >= len(delimiter) * 2:
            return raw[len(delimiter) : -len(delimiter)]
        return raw[len(delimiter) :]

    isEscapeString = len(raw) >= 2 and raw[0] in {"e", "E"} and raw[1] == "'"
    start = 2 if isEscapeString else 1
    end = len(raw) - 1 if raw.endswith("'") else len(raw)
    content = raw[start:end]
    decoded: list[str] = []
    index = 0
    while index < len(content):
        if isEscapeString and content[index] == "\\" and index + 1 < len(content):
            decoded.append(content[index + 1])
            index += 2
            continue
        if content[index] == "'" and index + 1 < len(content) and content[index + 1] == "'":
            decoded.append("'")
            index += 2
            continue
        decoded.append(content[index])
        index += 1
    return "".join(decoded)


def renderQueryForLog(normalizedQuery: str, values: dict[str, Any] | None, revealLiteral: bool) -> str:
    """설명: 바인드와 정적 리터럴을 마스킹 정책에 맞게 채운 로그용 SQL. 갱신일: 2026-12-25"""
    params = values or {}
    rendered: list[str] = []
    for kind, raw in scanSqlSegments(normalizedQuery):
        if kind == "string":
            literalValue = decodeSqlStringSegment(raw)
            if revealLiteral and not isSensitiveSqlStringValue(literalValue):
                rendered.append(raw)
            else:
                rendered.append("'***'")
            continue
        if kind != "code":
            rendered.append(raw)
            continue

        lastEnd = 0
        for match in LOG_TOKEN_PATTERN.finditer(raw):
            rendered.append(raw[lastEnd : match.start()])
            key = match.group("param")
            if key is not None:
                token = match.group(0)
                if key in params:
                    rendered.append(toSqlLiteralForLog(params.get(key), revealLiteral, paramName=key))
                else:
                    rendered.append(token)
            else:
                rendered.append(match.group(0) if revealLiteral else "?")
            lastEnd = match.end()
        rendered.append(raw[lastEnd:])
    return "".join(rendered)


def logQuery(op: str, query: str, values: dict[str, Any] | None = None, queryName: str | None = None) -> None:
    """설명: 쿼리 이름과 렌더링한 SQL을 db.query 이벤트로 기록. 갱신일: 2026-12-25"""
    normalized = normalizeQueryForLog(query)
    revealLiteral = shouldRevealSqlLiteralValues()
    rendered = renderQueryForLog(normalized, values, revealLiteral)
    payload: dict[str, Any] = {
        "event": "db.query",
        "sqlRendered": truncateLogText(rendered),
    }
    payload["queryName"] = queryName or op
    logger.info(json.dumps(payload, ensure_ascii=False))
