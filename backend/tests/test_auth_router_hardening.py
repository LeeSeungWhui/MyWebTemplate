from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.requests import Request

from lib.Auth import AuthConfig
from router import AuthRouter
from service import AuthService


ALLOWED_ORIGIN = "http://localhost:3000"
WEB_ORIGIN_HEADERS = {"Origin": ALLOWED_ORIGIN}


async def allowAttempt(*args, **kwargs):
    return None, None


async def allowRequest(*args, **kwargs):
    return None


def makeApp() -> FastAPI:
    app = FastAPI()
    app.include_router(AuthRouter.router)
    return app


def makeAuthenticatedApp(username: str = "demo@example.com") -> FastAPI:
    app = makeApp()

    class CurrentUser:
        def __init__(self, value: str):
            self.username = value

    async def currentUser():
        return CurrentUser(username)

    app.dependency_overrides[AuthRouter.getCurrentUser] = currentUser
    return app


def makeRequest() -> Request:
    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/api/v1/auth/password-change",
            "headers": [],
            "scheme": "http",
            "server": ("testserver", 80),
            "client": ("127.0.0.1", 12345),
        }
    )


def tokenPayload(*, remember: bool = False) -> dict:
    return {
        "accessToken": "access-token",
        "refreshToken": "refresh-token",
        "tokenType": "bearer",
        "expiresIn": 3600,
        "refreshExpiresIn": 604800,
        "remember": remember,
    }


def allowLocalOrigin(monkeypatch) -> None:
    monkeypatch.setattr(
        AuthRouter,
        "getCorsOriginRules",
        lambda: ((ALLOWED_ORIGIN,), None),
    )


def testProdRuntimeForcesSecureCookieDeletionOnPasswordChange(monkeypatch):
    allowLocalOrigin(monkeypatch)
    monkeypatch.setattr(AuthConfig, "runtime", " production ")
    monkeypatch.setattr(AuthConfig, "accessCookieName", "custom_access")
    monkeypatch.setattr(AuthConfig, "refreshCookieName", "custom_refresh")
    monkeypatch.setattr(AuthRouter, "reserveRateLimit", allowAttempt)

    async def changePassword(userId, payload):
        return {"changed": True}, None

    monkeypatch.setattr(AuthService, "changePassword", changePassword)
    with TestClient(makeAuthenticatedApp()) as client:
        response = client.post(
            "/api/v1/auth/password-change", headers=WEB_ORIGIN_HEADERS,
            json={"currentPassword": "password123", "newPassword": "newpassword123"},
        )
    assert response.status_code == 200
    deleteCookies = response.headers.get_list("set-cookie")
    assert {cookie.split("=", 1)[0] for cookie in deleteCookies} == {"custom_access", "custom_refresh"}
    assert all("secure" in cookie.lower() and "max-age=0" in cookie.lower() for cookie in deleteCookies)
    assert AuthRouter.isSecureRequest(makeRequest()) is True


def testOriginRegexUsesFullmatchAndMalformedRegexFailsClosed(monkeypatch):
    monkeypatch.setattr(
        AuthRouter,
        "getCorsOriginRules",
        lambda: ((), r"https://allowed\.example"),
    )
    assert AuthRouter.isAllowedWebOrigin("https://allowed.example") is True
    assert AuthRouter.isAllowedWebOrigin("https://allowed.example.evil") is False

    monkeypatch.setattr(AuthRouter, "getCorsOriginRules", lambda: ((), "["))
    assert AuthRouter.isAllowedWebOrigin("https://allowed.example") is False


def testAppLoginUsesCanonicalThrottleKey(monkeypatch):
    calls = []

    async def captureRateLimit(request, username=None, *, namespace):
        calls.append((username, namespace))
        return None, None

    async def rejectLogin(payload, remember):
        return None

    monkeypatch.setattr(AuthRouter, "reserveRateLimit", captureRateLimit)
    monkeypatch.setattr(AuthService, "login", rejectLogin)

    with TestClient(makeApp()) as client:
        response = client.post(
            "/api/v1/auth/app/login",
            json={"username": "  DEMO@EXAMPLE.COM  ", "password": "wrongpass"},
        )
        assert response.status_code == 401

    assert calls == [("demo@example.com", "auth.login")]


