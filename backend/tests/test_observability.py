import asyncio
import os
import sys
from configparser import ConfigParser

import pytest
from fastapi.testclient import TestClient

from conftest import pgTestSettings
from db_support import fetchRowPg, loginAsDemo


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)

def testHealthzOk():
    from server import app

    with TestClient(app) as client:
        response = client.get("/healthz")
        assert response.status_code == 200
        assert response.headers.get("Cache-Control") == "no-store"
        assert response.headers.get("X-Request-Id")

        data = response.json()
        assert data["status"] is True
        assert data["result"]["ok"] is True
        assert data["requestId"]


def testReadyzOk():
    from server import app

    with TestClient(app) as client:
        response = client.get("/readyz")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] is True
        assert "ok" in data["result"]


def testRequestIdPropagation():
    from server import app

    with TestClient(app) as client:
        requestId = "123e4567-e89b-42d3-a456-426614174000"
        response = client.get("/healthz", headers={"X-Request-Id": requestId})
        assert response.status_code == 200
        assert response.headers.get("X-Request-Id") == requestId
        assert response.json()["requestId"] == requestId




def testAccessLogIncludesAuthenticatedUsername(caplog):
    from server import app

    with TestClient(app) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert loginResponse.status_code == 200

        token = loginResponse.json()["result"]["accessToken"]
        assert token
        caplog.clear()

        response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 200

        seen = False
        for rec in caplog.records:
            msg = rec.message
            if (
                '"msg": "access"' in msg
                and '"path": "/api/v1/auth/me"' in msg
                and '"is_authenticated": true' in msg
                and '"usernameMasked": "de**@demo.demo"' in msg
            ):
                seen = True
                break
        assert seen


def testUserAccessLogPersistsToDb():
    from server import app

    with TestClient(app) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert loginResponse.status_code == 200
        accessToken = loginResponse.json()["result"]["accessToken"]
        assert accessToken

        meResponse = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {accessToken}"})
        assert meResponse.status_code == 200

    row = fetchRowPg(
        pgTestSettings,
        """
        SELECT USER_ID, REQ_PATH_TXT, RES_CD
          FROM T_USER_LOG
         WHERE USER_ID = $1
           AND REQ_PATH_TXT = $2
         ORDER BY INSERT_DT DESC
         LIMIT 1
        """,
        "demo@demo.demo",
        "/api/v1/auth/me",
    )

    assert row is not None
    assert row[0] == "demo@demo.demo"
    assert row[1] == "/api/v1/auth/me"
    assert int(row[2]) == 200


def testUserAccessLogPersistsPathWithNul():
    """PostgreSQL text cannot hold NUL, so an unescaped path would silently lose the audit row."""
    from server import app

    with TestClient(app) as client:
        login = client.post("/api/v1/auth/app/login", json={"username": "demo@demo.demo", "password": "password123"})
        headers = {"Authorization": f"Bearer {login.json()['result']['accessToken']}"}
        response = client.post("/api/v1/task/1%00/delete", headers=headers)
        assert response.status_code == 422

    row = fetchRowPg(
        pgTestSettings,
        "SELECT RES_CD FROM T_USER_LOG WHERE USER_ID = $1 AND REQ_PATH_TXT = $2",
        "demo@demo.demo",
        "/api/v1/task/1%00/delete",
    )
    assert row is not None and row[0] == 422


def testUserAccessLogIgnoresForwardedIpWhenProxyHeadersUntrusted(monkeypatch):
    from server import app

    monkeypatch.delenv("MYWEB_TRUST_LOOPBACK_PROXY", raising=False)

    with TestClient(app) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert loginResponse.status_code == 200
        accessToken = loginResponse.json()["result"]["accessToken"]
        assert accessToken

        meResponse = client.get(
            "/api/v1/auth/me",
            headers={
                "Authorization": f"Bearer {accessToken}",
                "X-Forwarded-For": "10.23.45.67",
            },
        )
        assert meResponse.status_code == 200

    row = fetchRowPg(
        pgTestSettings,
        """
        SELECT CLIENT_IP_TXT
          FROM T_USER_LOG
         WHERE USER_ID = $1
           AND REQ_PATH_TXT = $2
         ORDER BY INSERT_DT DESC
         LIMIT 1
        """,
        "demo@demo.demo",
        "/api/v1/auth/me",
    )

    assert row is not None
    assert row[0] != "10.23.45.67"


