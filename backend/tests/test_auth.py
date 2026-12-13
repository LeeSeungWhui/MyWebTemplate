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

import pytest
from lib.Auth import hashPassword, verifyPassword

from fastapi.testclient import TestClient

from conftest import pgTestSettings
from db_support import executePg, fetchRowPg, fetchValPg
from lib.ServiceError import ServiceError

baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)


def findCookie(headers, name):
    for cookie in headers.get_list("set-cookie"):
        if cookie.lower().startswith(f"{name}="):
            return cookie
    return ""


WEB_ORIGIN_HEADERS = {"Origin": "https://web.localhost:4443"}


def testIsSecureRequestIgnoresForwardedProtoWhenProxyHeadersUntrusted(monkeypatch):
    from router import AuthRouter
    from starlette.requests import Request

    monkeypatch.delenv("MYWEB_TRUST_LOOPBACK_PROXY", raising=False)
    monkeypatch.delenv("ENV", raising=False)

    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/password-change",
        "headers": [(b"x-forwarded-proto", b"https")],
        "scheme": "http",
        "server": ("testserver", 80),
        "client": ("127.0.0.1", 12345),
    }
    request = Request(scope)
    assert AuthRouter.isSecureRequest(request) is False


def testIsSecureRequestTrustsForwardedProtoWhenProxyHeadersEnabled(monkeypatch):
    from router import AuthRouter
    from starlette.requests import Request

    monkeypatch.setenv("MYWEB_TRUST_LOOPBACK_PROXY", "1")
    monkeypatch.delenv("ENV", raising=False)

    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/password-change",
        "headers": [(b"x-forwarded-proto", b"https")],
        "scheme": "http",
        "server": ("testserver", 80),
        "client": ("127.0.0.1", 12345),
    }
    request = Request(scope)
    assert AuthRouter.isSecureRequest(request) is True


def testAuthenticateUserStripsPasswordFields(monkeypatch):
    from service import AuthService

    storedHash = asyncio.run(hashPassword("password123"))

    class FakeDb:
        async def fetchOneQuery(self, queryName, params):
            return {
                "USER_ID": "demo@demo.demo",
                "USER_PW": storedHash,
                "USER_NM": "Demo User",
            }

    monkeypatch.setattr("service.AuthService.DB.getManager", lambda: FakeDb())

    authUser, username = asyncio.run(
        AuthService.authenticateUser({"username": "demo@demo.demo", "password": "password123"})
    )
    assert username == "demo@demo.demo"
    assert authUser is not None
    assert "userPw" not in authUser
    assert "passwordHash" not in authUser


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
        assert not findCookie(loginResponse.headers, "access_token")
        assert not findCookie(loginResponse.headers, "refresh_token")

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
        assert not findCookie(refreshResponse.headers, "access_token")
        assert not findCookie(refreshResponse.headers, "refresh_token")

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
        assert rejectedBody["code"] == "AUTH_401_INVALID"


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
        assert response.headers.get("WWW-Authenticate") == "Bearer"
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"


def testAuthJsonEndpointsRejectUnknownFields():
    from server import app

    with TestClient(app) as client:
        cases = [
            ("/api/v1/auth/signup", {"name": "Demo User", "email": f"extra-{uuid.uuid4().hex[:8]}@demo.demo", "password": "password123", "extra": "x"}),
            ("/api/v1/auth/passwordResetRequest", {"email": "demo@demo.demo", "extra": "x"}),
            ("/api/v1/auth/password-reset/request", {"email": "demo@demo.demo", "extra": "x"}),
            ("/api/v1/auth/passwordReset/request", {"email": "demo@demo.demo", "extra": "x"}),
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


def testAppRefreshNonStringRefreshTokenStillReturns401():
    from server import app

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/refresh",
            json={"refreshToken": 123},
        )
        assert response.status_code == 401
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_401_INVALID"


def testAppLogoutNonStringRefreshTokenStillSucceedsAsEmpty():
    from server import app

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/logout",
            json={"refreshToken": 123},
        )
        assert response.status_code == 204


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


def testPasswordResetRequestSupportsFrontendCamelAlias():
    from server import app
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/passwordReset/request",
            json={"email": "demo@demo.demo"},
        )
        assert response.status_code == 200
        body = response.json()
        assert body["status"] is True
        assert body["result"]["accepted"] is True