def testSignupAndAllPasswordResetRoutesCommitNormalizedNamespacedThrottle(monkeypatch):
    calls = []

    async def captureRateLimit(request, username=None, *, namespace):
        calls.append((username, namespace))
        return None

    async def fakeSignup(payload, idempotencyKey=None):
        return {"userId": "demo@example.com", "userNm": "Demo"}, None

    async def fakePasswordReset(payload, processingScheduler=None):
        return {"accepted": True}, None

    monkeypatch.setattr(AuthRouter, "checkRateLimit", captureRateLimit)
    monkeypatch.setattr(AuthService, "signup", fakeSignup)
    monkeypatch.setattr(AuthService, "requestPasswordReset", fakePasswordReset)

    with TestClient(makeApp()) as client:
        response = client.post(
            "/api/v1/auth/signup",
            json={"name": "Demo", "email": "  DEMO@EXAMPLE.COM ", "password": "password123"},
        )
        assert response.status_code == 201

        for path in (
            "/api/v1/auth/passwordResetRequest",
            "/api/v1/auth/password-reset/request",
            "/api/v1/auth/passwordReset/request",
        ):
            response = client.post(path, json={"email": "  DEMO@EXAMPLE.COM "})
            assert response.status_code == 200
            assert response.json()["result"]["accepted"] is True

    assert calls == [
        ("demo@example.com", "auth.signup"),
        ("demo@example.com", "auth.password_reset"),
        ("demo@example.com", "auth.password_reset"),
        ("demo@example.com", "auth.password_reset"),
    ]


def testJsonMediaTypeAndSuppliedWebOriginPolicy(monkeypatch):
    allowLocalOrigin(monkeypatch)

    async def fakeLogin(payload, remember):
        return {"token": tokenPayload()}

    async def fakeRevoke(_):
        return None

    monkeypatch.setattr(AuthService, "login", fakeLogin)
    monkeypatch.setattr(AuthService, "revokeRefreshToken", fakeRevoke)
    monkeypatch.setattr(AuthRouter, "reserveRateLimit", allowAttempt)

    loginBody = '{"username":"demo@demo.demo","password":"password123"}'
    hostileBodies = {
        "/api/v1/auth/signup": '{"name":"Demo","email":"demo@example.com","password":"password123"}',
        "/api/v1/auth/password-reset/request": '{"email":"demo@example.com"}',
    }
    with TestClient(makeApp()) as client:
        for path, body in hostileBodies.items():
            response = client.post(
                path,
                content=body,
                headers={"Content-Type": "text/plain", "Origin": "https://evil.example"},
            )
            assert response.status_code == 403
            assert response.json()["code"] == "AUTH_403_ORIGIN_DENIED"
            assert response.headers.get("WWW-Authenticate") is None

        nonJson = client.post(
            "/api/v1/auth/app/login",
            content=loginBody,
            headers={"Content-Type": "text/plain"},
        )
        assert nonJson.status_code == 422

        problemJson = client.post(
            "/api/v1/auth/app/login",
            content=loginBody,
            headers={"Content-Type": "application/problem+json; charset=utf-8"},
        )
        assert problemJson.status_code == 200

        originPrecedence = client.post(
            "/api/v1/auth/password-reset/request",
            content='{"email":"demo@example.com"}',
            headers={
                "Content-Type": "application/json",
                "Origin": "malformed-origin",
                "Referer": f"{ALLOWED_ORIGIN}/login",
            },
        )
        assert originPrecedence.status_code == 403
        assert originPrecedence.headers.get("WWW-Authenticate") is None

        emptyLogout = client.post("/api/v1/auth/app/logout")
        assert emptyLogout.status_code == 204
        nonJsonLogout = client.post(
            "/api/v1/auth/app/logout",
            content='{"refreshToken":"token"}',
            headers={"Content-Type": "text/plain"},
        )
        assert nonJsonLogout.status_code == 422


