"""The FastAPI-generated SDK contract and the public HTTP boundary stay in sync."""

import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from lib.Auth import AuthConfig, getCurrentUser
from service.DashboardService import ALLOWED_SORT_ORDER, DASHBOARD_STATUS_ORDER
from service.SampleService import SAMPLE_ADMIN_ROLE_ORDER, SAMPLE_ADMIN_STATUS_ORDER


CONTRACT_PATH = Path(__file__).resolve().parents[2] / "docs/contracts/api-v1.openapi.json"


def resolveSchema(document, schema):
    if ref := schema.get("$ref"):
        return document["components"]["schemas"][ref.rsplit("/", 1)[1]]
    return schema


def testOpenapiContractMatchesNativeAppAndHttpEndpoint():
    from server import app

    schema = app.openapi()
    assert schema == json.loads(CONTRACT_PATH.read_text(encoding="utf-8"))
    assert {"url": "http://127.0.0.1:4101"} in schema["servers"]
    client = TestClient(app)
    try:
        response = client.get("/openapi.json")
    finally:
        client.close()
    assert response.status_code == 200
    assert response.json() == schema


def testOpenapiProtectedRoutesAndWireModels():
    from server import app

    document = app.openapi()
    paths = document["paths"]
    components = document["components"]["schemas"]
    assert not {"HTTPValidationError", "ValidationError"} & components.keys()
    assert components["DashboardItem"]["properties"]["status"]["enum"] == list(DASHBOARD_STATUS_ORDER)
    assert components["DashboardListMeta"]["properties"]["sort"]["enum"] == list(ALLOWED_SORT_ORDER)
    assert components["SampleAdminUserItem"]["properties"]["role"]["enum"] == list(SAMPLE_ADMIN_ROLE_ORDER)
    assert components["SampleAdminUserItem"]["properties"]["status"]["enum"] == list(SAMPLE_ADMIN_STATUS_ORDER)

    requestRoutes = {
        ("/api/v1/profile/me", "put"): ("ProfileUpdateRequest", 200),
        ("/api/v1/dashboard", "post"): ("DashboardWriteRequest", 201),
        ("/api/v1/dashboard/{dataId}", "put"): ("DashboardPatchRequest", 200),
        ("/api/v1/auth/app/login", "post"): ("AuthAppLoginRequest", 200),
        ("/api/v1/auth/signup", "post"): ("AuthSignupRequest", 201),
        ("/api/v1/auth/password-change", "post"): ("PasswordChangeRequest", 200),
        ("/api/v1/auth/app/refresh", "post"): ("AuthAppRefreshRequest", 200),
        ("/api/v1/sample/tasks", "post"): ("SampleTaskWriteRequest", 201),
        ("/api/v1/sample/tasks/{taskId}", "put"): ("SampleTaskPatchRequest", 200),
        ("/api/v1/sample/forms", "post"): ("SampleFormSubmitRequest", 201),
        ("/api/v1/sample/admin/users", "post"): ("SampleAdminUserWriteRequest", 201),
        ("/api/v1/sample/admin/users/{userId}", "put"): ("SampleAdminUserPatchRequest", 200),
        ("/api/v1/sample/admin/settings", "put"): ("SampleAdminSettingsUpdateRequest", 200),
    }
    requestRoutes.update({
        (f"/api/v1/auth/{alias}", "post"): ("PasswordResetRequest", 200)
        for alias in ("passwordResetRequest", "passwordReset/request", "password-reset/request")
    })
    requestRoutes.update({
        (f"/api/v1/auth/{alias}", "post"): ("PasswordResetCompleteRequest", 200)
        for alias in ("passwordResetComplete", "password-reset/complete")
    })
    for (path, method), (name, status) in requestRoutes.items():
        operation = paths[path][method]
        assert operation["requestBody"]["required"] is True
        body = operation["requestBody"]["content"]["application/json"]["schema"]
        assert body["$ref"].endswith(f"/{name}")
        assert resolveSchema(document, body)["additionalProperties"] is False
        success = operation["responses"][str(status)]
        assert success["headers"]["Cache-Control"]["schema"]["example"] == "no-store"
        envelope = resolveSchema(document, success["content"]["application/json"]["schema"])
        assert {"status", "message", "result"} <= set(envelope["required"])
        errors = resolveSchema(document, operation["responses"]["422"]["content"]["application/json"]["schema"])
        assert {"status", "message", "code"} <= set(errors["required"])

    for path in ("/api/v1/auth/me", "/api/v1/profile/me", "/api/v1/dashboard", "/api/v1/dashboard/stats"):
        assert paths[path]["get"]["security"]
    for path in ("/api/v1/auth/signup", "/api/v1/sample/tasks", "/api/v1/dashboard"):
        assert any(p["name"] == "Idempotency-Key" and p["in"] == "header" for p in paths[path]["post"]["parameters"])
    assert "content" not in paths["/api/v1/auth/app/logout"]["post"]["responses"]["204"]
    for operation in ("login", "refresh", "logout"):
        retired = paths[f"/api/v1/auth/{operation}"]["post"]
        assert "requestBody" not in retired and set(retired["responses"]) == {"410"}
        assert set(retired["responses"]["410"]["headers"]) == {"Cache-Control"}
    assert not any(path.startswith("/internal/") for path in paths)
    assert "required" not in paths["/api/v1/auth/app/logout"]["post"]["requestBody"]
    assert {"accessToken", "refreshToken"} <= set(components["AuthAppTokenResult"]["required"])

    passwordChange = paths["/api/v1/auth/password-change"]["post"]
    assert {item["name"] for item in passwordChange["parameters"]} == {"Origin", "Referer"}
    assert "Set-Cookie" in passwordChange["responses"]["200"]["headers"]
    assert "Retry-After" in passwordChange["responses"]["429"]["headers"]
    assert set(components["PasswordChangeResult"]["properties"]) == {"changed"}
    assert components["PasswordChangeRequest"]["properties"]["newPassword"]["minLength"] == 8

    readyz = paths["/readyz"]["get"]["responses"]
    readyError = resolveSchema(document, readyz["503"]["content"]["application/json"]["schema"])
    readyResult = resolveSchema(document, readyError["properties"]["result"])
    assert readyResult["properties"]["db"]["anyOf"][0]["enum"] == ["up", "down", "skipped"]
    healthz = paths["/healthz"]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    assert set(resolveSchema(document, healthz)["required"]) == {"status", "message", "result"}


