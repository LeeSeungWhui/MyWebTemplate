import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from lib import OriginPolicy, RateLimit
from lib.ServiceError import ServiceError, buildServiceErrorResponse
from router import AuthRouter
from service import AuthService


ALLOWED_ORIGIN = "http://localhost:3000"
WEB_ORIGIN_HEADERS = {"Origin": ALLOWED_ORIGIN}


def makeApp() -> FastAPI:
    app = FastAPI()
    app.include_router(AuthRouter.router)
    app.exception_handler(ServiceError)(buildServiceErrorResponse)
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


def tokenPayload(*, remember: bool = False) -> dict:
    return {
        "accessToken": "access-token",
        "refreshToken": "refresh-token",
        "tokenType": "bearer",
        "expiresIn": 3600,
        "refreshExpiresIn": 604800,
        "remember": remember,
    }


@pytest.fixture(autouse=True)
def limits(monkeypatch):
    """Admit every attempt and record the charged identity, without a database."""
    charges = []

    async def consume(request, username, namespace):
        charges.append((username, namespace))
        return ()

    async def refund(slots):
        assert slots == ()

    monkeypatch.setattr(AuthRouter, "consumeRateLimit", consume)
    monkeypatch.setattr(RateLimit, "consumeRateLimit", consume)
    monkeypatch.setattr(RateLimit, "refundRateLimit", refund)
    return charges


@pytest.fixture(autouse=True)
def allowLocalOrigin(monkeypatch):
    policy = OriginPolicy.OriginPolicy((ALLOWED_ORIGIN,), None, True)
    monkeypatch.setattr(OriginPolicy, "getOriginPolicy", lambda: policy)


def testAuthOperationsChargeCanonicalNamespacedAccount(monkeypatch, limits):
    async def rejectLogin(credentials):
        raise ServiceError("AUTH_401_INVALID")

    async def fakeSignup(payload, idempotencyKey=None):
        return {"userId": "demo@example.com", "userNm": "Demo"}

    async def fakePasswordChange(userId, payload):
        assert userId == "  DEMO@EXAMPLE.COM  "
        return {"changed": True}

    monkeypatch.setattr(AuthService, "login", rejectLogin)
    monkeypatch.setattr(AuthService, "signup", fakeSignup)
    monkeypatch.setattr(AuthService, "changePassword", fakePasswordChange)
    account = "  DEMO@EXAMPLE.COM  "
    with TestClient(makeAuthenticatedApp(account), headers=WEB_ORIGIN_HEADERS) as client:
        responses = [client.post(f"/api/v1/auth/{path}", json=body) for path, body in (
            ("app/login", {"username": account, "password": "wrongpass"}),
            ("signup", {"userNm": "Demo", "emailTxt": account, "password": "password123"}),
            ("password-reset/request", {"email": account}),
            ("password-change", {"currentPassword": "password123", "newPassword": "newpassword123"}),
        )]
    assert [response.status_code for response in responses] == [401, 201, 200, 200]
    assert limits == [("demo@example.com", f"auth.{name}") for name in ("login", "signup", "password_reset", "password_change")]


def testJsonMediaTypeAndSuppliedWebOriginPolicy(monkeypatch):
    async def fakeLogin(credentials):
        return tokenPayload()

    async def fakeRevoke(_):
        return None

    monkeypatch.setattr(AuthService, "login", fakeLogin)
    monkeypatch.setattr(AuthService, "revokeRefreshToken", fakeRevoke)

    loginBody = '{"username":"demo@demo.demo","password":"password123"}'
    hostileBodies = {
        "/api/v1/auth/signup": '{"userNm":"Demo","emailTxt":"demo@example.com","password":"password123"}',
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


def testPasswordChangeRejectsOriginMediaMalformedAndUnknownFieldsBeforeService(monkeypatch):
    calls = []

    async def change(userId, payload):
        calls.append((userId, payload))
        return {"changed": True}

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

    assert missingOrigin.status_code == deniedOrigin.status_code == 403
    assert missingOrigin.json()["code"] == "AUTH_403_ORIGIN_REQUIRED"
    assert deniedOrigin.json()["code"] == "AUTH_403_ORIGIN_DENIED"
    for response in (wrongMedia, malformed, unknown):
        assert response.status_code == 422
        assert response.json()["code"] == "AUTH_422_INVALID_INPUT"
    assert calls == []


def testPasswordResetMailFailureDoesNotChangePublicRequestResponse(monkeypatch):
    async def createToken(email, tokenHashId, insertDt, expireDt):
        assert len(tokenHashId) == 64
        return email

    def failDelivery(_recipient, _rawToken):
        raise RuntimeError("smtp unavailable")

    logCalls = []
    monkeypatch.setattr(AuthService, "createPasswordResetTokenInTransaction", createToken)
    monkeypatch.setattr(AuthService.PasswordResetMail, "sendPasswordReset", failDelivery)
    monkeypatch.setattr(AuthService.logger, "error", lambda *args, **kwargs: logCalls.append(args))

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
