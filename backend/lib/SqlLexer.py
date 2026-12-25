"""
파일명: backend/lib/SqlLexer.py
작성자: LSH
갱신일: 2026-12-25
설명: SQL을 코드·문자열·주석으로 나누어 바인드 이름과 인라인 리터럴을 검사
"""

import json
import re
from typing import Any

from lib.Logger import logger

SQL_STRING_LITERAL_MARKER = "__SQL_STRING_LITERAL__"
SQL_NUMERIC_LITERAL_MARKER = "__SQL_NUMERIC_LITERAL__"
SQL_NUMERIC_LITERAL_PATTERN = re.compile(
    r"""
    (?<![\w$.])
    (?:
        0[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*
        |0[bB][01](?:_?[01])*
        |0[oO][0-7](?:_?[0-7])*
        |(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?
    )
    (?![\w$])
    """,
    re.VERBOSE,
)
SQL_ANALYSIS_STRING_LITERAL_PATTERN = rf"""
(?:
    (?:(?:date|time|timestamp)(?:\s*\(\s*(?:\d+|{SQL_NUMERIC_LITERAL_MARKER})\s*\))?(?:\s+(?:with|without)\s+time\s+zone)?|interval)\s+
)?
{SQL_STRING_LITERAL_MARKER}
"""
SQL_ANALYSIS_LITERAL_PATTERN = rf"(?:[-+]?{SQL_NUMERIC_LITERAL_MARKER}|{SQL_ANALYSIS_STRING_LITERAL_PATTERN})"
SQL_ANALYSIS_LITERAL_OPERAND_PATTERN = rf"""
(?:\(\s*)*
{SQL_ANALYSIS_LITERAL_PATTERN}
(?:\s*\))*
"""
SQL_ANALYSIS_CAST_LITERAL_PREFIX_PATTERN = re.compile(
    rf"""
    \bcast\s*\(\s*
    {SQL_ANALYSIS_LITERAL_OPERAND_PATTERN}
    \s+as\b
    """,
    re.IGNORECASE | re.VERBOSE,
)
UNSAFE_INLINE_LITERAL_PREDICATE_PATTERN = re.compile(
    rf"""
    (?:
        (?:=|<>|!=|<=|>=|<|>|\b(?:not\s+)?like\b)\s*{SQL_ANALYSIS_LITERAL_OPERAND_PATTERN}
        |
        {SQL_ANALYSIS_LITERAL_OPERAND_PATTERN}\s*(?:=|<>|!=|<=|>=|<|>|\b(?:not\s+)?like\b)
        |
        \b(?:not\s+)?in\s*\([^)]*{SQL_ANALYSIS_LITERAL_OPERAND_PATTERN}
        |
        \b(?:not\s+)?between\s+(?:(?:symmetric|asymmetric)\s+)?{SQL_ANALYSIS_LITERAL_OPERAND_PATTERN}
        |
        \b(?:not\s+)?between\s+(?:(?:symmetric|asymmetric)\s+)?(?:(?!\band\b)[\s\S])*?\band\s+{SQL_ANALYSIS_LITERAL_OPERAND_PATTERN}
    )
    """,
    re.IGNORECASE | re.VERBOSE,
)
SQL_PREDICATE_CLAUSE_PATTERN = re.compile(
    r"(?<!:)\b(?:group\s+by|order\s+by|where|having|join|on|limit|offset|fetch|returning|union|intersect|except)\b",
    re.IGNORECASE,
)