def testInvalidBodiesStayMaskedAndKeepLegacyCodes(monkeypatch):
    from server import app

    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: SimpleNamespace(username="fixture"))
    marker = "synthetic-do-not-echo"
    client = TestClient(app)
    cases = (
        ("POST", "/api/v1/auth/app/login", {"username": "fixture", "password": marker, "rememberMe": 1}, "AUTH_422_INVALID_INPUT"),
        ("POST", "/api/v1/auth/password-reset/complete", {"token": marker, "newPassword": []}, "AUTH_422_INVALID_INPUT"),
        ("PUT", "/api/v1/profile/me", {"notifyEmail": 1, marker: True}, "AUTH_422_INVALID_INPUT"),
        ("POST", "/api/v1/dashboard", {"title": marker, "status": "ready", "amount": True}, "DASH_422_INVALID_INPUT"),
        ("POST", "/api/v1/sample/tasks", {"title": marker, "status": "ready", "amount": "1"}, "SAMPLE_422_INVALID_INPUT"),
    )
    try:
        for method, path, payload, code in cases:
            response = client.request(method, path, json=payload)
            assert response.status_code == 422
            assert response.json()["code"] == code
            assert response.json()["requestId"] == response.headers["X-Request-Id"]
            assert response.headers["Cache-Control"] == "no-store"
            assert {"result", "detail", "input", "ctx"}.isdisjoint(response.json())
            assert marker not in response.text and "Traceback" not in response.text

        query = client.get("/api/v1/dashboard", params={"page": marker})
        assert query.status_code == 422 and query.json()["code"] == "VALID_422_REQUEST"
        assert set(query.json()["result"]["detail"][0]) == {"loc", "msg", "type"}
        assert marker not in query.text
    finally:
        client.close()