def testUserAccessLogStoresIpLocationForPrivateRange(monkeypatch):
    from server import app

    monkeypatch.setenv("MYWEB_TRUST_LOOPBACK_PROXY", "1")

    with TestClient(app, client=("127.0.0.1", 50000)) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert loginResponse.status_code == 200
        accessToken = loginResponse.json()["result"]["accessToken"]
        assert accessToken

        meResponse = client.get(
            "/api/v1/auth/me",
            headers={
                "Authorization": f"Bearer {accessToken}",
                "X-Forwarded-For": "10.23.45.67",
            },
        )
        assert meResponse.status_code == 200

    row = fetchRowPg(
        pgTestSettings,
        """
        SELECT CLIENT_IP_TXT, IP_LOC_TXT, IP_LOC_SRC_CD
          FROM T_USER_LOG
         WHERE USER_ID = $1
           AND REQ_PATH_TXT = $2
           AND CLIENT_IP_TXT = $3
         ORDER BY INSERT_DT DESC
         LIMIT 1
        """,
        "demo@demo.demo",
        "/api/v1/auth/me",
        "10.23.45.67",
    )

    assert row is not None
    assert row[0] == "10.23.45.67"
    assert row[1] == "PRIVATE_NET"
    assert row[2] == "IP_LOCAL"


def testReadyzMaintenance(monkeypatch):
    from server import app
    monkeypatch.setenv("MAINTENANCE_MODE", "true")

    with TestClient(app) as client:
        response = client.get("/readyz")
        assert response.status_code == 503
        data = response.json()
        assert data["status"] is False
        assert data["code"] == "OBS_503_NOT_READY"
        assert data["result"]["ok"] is False


def testReadyzFail503(monkeypatch):
    import server

    class FailingMgr:
        def __init__(self, dbUrl, **_options):
            pass

        async def connect(self):
            pass

        async def disconnect(self):
            pass

        async def fetchOneQuery(self, queryName):
            raise RuntimeError("db down")

    monkeypatch.setattr(server, "DatabaseManager", FailingMgr)
    with TestClient(server.app) as client:
        response = client.get("/readyz")
        assert response.status_code == 503
        j = response.json()
        assert j["status"] is False
        assert j["result"]["ok"] is False
        assert j["result"]["db"] == "down"


def testReadyzWithoutManagerReturns503(monkeypatch):
    from service import CommonService
    from server import app

    monkeypatch.setattr(CommonService.DB, "getManager", lambda: None)
    with TestClient(app) as client:
        response = client.get("/readyz")
        assert response.status_code == 503
        j = response.json()
        assert j["status"] is False
        assert j["result"]["ok"] is False
        assert j["result"]["db"] == "down"


class ReadyzManagerFixture:
    def __init__(self, dbUrl, **_options):
        self.lastQueryName = None

    async def connect(self):
        pass

    async def disconnect(self):
        pass

    async def fetchOneQuery(self, queryName):
        self.lastQueryName = queryName


class SlowReadyzManagerFixture(ReadyzManagerFixture):
    async def fetchOneQuery(self, queryName):
        self.lastQueryName = queryName
        await asyncio.Future()


@pytest.mark.backend_db_free
def testReadyzTimeout(monkeypatch):
    import server

    monkeypatch.delenv("MAINTENANCE_MODE", raising=False)
    monkeypatch.setenv("READYZ_TIMEOUT_MS", "50")
    monkeypatch.setattr(server, "DatabaseManager", SlowReadyzManagerFixture)

    with TestClient(server.app) as client:
        response = client.get("/readyz")
        assert response.status_code == 503
        assert response.json()["result"]["db"] == "down"
        assert response.json()["result"]["dbTimeoutMs"] == 50


@pytest.mark.backend_db_free
def testReadyzTimeoutInvalidValueFallback(monkeypatch):
    import server

    monkeypatch.delenv("MAINTENANCE_MODE", raising=False)
    monkeypatch.setenv("READYZ_TIMEOUT_MS", "abc")
    monkeypatch.setattr(server, "DatabaseManager", SlowReadyzManagerFixture)

    with TestClient(server.app) as client:
        response = client.get("/readyz")
        assert response.status_code == 503
        payload = response.json()
        assert payload["result"]["db"] == "down"
        assert payload["result"]["dbTimeoutMs"] == 300


