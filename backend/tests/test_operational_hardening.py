import asyncio
import json
import os
import subprocess
import sys
from configparser import ConfigParser
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from lib.ServiceError import ServiceError


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def assertDefaultSecurityHeaders(response):
    assert response.headers.get("X-Content-Type-Options") == "nosniff"
    assert response.headers.get("Referrer-Policy") == "same-origin"
    assert response.headers.get("Permissions-Policy") == (
        "accelerometer=(), camera=(), geolocation=(), gyroscope=(), "
        "magnetometer=(), microphone=(), payment=(), usb=()"
    )
    assert response.headers.get("X-Frame-Options") == "DENY"


def testShutdownCleanupContinuesAfterResourceFailures(monkeypatch):
    import server

    events = []

    class FakeManager:
        async def disconnect(self):
            events.append("disconnect")
            raise RuntimeError("disconnect failed")

    class FakeWatcher:
        def close(self):
            events.append("watcher:close")
            raise RuntimeError("close failed")

    monkeypatch.setattr(server.DB, "primaryManager", FakeManager())
    monkeypatch.setattr(server, "queryWatcher", FakeWatcher())

    asyncio.run(server.onShutdown())

    assert events == ["disconnect", "watcher:close"]
    assert server.DB.getManager() is None and server.queryWatcher is None


@pytest.mark.parametrize("appEnv", ["dev", "test", "prod", None, "unknown"])
@pytest.mark.parametrize(("dbType", "database", "reason"), [
    ("postgresql", "live", "Non-test database target"),
    ("sqlite", "live_test", "Unsupported database target type"),
])
def testLifespanRejectsForbiddenTargetBeforeAnyConnection(monkeypatch, appEnv, dbType, database, reason):
    import server

    if appEnv is None:
        monkeypatch.delenv("APP_ENV", raising=False)
    else:
        monkeypatch.setenv("APP_ENV", appEnv)
    monkeypatch.delenv("MYWEB_ALLOW_NON_TEST_DB", raising=False)
    config = ConfigParser()
    config["DATABASE"] = {"type": dbType, "database": database}
    monkeypatch.setattr(server, "getConfig", lambda: config)
    monkeypatch.setattr(server, "DatabaseManager", lambda *args, **kwargs: pytest.fail("startup opened a forbidden DB"))
    with pytest.raises(RuntimeError, match=reason):
        with TestClient(server.app):
            pytest.fail("the lifespan unexpectedly started")


