"""
파일명: backend/tests/test_auth.py
작성자: LSH
갱신일: 2026-04-08
설명: 인증 Web/App 계약, 비밀번호 재설정 요청, 회원가입 API 통합테스트
"""

import os
import sys
import uuid
import asyncio
from configparser import ConfigParser
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from lib.Auth import verifyPassword

from fastapi.testclient import TestClient

from conftest import pgTestSettings, testSigningKey
from db_support import executePg, fetchRowPg, fetchValPg
from lib.ServiceError import ServiceError

baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


WEB_ORIGIN_HEADERS = {"Origin": "https://web.localhost:4443"}


def testAppLoginRefreshMeLogoutFlow():
    from server import app

    with TestClient(app) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123", "rememberMe": True},
        )
        assert loginResponse.status_code == 200
        loginBody = loginResponse.json()
        assert loginBody["status"] is True
        appAccessToken = loginBody["result"]["accessToken"]
        appRefreshToken = loginBody["result"]["refreshToken"]
        assert appAccessToken
        assert appRefreshToken
        assert loginBody["result"]["tokenType"] == "bearer"
        assert "Set-Cookie" not in loginResponse.headers

        meResponse = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {appAccessToken}"})
        assert meResponse.status_code == 200
        assert meResponse.json()["result"]["username"] == "demo@demo.demo"

        refreshResponse = client.post(
            "/api/v1/auth/app/refresh",
            json={"refreshToken": appRefreshToken},
        )
        assert refreshResponse.status_code == 200
        refreshBody = refreshResponse.json()
        nextAccessToken = refreshBody["result"]["accessToken"]
        nextRefreshToken = refreshBody["result"]["refreshToken"]
        assert nextAccessToken
        assert nextRefreshToken
        assert nextAccessToken != appAccessToken
        assert "Set-Cookie" not in refreshResponse.headers

        logoutResponse = client.post(
            "/api/v1/auth/app/logout",
            json={"refreshToken": nextRefreshToken},
        )
        assert logoutResponse.status_code == 204

        rejected = client.post(
            "/api/v1/auth/app/refresh",
            json={"refreshToken": nextRefreshToken},
        )
        assert rejected.status_code == 401
        rejectedBody = rejected.json()
        assert rejectedBody["status"] is False
        assert rejectedBody["code"] == "AUTH_401_REFRESH_INVALID"


def testLoginInvalidAndWwwAuthenticateHeader():
    from server import app
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "wrongpassword"},
        )
        assert response.status_code == 401
        assert response.headers.get("WWW-Authenticate") == "Bearer"
        j = response.json()
        assert j["status"] is False and j["code"] == "AUTH_401_INVALID"


def testLoginNormalizesUppercaseEmail():
    from server import app
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "DEMO@DEMO.DEMO", "password": "password123"},
        )
        assert response.status_code == 200
        token = response.json()["result"]["accessToken"]
        meResponse = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert meResponse.status_code == 200
        assert meResponse.json()["result"]["username"] == "demo@demo.demo"


def testLoginMalformedJsonReturns422():
    from server import app
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            content='{"username":"demo@demo.demo","password":"password123"',
            headers={"Content-Type": "application/json"},
        )
        assert response.status_code == 422
        assert "WWW-Authenticate" not in response.headers
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"


def testAuthJsonEndpointsRejectUnknownFields():
    from server import app

    with TestClient(app) as client:
        cases = [
            ("/api/v1/auth/signup", {"userNm": "Demo User", "emailTxt": f"extra-{uuid.uuid4().hex[:8]}@demo.demo", "password": "password123", "extra": "x"}),
            ("/api/v1/auth/password-reset/request", {"email": "demo@demo.demo", "extra": "x"}),
            ("/api/v1/auth/password-reset/complete", {"token": "A" * 43, "newPassword": "password123", "extra": "x"}),
            ("/api/v1/auth/app/login", {"username": "demo@demo.demo", "password": "password123", "extra": "x"}),
            ("/api/v1/auth/app/refresh", {"refreshToken": "token", "extra": "x"}),
            ("/api/v1/auth/app/logout", {"refreshToken": "token", "extra": "x"}),
        ]

        for path, payload in cases:
            response = client.post(path, json=payload)
            assert response.status_code == 422, path
            body = response.json()
            assert body["status"] is False, path
            assert body["code"] == "AUTH_422_INVALID_INPUT", path




