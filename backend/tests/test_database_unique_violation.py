"""Exercise driver codes, localized errors and cyclic exception chains without a DB."""

import sqlite3

import asyncpg
import pytest
from sqlalchemy.exc import IntegrityError

from lib.Database import isUniqueViolationError


class PgCodeError(Exception):
    pgcode = "23505"


class UniqueViolationError(Exception):
    """An adapter that preserves the driver type name but not the SQLSTATE."""


class SqliteUniqueError(Exception):
    sqlite_errorcode = sqlite3.SQLITE_CONSTRAINT_UNIQUE


class SqlitePrimaryKeyError(Exception):
    sqlite_errorcode = sqlite3.SQLITE_CONSTRAINT_PRIMARYKEY


class SqliteNotNullError(Exception):
    sqlite_errorcode = sqlite3.SQLITE_CONSTRAINT_NOTNULL


@pytest.mark.parametrize(
    ("error", "expected"),
    [
        (asyncpg.UniqueViolationError("중복된 키 값이 고유 제약 조건을 위반함"), True),
        (PgCodeError("고유 제약 조건 위반"), True),
        (UniqueViolationError("고유 제약 조건 위반"), True),
        (Exception(1062, "중복된 키"), True),
        (SqliteUniqueError("고유 제약 조건 위반"), True),
        (SqlitePrimaryKeyError("기본 키 제약 조건 위반"), True),
        (RuntimeError("duplicate key"), True),
        (RuntimeError("duplicate entry"), True),
        (RuntimeError("UNIQUE constraint failed"), True),
        (RuntimeError("violates unique constraint"), True),
        (asyncpg.ForeignKeyViolationError("외래 키 제약 조건 위반"), False),
        (asyncpg.NotNullViolationError("널 값 금지 위반"), False),
        (asyncpg.CheckViolationError("검사 제약 조건 위반"), False),
        (Exception(1048, "duplicate key is the column's display label"), False),
        (SqliteNotNullError("NOT NULL: unique constraint failed is the label"), False),
        (None, False),
    ],
)
def testUniqueViolationUsesDriverCodesBeforeText(error, expected):
    assert isUniqueViolationError(error) is expected


def testUniqueViolationFollowsOrigCauseAndContext():
    driverError = asyncpg.UniqueViolationError("고유 제약 조건 위반")
    adapted = RuntimeError("driver wrapper")
    adapted.__cause__ = driverError
    wrapped = IntegrityError(None, None, adapted)
    outer = RuntimeError("application wrapper")
    outer.__context__ = wrapped
    driverError.__context__ = outer

    assert isUniqueViolationError(outer)


def testUniqueViolationPrefersActualForeignKeyErrorToEchoedSqlAndEarlierDuplicate():
    foreignKey = asyncpg.ForeignKeyViolationError("외래 키 제약 조건 위반")
    wrapped = IntegrityError("SELECT 'duplicate key'", None, foreignKey)
    wrapped.__context__ = asyncpg.UniqueViolationError("이전 요청의 충돌")
    assert not isUniqueViolationError(wrapped)


def testUniqueViolationTerminatesOnCycleWithoutDuplicate():
    outer = RuntimeError("wrapper")
    inner = RuntimeError("unavailable")
    outer.__cause__ = inner
    inner.__context__ = outer
    assert not isUniqueViolationError(outer)


def testAllApplicationConflictHandlersRecognizeWrappedLocalizedDriverError():
    from router.TransactionRouter import isUniqueConstraintViolation
    from service.AuthService import isDuplicateUserConstraintError

    wrapped = IntegrityError(None, None, asyncpg.UniqueViolationError("고유 제약 조건 위반"))
    for handler in (
        isDuplicateUserConstraintError,
        isUniqueConstraintViolation,
    ):
        assert handler(wrapped)