def scanSqlSegments(query: str) -> list[tuple[str, str]]:
    """설명: SQL을 code/string/quoted/comment 구간으로 나눔. 이어 붙이면 원문과 같다. 갱신일: 2026-12-25"""
    sql = str(query or "")
    segments: list[tuple[str, str]] = []
    index = 0
    codeStart = 0
    length = len(sql)

    def appendCode(end: int) -> None:
        if end > codeStart:
            segments.append(("code", sql[codeStart:end]))

    while index < length:
        char = sql[index]
        nextChar = sql[index + 1] if index + 1 < length else ""
        isEscapeString = (
            char in {"e", "E"}
            and nextChar == "'"
            and (index == 0 or not (sql[index - 1].isalnum() or sql[index - 1] in {"_", "$"}))
        )
        if char == "'" or isEscapeString:
            appendCode(index)
            start = index
            escapeBackslash = isEscapeString
            index += 2 if isEscapeString else 1
            while index < length:
                current = sql[index]
                if escapeBackslash and current == "\\" and index + 1 < length:
                    index += 2
                    continue
                if current == "'":
                    if index + 1 < length and sql[index + 1] == "'":
                        index += 2
                        continue
                    index += 1
                    break
                index += 1
            segments.append(("string", sql[start:index]))
            codeStart = index
            continue
        if char == "$":
            delimiterMatch = re.match(r"\$(?:[a-zA-Z_][a-zA-Z0-9_]*)?\$", sql[index:])
            if delimiterMatch is not None:
                delimiter = delimiterMatch.group(0)
                contentStart = index + len(delimiter)
                closeIndex = sql.find(delimiter, contentStart)
                if closeIndex >= 0:
                    appendCode(index)
                    end = closeIndex + len(delimiter)
                    segments.append(("string", sql[index:end]))
                    index = end
                    codeStart = index
                    continue
        if char == '"':
            appendCode(index)
            start = index
            index += 1
            while index < length:
                if sql[index] == '"':
                    if index + 1 < length and sql[index + 1] == '"':
                        index += 2
                        continue
                    index += 1
                    break
                index += 1
            segments.append(("quoted", sql[start:index]))
            codeStart = index
            continue
        if char == "-" and nextChar == "-":
            appendCode(index)
            start = index
            index += 2
            while index < length and sql[index] != "\n":
                index += 1
            segments.append(("comment", sql[start:index]))
            codeStart = index
            continue
        if char == "/" and nextChar == "*":
            appendCode(index)
            start = index
            index += 2
            commentDepth = 1
            while index < length and commentDepth > 0:
                current = sql[index]
                following = sql[index + 1] if index + 1 < length else ""
                if current == "/" and following == "*":
                    commentDepth += 1
                    index += 2
                    continue
                if current == "*" and following == "/":
                    commentDepth -= 1
                    index += 2
                    continue
                index += 1
            segments.append(("comment", sql[start:index]))
            codeStart = index
            continue
        index += 1

    appendCode(length)
    return segments


def extractPlaceholders(query: str) -> set[str]:
    """설명: 실행 코드에 있는 :name 바인드 이름. 문자열·주석과 ::jsonb 같은 캐스트는 제외. 갱신일: 2026-12-25"""
    # PostgreSQL 캐스트(::jsonb)와 구분하기 위해 단일 ':'만 파라미터로 본다.
    placeholders: set[str] = set()
    for kind, raw in scanSqlSegments(query):
        if kind == "code":
            placeholders.update(re.findall(r"(?<!:):([a-zA-Z_][a-zA-Z0-9_]*)", raw))
    return placeholders


def escapeLiteralColons(query: str) -> str:
    """
    설명: SQLAlchemy text()가 문자열·주석의 콜론을 바인드로 읽지 않게 이스케이프하고 캐스트 앞의 바인드는 괄호로 분리
    갱신일: 2026-12-25
    """
    return "".join(
        re.sub(r"(?<!:)(:[a-zA-Z_][a-zA-Z0-9_]*)(?=::)", r"(\1)", raw)
        if kind == "code" else re.sub(r":(?=\w)", r"\\:", raw)
        for kind, raw in scanSqlSegments(query)
    )