def testAppLogoutAllowsEmptyBodyButRejectsUnknownFields():
    from server import app

    with TestClient(app) as client:
        emptyBodyResponse = client.post("/api/v1/auth/app/logout")
        assert emptyBodyResponse.status_code == 204
        assert emptyBodyResponse.content == b""
        explicitNull = client.post(
            "/api/v1/auth/app/logout", content="null", headers={"Content-Type": "application/json"},
        )
        assert explicitNull.status_code == 422
        assert explicitNull.json()["code"] == "AUTH_422_INVALID_INPUT"

        tokenOnlyResponse = client.post(
            "/api/v1/auth/app/logout",
            json={"refreshToken": "sample-token"},
        )
        assert tokenOnlyResponse.status_code == 204
        assert tokenOnlyResponse.content == b""

        extraFieldResponse = client.post(
            "/api/v1/auth/app/logout",
            json={"refreshToken": "sample-token", "extra": "x"},
        )
        assert extraFieldResponse.status_code == 422
        body = extraFieldResponse.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"


def testRequiresBearerHeaderNotCookie():
    from server import app
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert response.status_code == 200
        token = response.json()["result"]["accessToken"]
        client.cookies.set("access_token", token)

        responseNoHeader = client.get("/api/v1/auth/me")
        assert responseNoHeader.status_code == 401
        assert responseNoHeader.headers.get("WWW-Authenticate") == "Bearer"

        responseWithHeader = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert responseWithHeader.status_code == 200


def testPasswordResetRequestAlwaysReturnsSuccessForValidEmail():
    from server import app
    with TestClient(app) as client:
        existingResponse = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "demo@demo.demo"},
        )
        assert existingResponse.status_code == 200
        existingBody = existingResponse.json()
        assert existingBody["status"] is True
        assert existingBody["result"]["accepted"] is True

        missingResponse = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "missing@demo.demo"},
        )
        assert missingResponse.status_code == 200
        missingBody = missingResponse.json()
        assert missingBody["status"] is True
        assert missingBody["result"]["accepted"] is True