def testSignupFallbackSanitizesArbitraryServiceCode(monkeypatch):
    async def failSignup(payload, idempotencyKey=None):
        return None, "INTERNAL_DATABASE_DETAIL"

    monkeypatch.setattr(AuthService, "signup", failSignup)
    monkeypatch.setattr(AuthRouter, "checkRateLimit", allowRequest)

    with TestClient(makeApp()) as client:
        response = client.post(
            "/api/v1/auth/signup",
            json={"name": "Demo", "email": "demo@example.com", "password": "password123"},
        )

    assert response.status_code == 500
    assert response.json()["code"] == "AUTH_500_SIGNUP_FAILED"
    assert "INTERNAL_DATABASE_DETAIL" not in response.text


def testPasswordResetFallbackSanitizesArbitraryServiceCode(monkeypatch):
    async def failPasswordReset(payload, processingScheduler=None):
        return None, "INTERNAL_PROVIDER_DETAIL"

    monkeypatch.setattr(AuthService, "requestPasswordReset", failPasswordReset)
    monkeypatch.setattr(AuthRouter, "checkRateLimit", allowRequest)

    with TestClient(makeApp()) as client:
        response = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "demo@example.com"},
        )

    assert response.status_code == 500
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.json()["code"] == "AUTH_500_PASSWORD_RESET_FAILED"
    assert "INTERNAL_PROVIDER_DETAIL" not in response.text


def testPasswordResetCompleteClearsCookiesAndReturnsNoToken(monkeypatch):
    async def complete(payload):
        assert payload == {"token": "A" * 43, "newPassword": "newpassword123"}
        return {"completed": True}, None

    monkeypatch.setattr(AuthService, "completePasswordReset", complete)
    monkeypatch.setattr(AuthConfig, "accessCookieName", "access_token")
    monkeypatch.setattr(AuthConfig, "refreshCookieName", "refresh_token")

    with TestClient(makeApp()) as client:
        client.cookies.set("access_token", "old-access")
        client.cookies.set("refresh_token", "old-refresh")
        response = client.post(
            "/api/v1/auth/password-reset/complete",
            json={"token": "A" * 43, "newPassword": "newpassword123"},
        )

    assert response.status_code == 200
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.json()["result"] == {"completed": True}
    assert "token" not in response.text.lower()
    deletedCookies = response.headers.get_list("set-cookie")
    assert len(deletedCookies) == 2
    assert all("max-age=0" in cookie.lower() for cookie in deletedCookies)

    with TestClient(makeApp()) as client:
        compatResponse = client.post(
            "/api/v1/auth/passwordResetComplete",
            json={"token": "A" * 43, "newPassword": "newpassword123"},
        )

    assert compatResponse.status_code == 200
    assert compatResponse.json()["result"] == {"completed": True}


def testPasswordResetCompleteConvergesInvalidTokenAndValidatesBody(monkeypatch):
    async def invalid(payload):
        if len(payload.get("token", "")) != 43 or len(payload.get("newPassword", "")) < 8:
            return None, "AUTH_422_INVALID_INPUT"
        return None, "AUTH_400_RESET_INVALID_OR_EXPIRED"

    monkeypatch.setattr(AuthService, "completePasswordReset", invalid)
    with TestClient(makeApp()) as client:
        invalidResponse = client.post(
            "/api/v1/auth/password-reset/complete",
            json={"token": "B" * 43, "newPassword": "newpassword123"},
        )
        malformedResponse = client.post(
            "/api/v1/auth/password-reset/complete",
            json={"token": "short", "newPassword": "short"},
        )

    assert invalidResponse.status_code == 400
    assert invalidResponse.json()["code"] == "AUTH_400_RESET_INVALID_OR_EXPIRED"
    assert invalidResponse.json()["message"] == "비밀번호 재설정 링크가 올바르지 않거나 만료되었습니다"
    assert malformedResponse.status_code == 422
    assert malformedResponse.json()["code"] == "AUTH_422_INVALID_INPUT"