def testPasswordResetRequestSupportsSingleSegmentFrontendOperation():
    from server import app
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/passwordResetRequest",
            json={"email": "demo@demo.demo"},
        )
        assert response.status_code == 200
        body = response.json()
        assert body["status"] is True
        assert body["result"]["accepted"] is True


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
            json={"name": "Other User", "email": otherEmail, "password": "password123"},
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
            "UPDATE T_PASSWORD_RESET_TOKEN SET EXPIRES_AT_MS = $1 WHERE TOKEN_HASH = $2",
            0,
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
            "SELECT TOKEN_HASH FROM T_PASSWORD_RESET_TOKEN WHERE USER_ID = $1 AND USED_AT_MS IS NULL",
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

    def snapshotUserAndReset(userId, tokenHash):
        row = fetchRowPg(
            pgTestSettings,
            """
            SELECT U.USER_PW AS "USER_PW"
                 , U.AUTH_VERSION AS "AUTH_VERSION"
                 , R.TOKEN_HASH AS "TOKEN_HASH"
                 , R.CREATED_AT_MS AS "CREATED_AT_MS"
                 , R.EXPIRES_AT_MS AS "EXPIRES_AT_MS"
                 , R.USED_AT_MS AS "USED_AT_MS"
              FROM T_USER U
              JOIN T_PASSWORD_RESET_TOKEN R
                ON R.USER_ID = U.USER_ID
               AND R.TOKEN_HASH = $2
             WHERE U.USER_ID = $1
            """,
            userId,
            tokenHash,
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
                    json={"name": name, "email": email, "password": password},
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
            assert targetBefore["USED_AT_MS"] is None
            assert controlBefore["USED_AT_MS"] is None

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
            assert not findCookie(wrongCurrentResponse.headers, "access_token")
            assert not findCookie(wrongCurrentResponse.headers, "refresh_token")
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
            for cookieName in ("access_token", "refresh_token"):
                expiredCookie = findCookie(successResponse.headers, cookieName)
                assert expiredCookie
                assert "max-age=0" in expiredCookie.lower()

            targetAfter = snapshotUserAndReset(targetEmail, targetResetHash)
            controlAfter = snapshotUserAndReset(controlEmail, controlResetHash)
            assert targetAfter["USER_PW"] != targetBefore["USER_PW"]
            assert isinstance(targetAfter["USER_PW"], str)
            assert targetAfter["USER_PW"].startswith("$argon2id$")
            assert asyncio.run(verifyPassword(targetNewPassword, targetAfter["USER_PW"]))
            assert targetAfter["AUTH_VERSION"] == targetBefore["AUTH_VERSION"] + 1
            assert targetAfter["TOKEN_HASH"] == targetBefore["TOKEN_HASH"]
            assert targetAfter["CREATED_AT_MS"] == targetBefore["CREATED_AT_MS"]
            assert targetAfter["EXPIRES_AT_MS"] == targetBefore["EXPIRES_AT_MS"]
            assert targetAfter["USED_AT_MS"] is not None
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
            executePg(pgTestSettings, "DELETE FROM T_TOKEN WHERE TOKEN_JTI = $1", refreshJti)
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


def testWebOriginAllowsServerFrontendHostFallback(monkeypatch):
    from router import AuthRouter

    class FakeSection(dict):
        def get(self, key, fallback=None):
            return dict.get(self, key, fallback)

    fakeConfig = {
        "CORS": FakeSection(
            {
                "allow_origins": "http://localhost:3000,http://localhost",
                "allow_origin_regex": "",
            }
        ),
        "SERVER": FakeSection(
            {
                "frontendHost": "http://localhost:4000",
            }
        ),
    }

    AuthRouter.getCorsOriginRules.cache_clear()
    monkeypatch.setattr(AuthRouter, "getConfig", lambda: fakeConfig)
    try:
        assert AuthRouter.isAllowedWebOrigin("http://localhost:4000") is True
        assert AuthRouter.isAllowedWebOrigin("http://127.0.0.1:4000") is True
        assert AuthRouter.isAllowedWebOrigin("http://evil.example") is False
    finally:
        AuthRouter.getCorsOriginRules.cache_clear()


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


def testRefreshReturns503WhenTokenStateStoreUnavailable(monkeypatch):
    from server import app
    from service import AuthService

    async def raiseUnavailable(_: str):
        raise RuntimeError("token state store unavailable")

    with TestClient(app) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123", "rememberMe": True},
        )
        assert loginResponse.status_code == 200
        monkeypatch.setattr(AuthService, "refresh", raiseUnavailable)

        response = client.post("/api/v1/auth/app/refresh", json={"refreshToken": loginResponse.json()["result"]["refreshToken"]})
        assert response.status_code == 503
        assert response.headers.get("Cache-Control") == "no-store"
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_503_STATE_STORE"