def testPasswordResetCompletionInvalidatesSessionsAndPreventsReuse(monkeypatch):
    from server import app
    from service import AuthService

    captured = []

    def captureDelivery(recipient, rawToken):
        captured.append((recipient, rawToken))
        return True

    monkeypatch.setattr(AuthService, "deliverPasswordResetMail", captureDelivery)

    with TestClient(app) as client:
        otherEmail = f"other-reset-{uuid.uuid4().hex[:8]}@demo.demo"
        assert client.post(
            "/api/v1/auth/signup",
            json={"userNm": "Other User", "emailTxt": otherEmail, "password": "password123"},
        ).status_code == 201
        otherLogin = client.post(
            "/api/v1/auth/app/login",
            json={"username": otherEmail, "password": "password123"},
        )
        assert otherLogin.status_code == 200
        otherAccess = otherLogin.json()["result"]["accessToken"]

        oldLogin = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert oldLogin.status_code == 200
        oldAccess = oldLogin.json()["result"]["accessToken"]
        oldRefresh = oldLogin.json()["result"]["refreshToken"]

        requestResponse = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "demo@demo.demo"},
        )
        assert requestResponse.status_code == 200
        assert captured and captured[0][0] == "demo@demo.demo"
        supersededToken = captured[0][1]
        assert client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "demo@demo.demo"},
        ).status_code == 200
        assert len(captured) == 2
        expiredToken = captured[1][1]
        assert client.post(
            "/api/v1/auth/password-reset/complete",
            json={"token": supersededToken, "newPassword": "new-password-123"},
        ).status_code == 400
        executePg(
            pgTestSettings,
            "UPDATE T_PASSWORD_RESET_TOKEN SET EXPIRE_DT = $1 WHERE TOKEN_HASH_ID = $2",
            datetime.fromtimestamp(0, timezone.utc),
            AuthService.hashPasswordResetToken(expiredToken),
        )
        assert client.post(
            "/api/v1/auth/password-reset/complete",
            json={"token": expiredToken, "newPassword": "new-password-123"},
        ).status_code == 400
        assert client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "demo@demo.demo"},
        ).status_code == 200
        rawToken = captured[2][1]
        storedHash = fetchValPg(
            pgTestSettings,
            "SELECT TOKEN_HASH_ID FROM T_PASSWORD_RESET_TOKEN WHERE USER_ID = $1 AND USE_DT IS NULL",
            "demo@demo.demo",
        )
        assert storedHash == AuthService.hashPasswordResetToken(rawToken)
        assert rawToken != storedHash

        completeResponse = client.post(
            "/api/v1/auth/password-reset/complete",
            json={"token": rawToken, "newPassword": "new-password-123"},
        )
        assert completeResponse.status_code == 200
        assert completeResponse.json()["result"] == {"completed": True}
        assert "accessToken" not in completeResponse.text
        assert "refreshToken" not in completeResponse.text

        reused = client.post(
            "/api/v1/auth/password-reset/complete",
            json={"token": rawToken, "newPassword": "another-password-123"},
        )
        assert reused.status_code == 400
        assert reused.json()["code"] == "AUTH_400_RESET_INVALID_OR_EXPIRED"

        assert client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {oldAccess}"},
        ).status_code == 401
        assert client.post(
            "/api/v1/auth/app/refresh",
            json={"refreshToken": oldRefresh},
        ).status_code == 401
        assert client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        ).status_code == 401
        assert client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "new-password-123"},
        ).status_code == 200
        assert client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {otherAccess}"},
        ).status_code == 200