def testPasswordChangeCallsServiceExactlyAndClearsCookiesWithoutTokens(monkeypatch):
    allowLocalOrigin(monkeypatch)
    calls = []
    rateLimitEvents = []
    reservationHandle = object()

    async def captureReservation(request, username=None, *, namespace):
        rateLimitEvents.append(("reserve", username, namespace))
        return None, reservationHandle

    async def captureFinalization(handle, *, keep):
        rateLimitEvents.append(("finalize", handle, keep))
        return True

    async def change(userId, payload):
        calls.append((userId, payload))
        return {"changed": True}, None

    monkeypatch.setattr(AuthRouter, "reserveRateLimit", captureReservation)
    monkeypatch.setattr(AuthRouter, "finalizeRateLimitReservation", captureFinalization)
    monkeypatch.setattr(AuthService, "changePassword", change)
    monkeypatch.setattr(AuthConfig, "accessCookieName", "access_token")
    monkeypatch.setattr(AuthConfig, "refreshCookieName", "refresh_token")

    with TestClient(makeAuthenticatedApp()) as client:
        client.cookies.set("access_token", "old-access")
        client.cookies.set("refresh_token", "old-refresh")
        response = client.post(
            "/api/v1/auth/password-change",
            headers=WEB_ORIGIN_HEADERS,
            json={"currentPassword": "password123", "newPassword": "newpassword123"},
        )

    assert calls == [
        (
            "demo@example.com",
            {"currentPassword": "password123", "newPassword": "newpassword123"},
        )
    ]
    assert rateLimitEvents == [
        ("reserve", "demo@example.com", "auth.password_change"),
        ("finalize", reservationHandle, False),
    ]
    assert response.status_code == 200
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.json()["result"] == {"changed": True}
    assert "token" not in response.text.lower()
    deletedCookies = response.headers.get_list("set-cookie")
    assert len(deletedCookies) == 2
    assert all("max-age=0" in cookie.lower() for cookie in deletedCookies)


def testPasswordChangeMismatchPrechecksCanonicalUserAndIpThenCommits(monkeypatch):
    allowLocalOrigin(monkeypatch)
    events = []
    reservationHandle = object()

    async def captureReservation(request, username=None, *, namespace):
        events.append(("reserve", request.client.host, username, namespace))
        return None, reservationHandle

    async def captureFinalization(handle, *, keep):
        events.append(("finalize", handle, keep))
        return True

    async def reject(userId, payload):
        events.append(("service", userId, payload["currentPassword"]))
        return None, "AUTH_400_CURRENT_PASSWORD_INVALID"

    monkeypatch.setattr(AuthRouter, "reserveRateLimit", captureReservation)
    monkeypatch.setattr(AuthRouter, "finalizeRateLimitReservation", captureFinalization)
    monkeypatch.setattr(AuthService, "changePassword", reject)

    with TestClient(makeAuthenticatedApp("  DEMO@EXAMPLE.COM  ")) as client:
        response = client.post(
            "/api/v1/auth/password-change",
            headers=WEB_ORIGIN_HEADERS,
            json={"currentPassword": "wrong-password", "newPassword": "newpassword123"},
        )

    assert response.status_code == 400
    assert response.json()["code"] == "AUTH_400_CURRENT_PASSWORD_INVALID"
    assert response.json()["message"] == "현재 비밀번호가 올바르지 않습니다"
    assert events == [
        ("reserve", "testclient", "demo@example.com", "auth.password_change"),
        ("service", "  DEMO@EXAMPLE.COM  ", "wrong-password"),
        ("finalize", reservationHandle, True),
    ]