def testUnspecifiedBackendConfigRejectsDefaultTargetBeforeConnection(monkeypatch, tmp_path):
    import server
    from lib import Config

    monkeypatch.delenv("BACKEND_CONFIG", raising=False)
    monkeypatch.delenv("MYWEB_ALLOW_NON_TEST_DB", raising=False)
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setattr(Config, "configCache", None)
    monkeypatch.setattr(Config, "configCachePath", None)
    (tmp_path / "config.ini").write_text(
        "[DATABASE]\ntype = postgresql\ndatabase = mywebtemplate\n"
        "[AUTH]\nsecret_key = fixture-only\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(Config, "backendDir", lambda: str(tmp_path))

    def unexpectedDb(*args):
        pytest.fail("startup attempted to initialize the default DB")

    monkeypatch.setattr(server, "DatabaseManager", unexpectedDb)
    with pytest.raises(RuntimeError, match="Non-test database target"):
        with TestClient(server.app):
            pytest.fail("the lifespan unexpectedly started")


@pytest.mark.parametrize("failStartup", [False, True])
def testLifespanCleansUpOnShutdownAndStartupFailure(monkeypatch, failStartup):
    import server

    events = []

    class DbFixture:
        def __init__(self, dbUrl, **_options):
            pass

        async def connect(self):
            events.append("connect")

        async def fetchOneQuery(self, queryName):
            assert queryName == "common.ping"
            events.append("ping")

        async def disconnect(self):
            events.append("disconnect")

    class WatcherFixture:
        def __init__(self, queryDir, debounceMs):
            pass

        def start(self):
            events.append("watch")

        def close(self):
            events.append("unwatch")

    def configureMail(*args, **kwargs):
        if failStartup:
            raise ValueError("fixture rejected")

    monkeypatch.delenv("MAINTENANCE_MODE", raising=False)
    monkeypatch.setattr(server, "DatabaseManager", DbFixture)
    monkeypatch.setattr(server, "QueryWatcher", WatcherFixture)
    monkeypatch.setitem(server.getConfig()["DATABASE"], "query_watch", "true")
    monkeypatch.setattr(server, "configurePasswordResetMail", configureMail)

    if failStartup:
        with pytest.raises(RuntimeError, match="invalid PASSWORD_RESET configuration"):
            with TestClient(server.app):
                pytest.fail("startup failure unexpectedly allowed the app to serve")
        assert events == ["connect", "watch", "disconnect", "unwatch"]
    else:
        with TestClient(server.app) as client:
            assert client.get("/healthz").status_code == 200
            assert client.get("/readyz").status_code == 200
            assert events == ["connect", "watch", "ping"]
        assert events == ["connect", "watch", "ping", "disconnect", "unwatch"]


def testInvalidRefreshGraceSettingFailsStartup(monkeypatch):
    import server

    config = ConfigParser()
    config.read_dict({
        "AUTH": {"refresh_grace_ms": "invalid"},
        "DATABASE": {
            "type": "postgresql", "database": "grace_test",
            "host": "127.0.0.1", "query_watch": "false",
        },
    })
    monkeypatch.setattr(server, "getConfig", lambda: config)
    monkeypatch.setattr(server.DatabaseManager, "connect", AsyncMock(return_value=None))
    with pytest.raises(ValueError, match="AUTH refresh_grace_ms"):
        with TestClient(server.app):
            pytest.fail("startup accepted an invalid refresh grace setting")


def testInvalidCorsCredentialsSettingFailsAppConstruction():
    script = """
from lib.Config import getConfig

getConfig()["CORS"]["allow_credentials"] = "invalid"
try:
    import server
except ValueError as error:
    if "CORS allow_credentials" not in str(error):
        raise
else:
    raise SystemExit("app accepted invalid CORS credentials setting")
"""
    result = subprocess.run(
        [sys.executable, "-c", script],
        cwd=baseDir,
        env={**os.environ, "BACKEND_CONFIG": "config.test.ini"},
        capture_output=True,
        timeout=10,
    )
    assert result.returncode == 0


def testLifespanDrainsAccessLogBeforeCancellingLookupAndDisconnecting(monkeypatch):
    import server
    from lib import Middleware, UserAccessLog

    events = []

    async def exercise():
        started = asyncio.Event()

        async def blockedRemote(*args, **kwargs):
            started.set()
            try:
                await asyncio.Future()
            finally:
                events.append("lookup_cancelled")

        async def accessWriter(*, ipGeoLookup, clientIp, **kwargs):
            try:
                await ipGeoLookup.resolveIpLocation(clientIp)
            finally:
                events.append("access_log_drained")

        class ManagerFixture:
            def __init__(self, dbUrl, **_options):
                pass

            async def connect(self):
                pass

            async def disconnect(self):
                assert not Middleware._pendingAccessLogTasks
                assert not server.app.state.ipGeoLookup.inFlight
                events.append("db_disconnected")

        async def drainWithoutDelay():
            await Middleware.drainUserAccessLogTasks(timeout=0)

        monkeypatch.setattr(server, "DatabaseManager", ManagerFixture)
        monkeypatch.setattr(server, "drainUserAccessLogTasks", drainWithoutDelay)
        monkeypatch.setattr(Middleware, "writeUserAccessLog", accessWriter)
        monkeypatch.setattr(UserAccessLog, "getIpGeoEnabled", lambda: True)
        monkeypatch.setattr(UserAccessLog, "getIpGeoFromRemote", blockedRemote)
        async with server.lifespan(server.app):
            lookup = server.app.state.ipGeoLookup
            assert Middleware.scheduleUserAccessLog(
                lookup, username="fixture", requestId="fixture", method="GET", path="/",
                statusCode=200, latencyMs=0, sqlCount=0, clientIp="8.8.8.8",
            )
            await asyncio.wait_for(started.wait(), timeout=1)
            remoteTask, = lookup.inFlight.values()

        assert remoteTask.cancelled()
        assert events == ["access_log_drained", "lookup_cancelled", "db_disconnected"]

    asyncio.run(exercise())


@pytest.mark.parametrize(
    ("appEnv", "env", "runtime", "expectedCode"),
    [
        ("prod", None, "TEST", 404),
        ("test", "prod", "TEST", 404),
        ("dev", None, "PROD", 404),
        (None, None, "", 404),
        ("unrecognized", None, "TEST", 404),
        (None, None, "TEST", 200),
        ("dev", None, "", 200),
    ],
)
def testApiDocsExposure(appEnv, env, runtime, expectedCode):
    # Import in a fresh process: the FastAPI routes are fixed at app construction.
    procEnv = {**os.environ, "BACKEND_CONFIG": "config.test.ini"}
    for name, value in (("APP_ENV", appEnv), ("ENV", env)):
        if value is None:
            procEnv.pop(name, None)
        else:
            procEnv[name] = value
    script = """
import json
import sys
from fastapi.testclient import TestClient
from lib.Config import getConfig

getConfig()["SERVER"]["runtime"] = sys.argv[1]
from server import app

# Only exercise HTTP routing here (no lifespan or database connection).
client = TestClient(app)
print(json.dumps([client.get(path).status_code for path in (
    "/docs", "/redoc", "/openapi.json",
)]))
"""
    result = subprocess.run(
        [sys.executable, "-c", script, runtime],
        cwd=baseDir,
        env=procEnv,
        capture_output=True,
        text=True,
        timeout=10,
    )
    assert result.returncode == 0, "docs routing subprocess failed"
    assert json.loads(result.stdout.splitlines()[-1]) == [expectedCode] * 3


def testOperationalSecurityHeadersOnHealthz():
    from server import app

    with TestClient(app) as client:
        response = client.get("/healthz")

    assert response.status_code == 200
    assert response.headers.get("Cache-Control") == "no-store"
    assertDefaultSecurityHeaders(response)


def testOperationalSecurityHeadersOnValidationError(monkeypatch):
    from lib.Auth import getCurrentUser
    from server import app

    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: SimpleNamespace(username="fixture"))
    with TestClient(app) as client:
        response = client.get("/api/v1/dashboard?page=oops")

    assert response.status_code == 422
    assert response.headers.get("Cache-Control") == "no-store"
    requestId = response.headers.get("X-Request-Id")
    assert requestId
    assert response.json()["requestId"] == requestId
    assertDefaultSecurityHeaders(response)