def testPasswordChangePostgresEndToEndPreservesOtherUser(monkeypatch):
    from server import app
    from service import AuthService

    assert pgTestSettings is not None
    runId = uuid.uuid4().hex
    targetEmail = f"rs009-target-{runId}@demo.demo"
    controlEmail = f"rs009-control-{runId}@demo.demo"
    targetOldPassword = f"rs009-old-{uuid.uuid4().hex}"
    targetNewPassword = f"변경-테스트-{uuid.uuid4().hex}"
    controlPassword = f"rs009-control-{uuid.uuid4().hex}"
    resetAttemptPassword = f"rs009-reset-{uuid.uuid4().hex}"
    capturedResetTokens = {}
    refreshRotationJtis = set()

    def captureDelivery(recipient, rawToken):
        capturedResetTokens[recipient] = rawToken
        return True

    def snapshotUserAndReset(userId, tokenHashId):
        row = fetchRowPg(
            pgTestSettings,
            """
            SELECT U.PASSWORD_HASH_TXT AS "PASSWORD_HASH_TXT"
                 , U.AUTH_VERSION_CNT AS "AUTH_VERSION_CNT"
                 , R.TOKEN_HASH_ID AS "TOKEN_HASH_ID"
                 , R.INSERT_DT AS "INSERT_DT"
                 , R.EXPIRE_DT AS "EXPIRE_DT"
                 , R.USE_DT AS "USE_DT"
              FROM T_USER U
              JOIN T_PASSWORD_RESET_TOKEN R
                ON R.USER_ID = U.USER_ID
               AND R.TOKEN_HASH_ID = $2
             WHERE U.USER_ID = $1
            """,
            userId,
            tokenHashId,
        )
        assert row is not None
        return dict(row)

    monkeypatch.setattr(AuthService, "deliverPasswordResetMail", captureDelivery)

    try:
        with TestClient(app) as client:
            for name, email, password in (
                ("RS009 Target", targetEmail, targetOldPassword),
                ("RS009 Control", controlEmail, controlPassword),
            ):
                signupResponse = client.post(
                    "/api/v1/auth/signup",
                    json={"userNm": name, "emailTxt": email, "password": password},
                )
                assert signupResponse.status_code == 201

            targetLogin = client.post(
                "/api/v1/auth/app/login",
                json={"username": targetEmail, "password": targetOldPassword},
            )
            assert targetLogin.status_code == 200
            targetOldAccess = targetLogin.json()["result"]["accessToken"]
            targetOldRefresh = targetLogin.json()["result"]["refreshToken"]
            targetOldRefreshPayload = AuthService.decodeRefreshTokenPayload(targetOldRefresh)
            assert targetOldRefreshPayload is not None
            targetOldRefreshJti = targetOldRefreshPayload.get("jti")
            assert isinstance(targetOldRefreshJti, str) and targetOldRefreshJti
            refreshRotationJtis.add(targetOldRefreshJti)

            controlLogin = client.post(
                "/api/v1/auth/app/login",
                json={"username": controlEmail, "password": controlPassword},
            )
            assert controlLogin.status_code == 200
            controlAccess = controlLogin.json()["result"]["accessToken"]

            for email in (targetEmail, controlEmail):
                resetResponse = client.post(
                    "/api/v1/auth/password-reset/request",
                    json={"email": email},
                )
                assert resetResponse.status_code == 200
            assert set(capturedResetTokens) == {targetEmail, controlEmail}

            targetRawResetToken = capturedResetTokens[targetEmail]
            controlRawResetToken = capturedResetTokens[controlEmail]
            targetResetHash = AuthService.hashPasswordResetToken(targetRawResetToken)
            controlResetHash = AuthService.hashPasswordResetToken(controlRawResetToken)
            targetBefore = snapshotUserAndReset(targetEmail, targetResetHash)
            controlBefore = snapshotUserAndReset(controlEmail, controlResetHash)
            assert targetBefore["USE_DT"] is None
            assert controlBefore["USE_DT"] is None

            wrongCurrentResponse = client.post(
                "/api/v1/auth/password-change",
                json={
                    "currentPassword": f"wrong-{uuid.uuid4().hex}",
                    "newPassword": targetNewPassword,
                },
                headers={
                    **WEB_ORIGIN_HEADERS,
                    "Authorization": f"Bearer {targetOldAccess}",
                },
            )
            assert wrongCurrentResponse.status_code == 400
            assert wrongCurrentResponse.json()["code"] == "AUTH_400_CURRENT_PASSWORD_INVALID"
            assert snapshotUserAndReset(targetEmail, targetResetHash) == targetBefore
            assert snapshotUserAndReset(controlEmail, controlResetHash) == controlBefore

            assert client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {targetOldAccess}"},
            ).status_code == 200
            rotatedTargetSession = client.post(
                "/api/v1/auth/app/refresh",
                json={"refreshToken": targetOldRefresh},
            )
            assert rotatedTargetSession.status_code == 200
            targetPreChangeAccess = rotatedTargetSession.json()["result"]["accessToken"]
            targetPreChangeRefresh = rotatedTargetSession.json()["result"]["refreshToken"]

            successResponse = client.post(
                "/api/v1/auth/password-change",
                json={
                    "currentPassword": targetOldPassword,
                    "newPassword": targetNewPassword,
                },
                headers={
                    **WEB_ORIGIN_HEADERS,
                    "Authorization": f"Bearer {targetPreChangeAccess}",
                },
            )
            assert successResponse.status_code == 200
            successBody = successResponse.json()
            assert successBody["result"] == {"changed": True}
            assert "token" not in str(successBody).lower()
            assert "Set-Cookie" not in successResponse.headers

            targetAfter = snapshotUserAndReset(targetEmail, targetResetHash)
            controlAfter = snapshotUserAndReset(controlEmail, controlResetHash)
            assert targetAfter["PASSWORD_HASH_TXT"] != targetBefore["PASSWORD_HASH_TXT"]
            assert isinstance(targetAfter["PASSWORD_HASH_TXT"], str)
            assert targetAfter["PASSWORD_HASH_TXT"].startswith("$argon2id$")
            assert asyncio.run(verifyPassword(targetNewPassword, targetAfter["PASSWORD_HASH_TXT"]))
            assert targetAfter["AUTH_VERSION_CNT"] == targetBefore["AUTH_VERSION_CNT"] + 1
            assert targetAfter["TOKEN_HASH_ID"] == targetBefore["TOKEN_HASH_ID"]
            assert targetAfter["INSERT_DT"] == targetBefore["INSERT_DT"]
            assert targetAfter["EXPIRE_DT"] == targetBefore["EXPIRE_DT"]
            assert targetAfter["USE_DT"] is not None
            assert controlAfter == controlBefore

            assert client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {targetPreChangeAccess}"},
            ).status_code == 401
            rejectedRefresh = client.post(
                "/api/v1/auth/app/refresh",
                json={"refreshToken": targetPreChangeRefresh},
            )
            assert rejectedRefresh.status_code == 401
            assert client.post(
                "/api/v1/auth/app/login",
                json={"username": targetEmail, "password": targetOldPassword},
            ).status_code == 401
            rejectedReset = client.post(
                "/api/v1/auth/password-reset/complete",
                json={
                    "token": targetRawResetToken,
                    "newPassword": resetAttemptPassword,
                },
            )
            assert rejectedReset.status_code == 400
            assert rejectedReset.json()["code"] == "AUTH_400_RESET_INVALID_OR_EXPIRED"
            assert client.post(
                "/api/v1/auth/app/login",
                json={"username": targetEmail, "password": targetNewPassword},
            ).status_code == 200
            controlMe = client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {controlAccess}"},
            )
            assert controlMe.status_code == 200
            assert controlMe.json()["result"]["username"] == controlEmail
    finally:
        for refreshJti in refreshRotationJtis:
            executePg(pgTestSettings, "DELETE FROM T_REFRESH_GRACE WHERE TOKEN_JTI_ID = $1", refreshJti)
            executePg(pgTestSettings, "DELETE FROM T_TOKEN_REVOCATION WHERE TOKEN_JTI_ID = $1", refreshJti)
        executePg(
            pgTestSettings,
            "DELETE FROM T_PASSWORD_RESET_TOKEN WHERE USER_ID IN ($1, $2)",
            targetEmail,
            controlEmail,
        )
        executePg(
            pgTestSettings,
            "DELETE FROM T_USER_LOG WHERE USER_ID IN ($1, $2)",
            targetEmail,
            controlEmail,
        )
        executePg(
            pgTestSettings,
            "DELETE FROM T_USER WHERE USER_ID IN ($1, $2)",
            targetEmail,
            controlEmail,
        )