@pytest.fixture
def publicApiClient():
    """Exercise the public ASGI app without starting its lifespan or connecting to PostgreSQL."""
    from server import app

    client = TestClient(app)
    try:
        yield client
    finally:
        client.close()


def assertErrorEnvelope(response, status, code):
    assert response.status_code == status
    body = response.json()
    assert body["status"] is False
    assert isinstance(body["message"], str) and body["message"]
    assert body["code"] == code
    assert body["requestId"] == response.headers["X-Request-Id"]
    assert response.headers["Cache-Control"] == "no-store"


@pytest.mark.parametrize("body", (b"", b"{", b"null"))
def testRequiredAuthJsonBodyFailsSafely(publicApiClient, body):
    response = publicApiClient.post("/api/v1/auth/app/login", content=body,
                                    headers={"Content-Type": "application/json"})
    assertErrorEnvelope(response, 422, "AUTH_422_INVALID_INPUT")
    assert response.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize(("path", "code"), (
    ("/api/v1/auth/app/login", "AUTH_422_INVALID_INPUT"),
    ("/api/v1/sample/tasks", "SAMPLE_422_INVALID_INPUT"),
))
def testBrokenUtf8UsesDomainValidationEnvelope(publicApiClient, path, code):
    response = publicApiClient.post(path, content=b'{"value":"\xff"}',
                                    headers={"Content-Type": "application/json"})
    assertErrorEnvelope(response, 422, code)
    assert "result" not in response.json()


def testExcessiveJsonNestingUsesDomainValidationEnvelope(publicApiClient):
    depth = 500_001
    body = b"[" * depth + b"0" + b"]" * depth
    with pytest.raises(RecursionError):
        json.loads(body)
    response = publicApiClient.post("/api/v1/auth/app/login", content=body,
                                    headers={"Content-Type": "application/json"})
    assertErrorEnvelope(response, 422, "AUTH_422_INVALID_INPUT")
    assert "result" not in response.json()


@pytest.mark.parametrize(("method", "path", "status", "code"), (
    ("GET", "/api/v1/no-such-route", 404, "HTTP_404_NOT_FOUND"),
    ("POST", "/healthz", 405, "HTTP_405"),
))
def testStarletteErrorsKeepEnvelopeAndProtocolHeaders(publicApiClient, method, path, status, code):
    response = publicApiClient.request(method, path)
    assertErrorEnvelope(response, status, code)
    if status == 405:
        assert "GET" in response.headers["Allow"]


@pytest.mark.parametrize(("method", "path"), (
    ("PUT", "/api/v1/profile/me"),
    ("POST", "/api/v1/dashboard"),
    ("PUT", "/api/v1/dashboard/1"),
    ("POST", "/api/v1/auth/password-change"),
))
@pytest.mark.parametrize("body", (b"{", b'{"value":"\xff"}'))
def testMalformedProtectedRequestStillRequiresAuthentication(publicApiClient, monkeypatch, method, path, body):
    monkeypatch.setattr(AuthConfig, "tokenEnable", True)
    response = publicApiClient.request(method, path, content=body,
                                       headers={"Content-Type": "application/json"})
    assertErrorEnvelope(response, 401, "AUTH_401_UNAUTHORIZED")
    assert response.headers["WWW-Authenticate"] == "Bearer"


def testOversizeJsonIntegerKeepsAuthPrecedenceAndDomainError(publicApiClient, monkeypatch):
    from server import app

    body = b'{"currentPassword":"old-secret","newPassword":' + b"1" * 4301 + b"}"
    with pytest.raises(ValueError):
        json.loads(body)
    path = "/api/v1/auth/password-change"
    headers = {"Content-Type": "application/json", "Origin": "http://localhost:3000"}
    monkeypatch.setattr(AuthConfig, "tokenEnable", True)
    anonymous = publicApiClient.post(path, content=body, headers=headers)
    assertErrorEnvelope(anonymous, 401, "AUTH_401_UNAUTHORIZED")
    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: SimpleNamespace(username="fixture"))
    authenticated = publicApiClient.post(path, content=body, headers=headers)
    assertErrorEnvelope(authenticated, 422, "AUTH_422_INVALID_INPUT")
    assert "old-secret" not in authenticated.text