def testPasswordChangeRejectsOriginMediaMalformedAndUnknownFieldsBeforeService(monkeypatch):
    allowLocalOrigin(monkeypatch)
    calls = []

    async def change(userId, payload):
        calls.append((userId, payload))
        return {"changed": True}, None

    monkeypatch.setattr(AuthService, "changePassword", change)
    app = makeAuthenticatedApp()
    validPayload = {"currentPassword": "password123", "newPassword": "newpassword123"}

    with TestClient(app) as client:
        missingOrigin = client.post("/api/v1/auth/password-change", json=validPayload)
        deniedOrigin = client.post(
            "/api/v1/auth/password-change",
            headers={"Origin": "https://evil.example"},
            json=validPayload,
        )
        wrongMedia = client.post(
            "/api/v1/auth/password-change",
            headers={**WEB_ORIGIN_HEADERS, "Content-Type": "text/plain"},
            content="not-json",
        )
        malformed = client.post(
            "/api/v1/auth/password-change",
            headers={**WEB_ORIGIN_HEADERS, "Content-Type": "application/json"},
            content="{",
        )
        unknown = client.post(
            "/api/v1/auth/password-change",
            headers=WEB_ORIGIN_HEADERS,
            json={**validPayload, "userId": "other@example.com"},
        )

    assert missingOrigin.status_code == 403
    assert deniedOrigin.status_code == 403
    for response in (wrongMedia, malformed, unknown):
        assert response.status_code == 422
        assert response.json()["code"] == "AUTH_422_INVALID_INPUT"
    assert calls == []


def testPasswordChangeRejectsUnauthenticatedBeforeServiceWithStandardHeaders(monkeypatch):
    from fastapi import HTTPException
    from server import httpExceptionHandler

    calls = []

    async def change(userId, payload):
        calls.append((userId, payload))
        return {"changed": True}, None

    monkeypatch.setattr(AuthService, "changePassword", change)
    app = makeApp()
    app.add_exception_handler(HTTPException, httpExceptionHandler)

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/password-change",
            headers=WEB_ORIGIN_HEADERS,
            json={"currentPassword": "password123", "newPassword": "newpassword123"},
        )

    assert response.status_code == 401
    assert response.headers.get("WWW-Authenticate") == "Bearer"
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.json()["status"] is False
    assert response.json()["code"] == "AUTH_401_UNAUTHORIZED"
    assert calls == []


def testPasswordChangeMapsExpectedAndUnexpectedServiceErrorsSafely(monkeypatch):
    allowLocalOrigin(monkeypatch)
    rateLimitEvents = []
    reservationSequence = {"value": 0}

    async def captureReservation(request, username=None, *, namespace):
        reservationSequence["value"] += 1
        handle = f"reservation-{reservationSequence['value']}"
        rateLimitEvents.append(("reserve", username, namespace, handle))
        return None, handle

    async def captureFinalization(handle, *, keep):
        rateLimitEvents.append(("finalize", handle, keep))
        return True

    async def change(userId, payload):
        assert userId == "demo@example.com"
        errorByPassword = {
            "wrong-password": "AUTH_400_CURRENT_PASSWORD_INVALID",
            "short": "AUTH_422_INVALID_INPUT",
            "db-not-ready": "AUTH_503_DB_NOT_READY",
            "internal": "INTERNAL_DATABASE_DETAIL",
        }
        return None, errorByPassword[payload["currentPassword"]]

    monkeypatch.setattr(AuthRouter, "reserveRateLimit", captureReservation)
    monkeypatch.setattr(AuthRouter, "finalizeRateLimitReservation", captureFinalization)
    monkeypatch.setattr(AuthService, "changePassword", change)
    app = makeAuthenticatedApp()

    with TestClient(app) as client:
        responses = {
            currentPassword: client.post(
                "/api/v1/auth/password-change",
                headers=WEB_ORIGIN_HEADERS,
                json={"currentPassword": currentPassword, "newPassword": "newpassword123"},
            )
            for currentPassword in ("wrong-password", "short", "db-not-ready", "internal")
        }

    expected = {
        "wrong-password": (400, "AUTH_400_CURRENT_PASSWORD_INVALID"),
        "short": (422, "AUTH_422_INVALID_INPUT"),
        "db-not-ready": (503, "AUTH_503_DB_NOT_READY"),
        "internal": (500, "AUTH_500_PASSWORD_CHANGE_FAILED"),
    }
    for currentPassword, (statusCode, responseCode) in expected.items():
        response = responses[currentPassword]
        assert response.status_code == statusCode
        assert response.headers.get("Cache-Control") == "no-store"
        assert response.json()["code"] == responseCode
        assert "INTERNAL_DATABASE_DETAIL" not in response.text
    assert rateLimitEvents == [
        ("reserve", "demo@example.com", "auth.password_change", "reservation-1"),
        ("finalize", "reservation-1", True),
        ("reserve", "demo@example.com", "auth.password_change", "reservation-2"),
        ("finalize", "reservation-2", False),
        ("reserve", "demo@example.com", "auth.password_change", "reservation-3"),
        ("finalize", "reservation-3", False),
        ("reserve", "demo@example.com", "auth.password_change", "reservation-4"),
        ("finalize", "reservation-4", False),
    ]