def testPasswordResetRequestRejectsInvalidEmail():
    from server import app
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "not-an-email"},
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"


def testLoginRateLimit():
    from server import app
    with TestClient(app) as client:
        statusCodes = []
        for i in range(6):
            response = client.post(
                "/api/v1/auth/app/login",
                json={"username": "demo@demo.demo", "password": "nope-nope"},
            )
            statusCodes.append(response.status_code)
        assert 429 in statusCodes
        lastResponse = response
        assert lastResponse.headers.get("Retry-After")
        assert lastResponse.json()["code"] == "AUTH_429_RATE_LIMIT"


def testRateLimiterLimitEnvFallback(monkeypatch):
    from lib.RateLimit import parseRateLimitLimit

    monkeypatch.setenv("AUTH_RATE_LIMIT", "abc")
    assert parseRateLimitLimit() == 5


@pytest.mark.parametrize("failedQuery", ["auth.deleteExpiredTokenRevocations", "auth.claimRefresh"])
def testRefreshReturns503WhenTokenStateQueryFails(monkeypatch, failedQuery):
    from server import app
    from lib import Database as DB

    with TestClient(app) as client:
        login = client.post("/api/v1/auth/app/login", json={"username": "demo@demo.demo", "password": "password123"})
        assert login.status_code == 200
        manager = DB.getManager()
        assert manager is not None
        method = "executeQuery" if failedQuery == "auth.deleteExpiredTokenRevocations" else "fetchOneQuery"
        call = getattr(manager, method)

        async def injectFailure(queryName, values=None):
            if queryName == failedQuery:
                raise ServiceError("DB_503_NOT_READY")
            return await call(queryName, values)

        monkeypatch.setattr(manager, method, injectFailure)
        response = client.post("/api/v1/auth/app/refresh", json={"refreshToken": login.json()["result"]["refreshToken"]})
        assert response.status_code == 503
        assert response.headers.get("Cache-Control") == "no-store"
        assert response.json()["code"] == "DB_503_NOT_READY"