@pytest.mark.parametrize("operation", ("login", "refresh", "logout"))
def testPublicRawCookieRoutesAreGone(publicApiClient, operation):
    response = publicApiClient.post(
        f"/api/v1/auth/{operation}", content=b"{",
        headers={"Content-Type": "application/json", "Cookie": "refresh_token=legacy", "Origin": "https://denied.example"},
    )
    assertErrorEnvelope(response, 410, "AUTH_410_WEB_COOKIE_RETIRED")
    assert not response.headers.get_list("Set-Cookie")


@pytest.mark.parametrize("operation", ("login", "authorize", "logout", "revoke-all"))
def testPublicListenerDoesNotRegisterPrivateSessionRoutes(publicApiClient, operation):
    response = publicApiClient.post(f"/internal/bff-session/{operation}")
    assertErrorEnvelope(response, 404, "HTTP_404_NOT_FOUND")


@pytest.mark.parametrize(("mediaType", "reachesService"), (
    ("text/plain", False),
    (None, False),
    ("application/x-www-form-urlencoded", False),
    ("application/json", True),
    ("application/problem+json; charset=utf-8", True),
))
def testAuthRequiresJsonMediaTypeEvenWithValidPayload(publicApiClient, monkeypatch, mediaType, reachesService):
    from router import AuthRouter
    from service import AuthService

    credentials = {"username": "fixture", "password": "synthetic-pass", "rememberMe": False}
    calls = []

    async def reserve(request, username, *, namespace):
        if not reachesService:
            pytest.fail("Invalid media type reached rate-limit/service flow")
        return None, None

    async def login(payload, rememberMe):
        if not reachesService:
            pytest.fail("Invalid media type reached the login service")
        calls.append((payload, rememberMe))
        return None

    monkeypatch.setattr(AuthRouter, "reserveRateLimit", reserve)
    monkeypatch.setattr(AuthService, "login", login)
    response = publicApiClient.post("/api/v1/auth/app/login", content=json.dumps(credentials),
                                    headers={"Content-Type": mediaType} if mediaType else {})
    if reachesService:
        assertErrorEnvelope(response, 401, "AUTH_401_INVALID")
        assert calls == [(credentials, False)]
    else:
        assertErrorEnvelope(response, 422, "AUTH_422_INVALID_INPUT")
        assert not calls


def testResponseValidationLogsOnlyStructuralMetadata(publicApiClient, monkeypatch, caplog):
    from service import SampleService

    syntheticPii = "r2-validation-person@example.invalid"
    syntheticToken = "r2-validation-do-not-log-token"
    syntheticKey = "r2-validation-do-not-log-key"

    async def invalidOverview():
        return {"taskCount": syntheticPii, "adminUserCount": syntheticToken,
                "formSubmissionCount": 0, syntheticKey: "extra"}

    monkeypatch.setattr(SampleService, "getSampleOverview", invalidOverview)
    response = publicApiClient.get("/api/v1/sample/overview")
    assertErrorEnvelope(response, 500, "HTTP_500_INTERNAL")
    assert all(value not in response.text + caplog.text for value in (syntheticPii, syntheticToken, syntheticKey))
    records = [record for record in caplog.records if '"response_validation_failed"' in record.getMessage()]
    assert len(records) == 1 and not records[0].exc_info
    event = json.loads(records[0].getMessage())
    assert event["requestId"] == response.headers["X-Request-Id"]
    assert {item["type"] for item in event["errors"]} == {"int_type", "extra_forbidden"}
    assert all(item["loc"] == ["response", "result"] and set(item) == {"loc", "type"}
               for item in event["errors"])