def testPasswordChangeReleasesReservationWhenServiceRaises(monkeypatch):
    allowLocalOrigin(monkeypatch)
    reservationHandle = object()
    finalizations = []

    async def captureReservation(request, username=None, *, namespace):
        return None, reservationHandle

    async def captureFinalization(handle, *, keep):
        finalizations.append((handle, keep))
        return True

    async def explode(userId, payload):
        raise RuntimeError("unexpected password-change failure")

    monkeypatch.setattr(AuthRouter, "reserveRateLimit", captureReservation)
    monkeypatch.setattr(AuthRouter, "finalizeRateLimitReservation", captureFinalization)
    monkeypatch.setattr(AuthService, "changePassword", explode)

    try:
        with TestClient(makeAuthenticatedApp()) as client:
            client.post(
                "/api/v1/auth/password-change",
                headers=WEB_ORIGIN_HEADERS,
                json={"currentPassword": "password123", "newPassword": "newpassword123"},
            )
    except RuntimeError as exc:
        assert str(exc) == "unexpected password-change failure"
    else:
        raise AssertionError("service exception must escape the test app")

    assert finalizations == [(reservationHandle, False)]




def testPasswordResetMailFailureDoesNotChangePublicRequestResponse(monkeypatch):
    async def createToken(email, tokenHash, createdAtMs, expiresAtMs):
        assert len(tokenHash) == 64
        return email

    def failDelivery(_recipient, _rawToken):
        raise RuntimeError("smtp unavailable")

    logCalls = []
    monkeypatch.setattr(AuthService, "createPasswordResetTokenInTransaction", createToken)
    monkeypatch.setattr(AuthService.PasswordResetMail, "sendPasswordReset", failDelivery)
    monkeypatch.setattr(AuthService.logger, "error", lambda *args, **kwargs: logCalls.append(args))
    monkeypatch.setattr(AuthRouter, "checkRateLimit", allowRequest)

    with TestClient(makeApp()) as client:
        response = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "demo@example.com"},
        )

    assert response.status_code == 200
    assert response.json()["result"] == {"accepted": True}
    assert logCalls
    assert all("smtp unavailable" not in repr(call) for call in logCalls)


def testPasswordResetRequestSchedulesOneBackgroundTaskForEveryValidEmail(monkeypatch):
    processed = []

    async def captureProcessing(email):
        processed.append(email)

    monkeypatch.setattr(AuthService, "processPasswordResetRequest", captureProcessing)
    monkeypatch.setattr(AuthRouter, "checkRateLimit", allowRequest)

    with TestClient(makeApp()) as client:
        existing = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "exists@example.com"},
        )
        missing = client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "missing@example.com"},
        )

    assert existing.status_code == missing.status_code == 200
    assert existing.json() == missing.json()
    assert processed == ["exists@example.com", "missing@example.com"]