def testRefreshUsesMigratedTokenStateTable():
    from server import app

    assert pgTestSettings is not None
    assert fetchValPg(pgTestSettings, "SELECT to_regclass('public.t_token_revocation')") is not None

    with TestClient(app) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123", "rememberMe": True},
        )
        assert loginResponse.status_code == 200

        refreshResponse = client.post(
            "/api/v1/auth/app/refresh", json={"refreshToken": loginResponse.json()["result"]["refreshToken"]},
        )
        assert refreshResponse.status_code == 200



@pytest.mark.parametrize("failedQuery", ["auth.revokeRefresh", "runtimeState.deleteRefreshGrace"])
def testLogoutReturns503WhenTokenStateQueryFails(monkeypatch, failedQuery):
    from server import app
    from lib import Database as DB

    with TestClient(app) as client:
        login = client.post("/api/v1/auth/app/login", json={"username": "demo@demo.demo", "password": "password123"})
        assert login.status_code == 200
        manager = DB.getManager()
        assert manager is not None
        call = manager.executeQuery

        async def injectFailure(queryName, values=None):
            if queryName == failedQuery:
                raise ServiceError("DB_503_NOT_READY")
            return await call(queryName, values)

        monkeypatch.setattr(manager, "executeQuery", injectFailure)
        response = client.post("/api/v1/auth/app/logout", json={"refreshToken": login.json()["result"]["refreshToken"]})
        assert response.status_code == 503
        assert response.headers.get("Cache-Control") == "no-store"
        assert response.json()["code"] == "DB_503_NOT_READY"


def testAppLoginRememberMeFalseIssuesNonPersistentTokenPayload():
    from server import app
    from service import AuthService

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123", "rememberMe": False},
        )
        assert response.status_code == 200
        refreshToken = response.json()["result"]["refreshToken"]
        payload = AuthService.decodeRefreshTokenPayload(refreshToken)
        assert payload is not None
        assert payload.get("remember") is False


def testRefreshTokenReuseGraceWindow(monkeypatch):
    from server import app
    from lib.Auth import AuthConfig
    from service import AuthService

    now = AuthService.readCurrentDt()
    monkeypatch.setattr(AuthService, "readCurrentDt", lambda: now)

    with TestClient(app) as client:
        monkeypatch.setattr(AuthConfig, "refreshGraceMs", 500)
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123", "rememberMe": True},
        )
        assert response.status_code == 200
        originalRefresh = response.json()["result"]["refreshToken"]
        assert originalRefresh

        replayBody = {"refreshToken": originalRefresh}
        refreshResponse1 = client.post("/api/v1/auth/app/refresh", json=replayBody)
        assert refreshResponse1.status_code == 200
        tokensAfterRefresh = refreshResponse1.json()["result"]

        now += timedelta(milliseconds=100)
        refreshResponse2 = client.post("/api/v1/auth/app/refresh", json=replayBody)
        assert refreshResponse2.status_code == 200
        assert refreshResponse2.json()["result"] == tokensAfterRefresh

        now += timedelta(milliseconds=1000)
        response3 = client.post("/api/v1/auth/app/refresh", json=replayBody)
        assert response3.status_code == 401
        assert response3.headers.get("WWW-Authenticate") == "Bearer"
        body = response3.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_401_REFRESH_INVALID"