def hasUnsafeInlineLiteralPredicate(query: str) -> bool:
    """설명: WHERE·HAVING·JOIN ON 조건에 값을 직접 쓴 SQL인지 판별. 갱신일: 2026-12-25"""
    analysisParts: list[str] = []
    for kind, raw in scanSqlSegments(query):
        if kind == "string":
            analysisParts.append(SQL_STRING_LITERAL_MARKER)
        elif kind == "code":
            analysisParts.append(SQL_NUMERIC_LITERAL_PATTERN.sub(SQL_NUMERIC_LITERAL_MARKER, raw))
        else:
            analysisParts.append("".join("\n" if char == "\n" else " " for char in raw))
    analysisSql = "".join(analysisParts)
    if not analysisSql.strip():
        return False
    clauseMatches = list(SQL_PREDICATE_CLAUSE_PATTERN.finditer(analysisSql))
    matchDepths: list[int] = []
    matchIndexByStart = {match.start(): index for index, match in enumerate(clauseMatches)}
    parenthesisDepth = 0
    for charIndex, char in enumerate(analysisSql):
        clauseIndex = matchIndexByStart.get(charIndex)
        if clauseIndex is not None:
            while len(matchDepths) <= clauseIndex:
                matchDepths.append(parenthesisDepth)
        if char == "(":
            parenthesisDepth += 1
        elif char == ")":
            parenthesisDepth = max(0, parenthesisDepth - 1)

    pendingJoinDepths: set[int] = set()
    predicateStarts: list[tuple[int, re.Match[str], int]] = []
    for matchIndex, clauseMatch in enumerate(clauseMatches):
        clauseName = re.sub(r"\s+", " ", clauseMatch.group(0).strip().lower())
        clauseDepth = matchDepths[matchIndex]
        if clauseName == "join":
            pendingJoinDepths.add(clauseDepth)
            continue
        if clauseName == "on":
            if clauseDepth in pendingJoinDepths:
                predicateStarts.append((matchIndex, clauseMatch, clauseDepth))
                pendingJoinDepths.discard(clauseDepth)
            continue
        if clauseName in {"where", "having"}:
            predicateStarts.append((matchIndex, clauseMatch, clauseDepth))
        pendingJoinDepths.discard(clauseDepth)

    for matchIndex, clauseMatch, clauseDepth in predicateStarts:
        regionEnd = len(analysisSql)
        for nextIndex in range(matchIndex + 1, len(clauseMatches)):
            if matchDepths[nextIndex] <= clauseDepth:
                regionEnd = clauseMatches[nextIndex].start()
                break
        predicateRegion = analysisSql[clauseMatch.end() : regionEnd]
        if (
            SQL_ANALYSIS_CAST_LITERAL_PREFIX_PATTERN.search(predicateRegion) is not None
            or UNSAFE_INLINE_LITERAL_PREDICATE_PATTERN.search(predicateRegion) is not None
        ):
            return True
    return False


def _rejectBinds(code: str, message: str, **detail: Any) -> ValueError:
    """설명: 거절 사유를 로그에 남기고 던질 예외를 반환. 바인드 값은 남기지 않는다. 갱신일: 2026-12-25"""
    logger.warning(json.dumps({"event": "db.bind.warn", "msg": message, **detail}, ensure_ascii=False))
    return ValueError(code)


def validateBindParameters(query: str, values: dict[str, Any] | None, *, allowStaticLiteral: bool = False) -> None:
    """
    설명: SQL의 바인드 이름과 전달한 값의 이름이 정확히 같은지 검사
    처리 규칙: 조건절 인라인 리터럴은 쿼리 파일에 등록한 SQL에서만 허용
    실패 동작: 불일치와 치환 오용은 실행 전에 ValueError
    갱신일: 2026-12-25
    """
    placeholders = extractPlaceholders(query)
    provided = set(values or ())
    if not allowStaticLiteral and hasUnsafeInlineLiteralPredicate(query):
        raise _rejectBinds("DB_400_INLINE_LITERAL_UNSAFE", "unsafe inline literal predicate without bind params")
    if provided and not placeholders:
        raise _rejectBinds("DB_400_BIND_REQUIRED", "values provided but no bind placeholders")
    if missing := placeholders - provided:
        raise _rejectBinds("DB_400_PARAM_MISSING", "missing bind params", missing=sorted(missing))
    if extra := provided - placeholders:
        raise _rejectBinds("DB_400_PARAM_UNUSED", "unused bind params", unused=sorted(extra))
