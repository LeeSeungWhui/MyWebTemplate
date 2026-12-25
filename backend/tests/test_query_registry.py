import asyncio
import tempfile
from pathlib import Path

import pytest

from lib.QueryRegistry import loadQueries, queryRegistry, scanSqlQueries
from lib.SqlLexer import validateBindParameters
from lib.SqlLog import renderQueryForLog


def writeSql(path: Path, content: str) -> None:
    path.write_text(content, encoding="utf-8")


def testQueryRegistryParsesNamedBlocks():
    with tempfile.TemporaryDirectory() as tempDir:
        tmpPath = Path(tempDir)
        (tmpPath / "sub").mkdir(parents=True)
        writeSql(
            tmpPath / "member.sql",
            """-- name: member.selectById
SELECT * FROM member WHERE id = :id;

-- name: member.insert
INSERT INTO member(id, name) VALUES(:id, :name);
""",
        )
        writeSql(
            tmpPath / "sub" / "other.sql",
            """-- name: other.ping
SELECT 1;
""",
        )

        queries, _, _ = scanSqlQueries(str(tmpPath))
        assert "member.selectById" in queries
        assert "member.insert" in queries
        assert "other.ping" in queries
        assert ":id" in queries["member.selectById"]


def testQueryRegistryRejectsDuplicateNames():
    with tempfile.TemporaryDirectory() as tempDir:
        tmpPath = Path(tempDir)
        writeSql(
            tmpPath / "a.sql",
            """-- name: dup.name
SELECT 1;
""",
        )
        writeSql(
            tmpPath / "b.sql",
            """-- name: dup.name
SELECT 2;
""",
        )
        raised = False
        try:
            scanSqlQueries(str(tmpPath))
        except Exception:
            raised = True
        assert raised, "duplicate keys should fail-fast"


@pytest.mark.parametrize(("query", "values", "code"), [
    ("SELECT * FROM t WHERE id = :id", {}, "DB_400_PARAM_MISSING"),
    ("SELECT * FROM t WHERE id = :id", {"id": 1, "x": 2}, "DB_400_PARAM_UNUSED"),
    ("SELECT 1", {"id": 1}, "DB_400_BIND_REQUIRED"),
])
def testBindNamesMustMatchExactly(query, values, code):
    with pytest.raises(ValueError, match=code):
        validateBindParameters(query, values)
    validateBindParameters("SELECT * FROM t WHERE a=:a AND b=:b", {"a": 1, "b": 2})


def testInlineLiteralPredicateRequiresBindsForRawSql():
    with pytest.raises(ValueError):
        validateBindParameters(
            "SELECT * FROM T_USER WHERE USER_ID = 'demo@demo.demo'",
            None,
        )

    with pytest.raises(ValueError):
        validateBindParameters(
            "SELECT * FROM T_USER WHERE AUTH_VERSION_CNT IN (1, 2, 3)",
            None,
        )


def testInlineLiteralGuardRejectsDirectNamedStaticSqlAndDoesNotExecute():
    from lib.Database import DatabaseManager

    manager = DatabaseManager("postgresql://ignored:ignored@127.0.0.1:5432/ignored")
    query = "SELECT * FROM T_USER WHERE USER_ID = 'demo@demo.demo'"

    with pytest.raises(ValueError):
        validateBindParameters(query, None)

    calls: list[str] = []

    async def unexpectedRun(**kwargs):
        calls.append(kwargs["operation"])
        raise AssertionError("Driver must not be called")

    manager._run = unexpectedRun

    async def runDirectCalls():
        with pytest.raises(ValueError):
            await manager.execute(query, None, queryName="user.demoLookup")
        with pytest.raises(ValueError):
            await manager.fetchOne(query, None, queryName="user.demoLookup")
        with pytest.raises(ValueError):
            await manager.fetchAll(query, None, queryName="user.demoLookup")

    asyncio.run(runDirectCalls())
    assert calls == []