def configureRefreshGrace(monkeypatch, authSettings):
    """Apply [AUTH] settings through the startup path; the shared policy is restored after the test."""
    from lib.Auth import AuthConfig, configureAuth

    for setting in ("secretKey", "runtime", "strictSecretValidation", "tokenEnable", "accessTokenExpireMinutes",
                    "refreshTokenExpireMinutes", "refreshGraceMs"):
        monkeypatch.setattr(AuthConfig, setting, getattr(AuthConfig, setting))
    config = ConfigParser(interpolation=None)
    config.read_dict({"SERVER": {"runtime": "TEST"}, "AUTH": {**authSettings, "secret_key": testSigningKey}})
    configureAuth(config)
    return AuthConfig.refreshGraceMs


@pytest.mark.backend_db_free
def testRefreshGraceDefaultsTo30SecondsAndIniOverridesIt(monkeypatch):
    from lib.Auth import AuthConfig

    example = ConfigParser(interpolation=None)
    assert example.read(Path(baseDir) / "config.example.ini", encoding="utf-8")
    monkeypatch.setenv("APP_ENV", "test")
    assert configureRefreshGrace(monkeypatch, {}) == 30_000
    assert configureRefreshGrace(monkeypatch, dict(example["AUTH"])) == 30_000
    assert configureRefreshGrace(monkeypatch, {"refresh_grace_ms": "5000"}) == 5_000
    assert configureRefreshGrace(monkeypatch, {"refresh_grace_ms": "0"}) == 0
    AuthConfig.initConfig(secretKey=testSigningKey, runtime="TEST")
    assert AuthConfig.refreshGraceMs == 30_000


# The hard limit equals the default, so a larger INI value must not widen the window.
@pytest.mark.parametrize("authSettings", [{}, {"refresh_grace_ms": "60000"}])
def testRefreshReplaysThePairUntil30SecondsAfterRotation(monkeypatch, authSettings):
    from server import app
    from service import AuthService

    now = AuthService.readCurrentDt()
    monkeypatch.setattr(AuthService, "readCurrentDt", lambda: now)

    with TestClient(app) as client:
        configureRefreshGrace(monkeypatch, authSettings)
        login = client.post("/api/v1/auth/app/login", json={"username": "demo@demo.demo", "password": "password123"})
        assert login.status_code == 200
        body = {"refreshToken": login.json()["result"]["refreshToken"]}
        rotated = client.post("/api/v1/auth/app/refresh", json=body)
        assert rotated.status_code == 200

        now += timedelta(milliseconds=29_900)
        replayed = client.post("/api/v1/auth/app/refresh", json=body)
        assert replayed.status_code == 200
        assert replayed.json()["result"] == rotated.json()["result"]

        now += timedelta(milliseconds=100)
        expired = client.post("/api/v1/auth/app/refresh", json=body)
        assert expired.status_code == 401
        assert expired.json()["code"] == "AUTH_401_REFRESH_INVALID"


@pytest.mark.parametrize("password", ["password123", " 앞뒤 공백 유지 ", "😀" * 256])
def testSignupSuccessThenLogin(password):
    from server import app

    with TestClient(app) as client:
        email = f"signup-{uuid.uuid4().hex[:8]}@demo.demo"
        signupResponse = client.post(
            "/api/v1/auth/signup",
            json={"userNm": "Signup User", "emailTxt": email, "password": password},
        )
        assert signupResponse.status_code == 201
        signupBody = signupResponse.json()
        assert signupBody["status"] is True
        assert signupBody["result"]["userId"] == email

        for sent, status in ((password, 200), (password[:-1] + "x", 401)):
            loginResponse = client.post("/api/v1/auth/app/login", json={"username": email, "password": sent})
            assert loginResponse.status_code == status