def testOperationalReadyzErrorKeepsLocaleAndRequestId(monkeypatch):
    from server import app

    monkeypatch.setenv("MAINTENANCE_MODE", "true")
    with TestClient(app) as client:
        response = client.get("/readyz", headers={"Accept-Language": "ko-KR"})

    body = response.json()
    assert response.status_code == 503
    assert response.headers.get("Cache-Control") == "no-store"
    assert body["code"] == "OBS_503_NOT_READY"
    assert body["message"] == "준비되지 않았습니다"
    assert body["requestId"] == response.headers["X-Request-Id"]
    assertDefaultSecurityHeaders(response)


def testOperationalSecurityHeadersOnUnhandledError(monkeypatch):
    from server import app
    from lib import Middleware as middleware

    testPath = "/__test__/operational/security-error"
    logMessages = []

    def captureLog(message):
        try:
            logMessages.append(json.loads(message))
        except Exception:
            pass

    monkeypatch.setattr(middleware.logger, "info", captureLog)
    monkeypatch.setattr(middleware.logger, "exception", captureLog)

    if not any(getattr(route, "path", None) == testPath for route in app.routes):
        @app.get(testPath, include_in_schema=False)
        def operationalSecurityErrorRoute():
            raise RuntimeError("boom")

    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get(testPath)

    assert response.status_code == 500
    assert response.headers.get("Cache-Control") == "no-store"
    requestId = response.headers.get("X-Request-Id")
    assert requestId
    assert response.json()["requestId"] == requestId
    accessLogs = [item for item in logMessages if item.get("msg") == "access"]
    exceptionLogs = [item for item in logMessages if item.get("msg") == "unhandled_exception"]
    assert len(accessLogs) == 1
    assert accessLogs[0]["status"] == 500
    assert accessLogs[0]["requestId"] == requestId
    assert len(exceptionLogs) == 1
    assert exceptionLogs[0]["requestId"] == requestId
    assertDefaultSecurityHeaders(response)