def testGlobalExceptionHandlerAddsNoStoreFor500(monkeypatch):
    from server import app
    from service import ProfileService

    async def raiseUnexpectedError(user):
        raise RuntimeError("boom")

    monkeypatch.setattr(ProfileService, "getMyProfile", raiseUnexpectedError)

    with TestClient(app, raise_server_exceptions=False) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert loginResponse.status_code == 200
        accessToken = loginResponse.json()["result"]["accessToken"]
        assert accessToken

        response = client.get(
            "/api/v1/profile/me",
            headers={"Authorization": f"Bearer {accessToken}"},
        )
        assert response.status_code == 500
        assert response.headers.get("Cache-Control") == "no-store"
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "HTTP_500_INTERNAL"


def testValidationExceptionHandlerAddsNoStoreFor422():
    from server import app

    with TestClient(app) as client:
        response = client.get("/api/v1/task?page=not-a-number", headers=loginAsDemo(client))
        assert response.status_code == 422
        assert response.headers.get("Cache-Control") == "no-store"
        payload = response.json()
        assert payload["status"] is False
        assert payload["code"] == "VALID_422_REQUEST"


@pytest.mark.backend_db_free
def testReadyzSkipsThePingWithoutTheStateKey(monkeypatch):
    import server

    mgr = ReadyzManagerFixture("postgresql://")
    monkeypatch.delenv("MAINTENANCE_MODE", raising=False)
    monkeypatch.delenv("MYWEB_STATE_TAG_SECRET", raising=False)
    monkeypatch.setattr(server, "DatabaseManager", lambda _url, **_options: mgr)

    with TestClient(server.app) as client:
        response = client.get("/readyz")
        assert response.status_code == 503
        assert response.json()["result"]["db"] == "skipped"
        assert mgr.lastQueryName is None


def testLoggingShape(caplog):
    from server import app
    with TestClient(app) as client:
        caplog.clear()
        response = client.get("/healthz")
        assert response.status_code == 200
        seen = False
        for rec in caplog.records:
            msg = rec.message
            if (
                '"requestId"' in msg
                and '"latency_ms"' in msg
                and '"path"' in msg
                and '"sql_count"' in msg
            ):
                seen = True
                break
        assert seen


def testSqlCountWarnLogging(caplog, monkeypatch):
    import lib.Middleware as middlewareModule
    monkeypatch.setattr(middlewareModule, "getSqlWarnThreshold", lambda: 1)
    monkeypatch.setattr(middlewareModule, "getSqlCount", lambda: 3)

    from server import app
    with TestClient(app) as client:
        caplog.clear()
        response = client.get("/healthz")
        assert response.status_code == 200

    seen = False
    for rec in caplog.records:
        if '"msg": "sql_count_high"' in rec.message and '"sql_count": 3' in rec.message:
            seen = True
            break
    assert seen


def testSqlWarnThresholdEnvPriority(monkeypatch):
    import lib.Middleware as middlewareModule

    config = ConfigParser()
    config["SERVER"] = {"sql_warn_threshold": "7"}
    monkeypatch.setattr(middlewareModule, "getConfig", lambda: config)
    monkeypatch.setenv("SQL_WARN_THRESHOLD", "11")
    assert middlewareModule.getSqlWarnThreshold() == 11


def testSqlWarnThresholdConfigFallback(monkeypatch):
    import lib.Middleware as middlewareModule

    config = ConfigParser()
    config["SERVER"] = {"sql_warn_threshold": "9"}
    monkeypatch.setattr(middlewareModule, "getConfig", lambda: config)
    monkeypatch.delenv("SQL_WARN_THRESHOLD", raising=False)
    assert middlewareModule.getSqlWarnThreshold() == 9


def testSqlWarnThresholdDefaultFallback(monkeypatch):
    import lib.Middleware as middlewareModule

    config = ConfigParser()
    config["SERVER"] = {"sql_warn_threshold": "invalid"}
    monkeypatch.setattr(middlewareModule, "getConfig", lambda: config)
    monkeypatch.setenv("SQL_WARN_THRESHOLD", "-1")
    assert middlewareModule.getSqlWarnThreshold() == 30