def testSignupDuplicateEmailReturns409():
    from server import app

    with TestClient(app) as client:
        email = f"dup-{uuid.uuid4().hex[:8]}@demo.demo"
        first = client.post(
            "/api/v1/auth/signup",
            json={"userNm": "Dup User", "emailTxt": email, "password": "password123"},
        )
        assert first.status_code == 201

        second = client.post(
            "/api/v1/auth/signup",
            json={"userNm": "Dup User", "emailTxt": email, "password": "password123"},
        )
        assert second.status_code == 409
        body = second.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_409_USER_EXISTS"


def testSignupIdempotencyReplayAndPayloadMismatch():
    from server import app

    with TestClient(app) as client:
        email = f"idem-{uuid.uuid4().hex[:8]}@demo.demo"
        headers = {"Idempotency-Key": f"idem-signup:{uuid.uuid4().hex}"}
        payload = {"userNm": "Idem User", "emailTxt": email, "password": "password123"}

        first = client.post("/api/v1/auth/signup", json=payload, headers=headers)
        assert first.status_code == 201
        firstBody = first.json()
        assert firstBody["status"] is True

        replay = client.post("/api/v1/auth/signup", json=payload, headers=headers)
        assert replay.status_code == 201
        replayBody = replay.json()
        assert replayBody["status"] is True
        assert replayBody["result"] == firstBody["result"]

        mismatch = client.post(
            "/api/v1/auth/signup",
            json={**payload, "userNm": "Changed User"},
            headers=headers,
        )
        assert mismatch.status_code == 409
        mismatchBody = mismatch.json()
        assert mismatchBody["status"] is False
        assert mismatchBody["code"] == "IDEMPOTENCY_409_PAYLOAD_MISMATCH"


def testSignupInvalidIdempotencyKeyReturns422():
    from server import app

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/signup",
            json={
                "userNm": "Invalid Idem User",
                "emailTxt": f"bad-idem-{uuid.uuid4().hex[:8]}@demo.demo",
                "password": "password123",
            },
            headers={"Idempotency-Key": "short"},
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "IDEMPOTENCY_422_INVALID_INPUT"


def testSignupDuplicateWithIdempotencyKeyDoesNotPoisonPendingEntry():
    from server import app

    with TestClient(app) as client:
        email = f"dup-idem-{uuid.uuid4().hex[:8]}@demo.demo"
        headers = {"Idempotency-Key": f"idem-signup-dup:{uuid.uuid4().hex}"}
        payload = {"userNm": "Dup User", "emailTxt": email, "password": "password123"}

        first = client.post("/api/v1/auth/signup", json=payload)
        assert first.status_code == 201

        duplicate = client.post("/api/v1/auth/signup", json=payload, headers=headers)
        assert duplicate.status_code == 409
        assert duplicate.json()["code"] == "AUTH_409_USER_EXISTS"

        retry = client.post("/api/v1/auth/signup", json=payload, headers=headers)
        assert retry.status_code == 409
        assert retry.json()["code"] == "AUTH_409_USER_EXISTS"


def testLoginDbBackendNotRunningReturns503(monkeypatch):
    from server import app
    from service import AuthService

    class FakeDb:
        async def fetchOneQuery(self, queryName, bindValues=None):
            raise ServiceError("DB_503_NOT_READY")

    monkeypatch.setattr(AuthService.DB, "getManager", lambda: FakeDb())

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert response.status_code == 503
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "DB_503_NOT_READY"


def testSignupInvalidInputReturns422():
    from server import app

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/signup",
            json={"userNm": "A", "emailTxt": "not-email", "password": "123"},
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"


def testSignupMalformedJsonReturns422():
    from server import app

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/signup",
            content='{"userNm":"홍길동","emailTxt":"hong@example.com","password":"password123"',
            headers={"Content-Type": "application/json"},
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"