@pytest.mark.parametrize("failedQuery", ["auth.deleteExpiredTokenState", "auth.claimRefresh"])
def testRefreshReturns503WhenTokenStateQueryFails(monkeypatch, failedQuery):
    from server import app
    from lib import Database as DB

    with TestClient(app) as client:
        login = client.post("/api/v1/auth/app/login", json={"username": "demo@demo.demo", "password": "password123"})
        assert login.status_code == 200
        manager = DB.getManager()
        assert manager is not None
        method = "executeQuery" if failedQuery == "auth.deleteExpiredTokenState" else "fetchOneQuery"
        call = getattr(manager, method)

        async def injectFailure(queryName, values=None):
            if queryName == failedQuery:
                raise ServiceError("DB_NOT_READY")
            return await call(queryName, values)

        monkeypatch.setattr(manager, method, injectFailure)
        response = client.post("/api/v1/auth/app/refresh", json={"refreshToken": login.json()["result"]["refreshToken"]})
        assert response.status_code == 503
        assert response.headers.get("Cache-Control") == "no-store"
        assert response.json()["code"] == "AUTH_503_STATE_STORE"


def testRefreshUsesMigratedTokenStateTable():
    from server import app

    assert pgTestSettings is not None
    assert fetchValPg(pgTestSettings, "SELECT to_regclass('public.t_token')") is not None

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



def testLogoutReturns503WhenTokenStateStoreUnavailable(monkeypatch):
    from server import app
    from service import AuthService

    async def raiseUnavailable(_: str | None):
        raise RuntimeError("token state store unavailable")

    with TestClient(app) as client:
        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123", "rememberMe": True},
        )
        assert loginResponse.status_code == 200
        monkeypatch.setattr(AuthService, "revokeRefreshToken", raiseUnavailable)

        response = client.post("/api/v1/auth/app/logout", json={"refreshToken": loginResponse.json()["result"]["refreshToken"]})
        assert response.status_code == 503
        assert response.headers.get("Cache-Control") == "no-store"
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_503_STATE_STORE"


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
                raise ServiceError("DB_NOT_READY")
            return await call(queryName, values)

        monkeypatch.setattr(manager, "executeQuery", injectFailure)
        response = client.post("/api/v1/auth/app/logout", json={"refreshToken": login.json()["result"]["refreshToken"]})
        assert response.status_code == 503
        assert response.headers.get("Cache-Control") == "no-store"
        assert response.json()["code"] == "AUTH_503_STATE_STORE"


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

    now = {"ms": AuthService.readCurrentEpochMs()}
    monkeypatch.setattr(AuthService, "readCurrentEpochMs", lambda: now["ms"])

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

        now["ms"] += 100
        refreshResponse2 = client.post("/api/v1/auth/app/refresh", json=replayBody)
        assert refreshResponse2.status_code == 200
        assert refreshResponse2.json()["result"] == tokensAfterRefresh

        now["ms"] += 1000
        response3 = client.post("/api/v1/auth/app/refresh", json=replayBody)
        assert response3.status_code == 401
        assert response3.headers.get("WWW-Authenticate") == "Bearer"
        body = response3.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_401_INVALID"


def testSignupSuccessThenLogin():
    from server import app

    with TestClient(app) as client:
        email = f"signup-{uuid.uuid4().hex[:8]}@demo.demo"
        signupResponse = client.post(
            "/api/v1/auth/signup",
            json={"name": "Signup User", "email": email, "password": "password123"},
        )
        assert signupResponse.status_code == 201
        signupBody = signupResponse.json()
        assert signupBody["status"] is True
        assert signupBody["result"]["userId"] == email

        loginResponse = client.post(
            "/api/v1/auth/app/login",
            json={"username": email, "password": "password123"},
        )
        assert loginResponse.status_code == 200


def testSignupDuplicateEmailReturns409():
    from server import app

    with TestClient(app) as client:
        email = f"dup-{uuid.uuid4().hex[:8]}@demo.demo"
        first = client.post(
            "/api/v1/auth/signup",
            json={"name": "Dup User", "email": email, "password": "password123"},
        )
        assert first.status_code == 201

        second = client.post(
            "/api/v1/auth/signup",
            json={"name": "Dup User", "email": email, "password": "password123"},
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
        payload = {"name": "Idem User", "email": email, "password": "password123"}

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
            json={**payload, "name": "Changed User"},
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
                "name": "Invalid Idem User",
                "email": f"bad-idem-{uuid.uuid4().hex[:8]}@demo.demo",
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
        payload = {"name": "Dup User", "email": email, "password": "password123"}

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
        dialectName = "postgresql"

        async def fetchOneQuery(self, queryName, bindValues=None):
            raise ServiceError("DB_NOT_READY")

    monkeypatch.setattr(AuthService.DB, "getManager", lambda: FakeDb())

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "demo@demo.demo", "password": "password123"},
        )
        assert response.status_code == 503
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_503_DB_NOT_READY"


def testSignupInvalidInputReturns422():
    from server import app

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/signup",
            json={"name": "A", "email": "not-email", "password": "123"},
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
            content='{"name":"홍길동","email":"hong@example.com","password":"password123"',
            headers={"Content-Type": "application/json"},
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "AUTH_422_INVALID_INPUT"