def testUnauthorizedServiceErrorCarriesSecurityAndAuthHeaders():
    from server import app

    testPath = "/__test__/operational/unauthorized"

    if not any(getattr(route, "path", None) == testPath for route in app.routes):
        @app.get(testPath, include_in_schema=False)
        def unauthorizedRoute():
            raise ServiceError("AUTH_401_UNAUTHORIZED")

    with TestClient(app) as client:
        response = client.get(testPath)

    assert response.status_code == 401
    assert response.headers.get("WWW-Authenticate") == "Bearer"
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.json()["code"] == "AUTH_401_UNAUTHORIZED"
    assert response.json()["message"] == "인증이 필요합니다"
    requestId = response.headers.get("X-Request-Id")
    assert requestId
    assert response.json()["requestId"] == requestId
    assertDefaultSecurityHeaders(response)


def testHttpExceptionRedactsUnsafeDetailAndPreservesStatus():
    from server import app

    testPath = "/__test__/operational/unsafe-http-detail"

    if not any(getattr(route, "path", None) == testPath for route in app.routes):
        @app.get(testPath, include_in_schema=False)
        def unsafeHttpDetailRoute():
            raise HTTPException(
                status_code=415,
                detail={
                    "message": ["not-public"],
                    "detail": {"nested": "not-public"},
                    "code": {"internal": "not-public"},
                    "secret": "not-public",
                },
            )

    with TestClient(app) as client:
        response = client.get(testPath)

    body = response.json()
    assert response.status_code == 415
    assert response.headers.get("Cache-Control") == "no-store"
    assert body["message"] == "지원하지 않는 요청 형식입니다"
    assert body["code"] == "HTTP_415"
    assert body["result"] == {"path": testPath}
    assert "not-public" not in response.text
    assert body["requestId"] == response.headers["X-Request-Id"]


def testHttpException404PreservesUnrelatedHeaderAndNoStore():
    from server import app

    testPath = "/__test__/operational/missing-http-resource"

    if not any(getattr(route, "path", None) == testPath for route in app.routes):
        @app.get(testPath, include_in_schema=False)
        def missingHttpResourceRoute():
            raise HTTPException(
                status_code=404,
                detail="missing",
                headers={"X-Test-Context": "preserved"},
            )

    with TestClient(app) as client:
        response = client.get(testPath)

    body = response.json()
    assert response.status_code == 404
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.headers.get("X-Test-Context") == "preserved"
    assert body["code"] == "HTTP_404_NOT_FOUND"
    assert body["result"] == {"path": testPath}
    assert body["requestId"] == response.headers["X-Request-Id"]


def testDbBackendNotRunningOperationalMapping():
    from lib.Database import DatabaseManager

    manager = DatabaseManager("postgresql://demo:demo@127.0.0.1:5432/demo")

    with pytest.raises(ServiceError) as raised:
        asyncio.run(manager.execute("SELECT 1", queryName="operational.test"))

    assert raised.value.code == "DB_503_NOT_READY"
