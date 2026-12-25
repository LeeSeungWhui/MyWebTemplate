import os
import sys
import asyncio
from fastapi.testclient import TestClient

from conftest import pgTestSettings
from db_support import fetchRowPg


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def loginAsDemo(client):
    response = client.post(
        "/api/v1/auth/app/login",
        json={"username": "demo@demo.demo", "password": "password123", "rememberMe": True},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['result']['accessToken']}"}


def testProfileLookupDoesNotRunSchemaDdl(monkeypatch):
    from service import ProfileService

    class FakeDb:
        async def fetchOneQuery(self, queryName, params):
            assert queryName == "profile.me"
            assert params == {"userId": "demo@demo.demo"}
            return {
                "userId": "demo@demo.demo",
                "userNm": "Demo User",
                "emailTxt": "demo@demo.demo",
                "roleCd": "user",
                "emailNotifyYn": True,
                "smsNotifyYn": False,
                "pushNotifyYn": True,
            }

        async def executeQuery(self, queryName, params=None):
            raise AssertionError(f"profile lookup must not run DDL or write query: {queryName}")

    class User:
        username = "demo@demo.demo"

    monkeypatch.setattr(ProfileService.DB, "getManager", lambda: FakeDb())

    result = asyncio.run(ProfileService.getMyProfile(User()))

    assert result["userId"] == "demo@demo.demo"
    assert result["emailNotifyYn"] is True
    assert result["smsNotifyYn"] is False
    assert result["pushNotifyYn"] is True


def testProfileMeGetAndUpdateFlow():
    from server import app

    with TestClient(app) as client:
        headers = loginAsDemo(client)

        getResponse = client.get("/api/v1/profile/me", headers=headers)
        assert getResponse.status_code == 200
        getBody = getResponse.json()
        assert getBody["status"] is True
        assert getBody["result"]["userId"] == "demo@demo.demo"

        updateResponse = client.post(
            "/api/v1/profile/me/update",
            json={
                "userNm": "Demo Profile",
                "emailNotifyYn": True,
                "smsNotifyYn": False,
                "pushNotifyYn": True,
            },
            headers=headers,
        )
        assert updateResponse.status_code == 200
        updateBody = updateResponse.json()
        assert updateBody["status"] is True
        assert updateBody["result"]["userNm"] == "Demo Profile"
        assert updateBody["result"]["emailNotifyYn"] is True
        assert updateBody["result"]["pushNotifyYn"] is True

        emailOnlyResponse = client.post(
            "/api/v1/profile/me/update",
            json={"emailNotifyYn": False},
            headers=headers,
        )
        assert emailOnlyResponse.status_code == 200
        assert emailOnlyResponse.json()["result"]["emailNotifyYn"] is False
        assert emailOnlyResponse.json()["result"]["pushNotifyYn"] is True

        smsOnlyResponse = client.post(
            "/api/v1/profile/me/update",
            json={"smsNotifyYn": True},
            headers=headers,
        )
        assert smsOnlyResponse.status_code == 200
        assert smsOnlyResponse.json()["result"]["emailNotifyYn"] is False
        assert smsOnlyResponse.json()["result"]["smsNotifyYn"] is True
        assert smsOnlyResponse.json()["result"]["pushNotifyYn"] is True

        refetchResponse = client.get("/api/v1/profile/me", headers=headers)
        assert refetchResponse.status_code == 200
        refetchResult = refetchResponse.json()["result"]
        assert refetchResult["userNm"] == "Demo Profile"
        assert refetchResult["emailNotifyYn"] is False
        assert refetchResult["smsNotifyYn"] is True
        assert refetchResult["pushNotifyYn"] is True

        dbRow = fetchRowPg(
            pgTestSettings,
            """
            SELECT USER_NM, EMAIL_NOTIFY_YN, SMS_NOTIFY_YN, PUSH_NOTIFY_YN
              FROM T_USER
             WHERE USER_ID = $1
            """,
            "demo@demo.demo",
        )
        assert dbRow is not None
        assert dbRow["user_nm"] == "Demo Profile"
        assert dbRow["email_notify_yn"] is False
        assert dbRow["sms_notify_yn"] is True
        assert dbRow["push_notify_yn"] is True


def testProfileNotifyPersistsAcrossClientLifecycle():
    from server import app

    with TestClient(app) as client:
        headers = loginAsDemo(client)
        updateResponse = client.post(
            "/api/v1/profile/me/update",
            json={"emailNotifyYn": True, "smsNotifyYn": True, "pushNotifyYn": False},
            headers=headers,
        )
        assert updateResponse.status_code == 200

    with TestClient(app) as client:
        headers = loginAsDemo(client)
        refetchResponse = client.get("/api/v1/profile/me", headers=headers)
        assert refetchResponse.status_code == 200
        refetchResult = refetchResponse.json()["result"]
        assert refetchResult["emailNotifyYn"] is True
        assert refetchResult["smsNotifyYn"] is True
        assert refetchResult["pushNotifyYn"] is False


def testProfileUpdateInvalidInputReturns422():
    from server import app

    with TestClient(app) as client:
        headers = loginAsDemo(client)

        response = client.post("/api/v1/profile/me/update", json={"userNm": "A"}, headers=headers)
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"


def testProfileUpdateRejectsUnknownFields():
    from server import app

    with TestClient(app) as client:
        headers = loginAsDemo(client)

        response = client.post(
            "/api/v1/profile/me/update",
            json={"userNm": "Demo Profile", "unexpectedField": True},
            headers=headers,
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"


def testProfileRequiresAuth():
    from server import app

    with TestClient(app) as client:
        response = client.get("/api/v1/profile/me")
        assert response.status_code == 401
        assert response.headers.get("WWW-Authenticate") == "Bearer"