def testInlineLiteralGuardAllowsSafeRawStatements():
    safeQueries = [
        "SELECT 1",
        "CREATE TABLE IF NOT EXISTS T_TEMP (ID INTEGER PRIMARY KEY)",
        "SAVEPOINT unit_sp",
        "ROLLBACK TO SAVEPOINT unit_sp",
        "RELEASE SAVEPOINT unit_sp",
        "DELETE FROM T_USER",
        "SELECT ROLE_CD, COUNT(*) FROM T_USER GROUP BY ROLE_CD",
    ]

    for query in safeQueries:
        validateBindParameters(query, None)


def testInlineLiteralGuardAllowsRegistrySourcedStaticSql(monkeypatch):
    from lib.Database import DatabaseManager

    manager = DatabaseManager("postgresql://ignored:ignored@127.0.0.1:5432/ignored")
    query = "SELECT * FROM T_USER WHERE USER_ID = 'demo@demo.demo'"
    monkeypatch.setattr(queryRegistry, "queries", {"user.demoLookup": query})

    calls = []

    async def fakeExecute(*, query, values, operation):
        calls.append((operation, query, values))
        return 1

    manager._run = fakeExecute

    result = asyncio.run(manager.executeQuery("user.demoLookup"))

    assert result == 1
    assert calls == [("execute", query, None)]


def testSqlRenderedLiteralMasksSensitiveParams():
    fakeJwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJkZW1vQGRlbW8uZGVtbyJ9.sig1234567890123456789012"
    rendered = renderQueryForLog(
        "SELECT :password AS pw, :email AS eml, :title AS ttl, :refreshToken AS rt",
        {
            "password": "SuperSecret!234",
            "email": "demo@demo.demo",
            "title": "hello world",
            "refreshToken": fakeJwt,
        },
        True,
    )
    assert "SuperSecret!234" not in rendered
    assert "demo@demo.demo" not in rendered
    assert fakeJwt not in rendered
    assert "'hello world'" in rendered
    assert rendered.count("'***'") >= 3


@pytest.mark.parametrize(("queryName", "sensitiveBinds"), [
    ("auth.insertUser", {"passwordHashTxt", "emailTxt"}),
    ("auth.updatePasswordAndAuthVersion", {"passwordHashTxt"}),
    ("auth.updateUserSeed", {"passwordHashTxt", "emailTxt"}),
    ("auth.insertPasswordResetToken", {"tokenHashId"}),
    ("auth.consumePasswordResetToken", {"tokenHashId"}),
    ("auth.claimRefresh", {"tokenJtiId"}),
    ("auth.revokeRefresh", {"tokenJtiId"}),
    ("idempotency.claimEntry", {"idempotencyId"}),
    ("idempotency.completeEntry", {"idempotencyId", "responseJson"}),
    ("common.userAccessLogInsert", {"clientIpTxt"}),
])
def testSensitiveBindsStayMaskedWhenLiteralsAreRevealed(queryName, sensitiveBinds):
    sql = scanSqlQueries(str(Path(__file__).resolve().parents[1] / "query"))[0][queryName]
    rendered = renderQueryForLog(sql, {name: f"plain-{name}" for name in sensitiveBinds}, True)
    assert rendered.count("'***'") == len(sensitiveBinds)
    assert "plain-" not in rendered


def testSqlRenderedLiteralMasksSensitiveNestedPayload():
    rendered = renderQueryForLog(
        "SELECT :payload AS payload",
        {
            "payload": {
                "contactEmail": "owner@example.com",
                "password": "nested-secret",
                "memo": "visible",
            }
        },
        True,
    )
    assert "owner@example.com" not in rendered
    assert "nested-secret" not in rendered
    assert "visible" in rendered
    assert "***" in rendered


def testSqlRenderedLiteralMasksSensitiveNestedListValues():
    fakeJwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJvd25lckBleGFtcGxlLmNvbSJ9.sig1234567890123456789012"
    rendered = renderQueryForLog(
        "SELECT :payload AS payload",
        {
            "payload": ["owner@example.com", "visible-text", fakeJwt]
        },
        True,
    )
    assert "owner@example.com" not in rendered
    assert fakeJwt not in rendered
    assert "visible-text" in rendered
    assert "***" in rendered


def testMissingQueryFolderFailsInsteadOfServingNothing(tmp_path):
    with pytest.raises(FileNotFoundError, match="query directory not found"):
        loadQueries(str(tmp_path / "typo"))
    assert not (tmp_path / "typo").exists()
