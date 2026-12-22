"""Pin the public HTTP surface independently of FastAPI's development docs."""

import json
from types import SimpleNamespace
from unittest.mock import ANY, AsyncMock

import pytest
from fastapi.routing import APIRoute, iter_route_contexts
from fastapi.testclient import TestClient

from lib.Auth import AuthConfig, getCurrentUser
from service.DashboardService import ALLOWED_SORT_ORDER, DASHBOARD_STATUS_ORDER
from service.SampleService import SAMPLE_ADMIN_ROLE_ORDER, SAMPLE_ADMIN_STATUS_ORDER


# Includes legacy aliases, samples and transaction routes in the test app only.
PUBLIC_OPERATIONS = {
    ("GET", "/healthz"): ("healthz_healthz_get", {200}),
    ("GET", "/readyz"): ("readyz_readyz_get", {200, 503}),
    ("POST", "/api/v1/auth/login"): ("login_api_v1_auth_login_post", {410}),
    ("POST", "/api/v1/auth/refresh"): ("refresh_api_v1_auth_refresh_post", {410}),
    ("POST", "/api/v1/auth/logout"): ("logout_api_v1_auth_logout_post", {410}),
    ("POST", "/api/v1/auth/signup"): ("signup_api_v1_auth_signup_post", {201, 400, 403, 409, 422, 429, 500, 503}),
    ("POST", "/api/v1/auth/passwordResetRequest"): (
        "requestPasswordReset_api_v1_auth_passwordResetRequest_post", {200, 400, 403, 422, 429, 500, 503}),
    ("POST", "/api/v1/auth/passwordReset/request"): (
        "requestPasswordReset_api_v1_auth_passwordReset_request_post", {200, 400, 403, 422, 429, 500, 503}),
    ("POST", "/api/v1/auth/password-reset/request"): (
        "requestPasswordReset_api_v1_auth_password_reset_request_post", {200, 400, 403, 422, 429, 500, 503}),
    ("POST", "/api/v1/auth/passwordResetComplete"): (
        "completePasswordReset_api_v1_auth_passwordResetComplete_post", {200, 400, 403, 422, 500, 503}),
    ("POST", "/api/v1/auth/password-reset/complete"): (
        "completePasswordReset_api_v1_auth_password_reset_complete_post", {200, 400, 403, 422, 500, 503}),
    ("POST", "/api/v1/auth/password-change"): (
        "changePassword_api_v1_auth_password_change_post", {200, 400, 401, 403, 422, 429, 500, 503}),
    ("GET", "/api/v1/auth/me"): ("me_api_v1_auth_me_get", {200, 401, 503}),
    ("POST", "/api/v1/auth/app/login"): ("appLogin_api_v1_auth_app_login_post", {200, 400, 401, 422, 429, 503}),
    ("POST", "/api/v1/auth/app/refresh"): ("appRefresh_api_v1_auth_app_refresh_post", {200, 400, 401, 422, 503}),
    ("POST", "/api/v1/auth/app/logout"): ("appLogout_api_v1_auth_app_logout_post", {204, 400, 422, 503}),
    ("GET", "/api/v1/dashboard"): ("listDataTemplates_api_v1_dashboard_get", {200, 401, 422, 503}),
    ("POST", "/api/v1/dashboard"): ("createDataTemplate_api_v1_dashboard_post", {201, 400, 401, 409, 422, 500, 503}),
    ("GET", "/api/v1/dashboard/stats"): ("dataTemplateStats_api_v1_dashboard_stats_get", {200, 401, 503}),
    ("GET", "/api/v1/dashboard/{dataNo}"): (
        "getDataTemplateDetail_api_v1_dashboard__dataNo__get", {200, 401, 404, 422, 503}),
    ("POST", "/api/v1/dashboard/{dataNo}/update"): (
        "updateDataTemplate_api_v1_dashboard__dataNo__update_post", {200, 400, 401, 404, 422, 503}),
    ("POST", "/api/v1/dashboard/{dataNo}/delete"): (
        "deleteDataTemplate_api_v1_dashboard__dataNo__delete_post", {200, 401, 404, 415, 422, 503}),
    ("GET", "/api/v1/profile/me"): ("getMyProfile_api_v1_profile_me_get", {200, 401, 404, 503}),
    ("POST", "/api/v1/profile/me/update"): (
        "updateMyProfile_api_v1_profile_me_update_post", {200, 400, 401, 404, 422, 503}),
    ("GET", "/api/v1/sample/overview"): ("getSampleOverview_api_v1_sample_overview_get", {200, 503}),
    ("GET", "/api/v1/sample/dashboard"): ("getSampleDashboard_api_v1_sample_dashboard_get", {200, 503}),
    ("GET", "/api/v1/sample/tasks"): ("listSampleTasks_api_v1_sample_tasks_get", {200, 422, 503}),
    ("POST", "/api/v1/sample/tasks"): ("createSampleTask_api_v1_sample_tasks_post", {201, 400, 409, 422, 500, 503}),
    ("GET", "/api/v1/sample/tasks/{taskId}"): ("getSampleTaskDetail_api_v1_sample_tasks__taskId__get", {200, 404, 422, 503}),
    ("POST", "/api/v1/sample/tasks/{taskId}/update"): (
        "updateSampleTask_api_v1_sample_tasks__taskId__update_post", {200, 400, 404, 422, 503}),
    ("POST", "/api/v1/sample/tasks/{taskId}/delete"): (
        "deleteSampleTask_api_v1_sample_tasks__taskId__delete_post", {200, 403, 404, 415, 422, 503}),
    ("GET", "/api/v1/sample/forms/meta"): ("getSampleFormMeta_api_v1_sample_forms_meta_get", {200, 503}),
    ("POST", "/api/v1/sample/forms"): ("submitSampleForm_api_v1_sample_forms_post", {201, 400, 409, 422, 500, 503}),
    ("GET", "/api/v1/sample/admin/users"): ("listSampleAdminUsers_api_v1_sample_admin_users_get", {200, 422, 503}),
    ("POST", "/api/v1/sample/admin/users"): (
        "createSampleAdminUser_api_v1_sample_admin_users_post", {201, 400, 409, 422, 500, 503}),
    ("POST", "/api/v1/sample/admin/users/{userId}/update"): (
        "updateSampleAdminUser_api_v1_sample_admin_users__userId__update_post", {200, 400, 404, 422, 503}),
    ("GET", "/api/v1/sample/admin/settings"): ("getSampleAdminSettings_api_v1_sample_admin_settings_get", {200, 503}),
    ("POST", "/api/v1/sample/admin/settings/update"): (
        "updateSampleAdminSettings_api_v1_sample_admin_settings_update_post", {200, 400, 422, 503}),
    ("POST", "/api/v1/transaction/test/single"): (
        "testSingle_api_v1_transaction_test_single_post", {200, 401, 500, 503}),
    ("POST", "/api/v1/transaction/test/unique-violation"): (
        "testUniqueViolation_api_v1_transaction_test_unique_violation_post", {200, 401, 409, 500}),
}


def resolveSchema(document, schema):
    if ref := schema.get("$ref"):
        return document["components"]["schemas"][ref.rsplit("/", 1)[1]]
    return schema


def testOpenapiContractMatchesNativeAppAndHttpEndpoint(publicApiClient):
    from server import app

    schema = app.openapi()
    operations = {
        (method.upper(), path): (operation["operationId"], set(map(int, operation["responses"])))
        for path, methods in schema["paths"].items()
        for method, operation in methods.items()
    }
    assert operations == PUBLIC_OPERATIONS
    # Check mounted routes too: a cached schema can miss changes or hide duplicates.
    registered = {}
    for route in iter_route_contexts(app.routes):
        if not isinstance(route.original_route, APIRoute) or (route.path or "").startswith("/__test__/"):
            continue
        for method in route.methods or ():
            key = (method, route.path)
            assert key not in registered, key
            registered[key] = (route.unique_id, {route.status_code or 200, *map(int, route.responses)})
    assert registered == PUBLIC_OPERATIONS
    assert {"url": "http://127.0.0.1:4101"} in schema["servers"]
    response = publicApiClient.get("/openapi.json")
    assert response.status_code == 200
    assert response.json() == schema
    assert publicApiClient.get("/healthz").status_code == 200


def testOpenapiProtectedRoutesAndWireModels():
    from server import app

    document = app.openapi()
    paths = document["paths"]
    components = document["components"]["schemas"]
    assert not {"HTTPValidationError", "ValidationError"} & components.keys()
    assert components["DashboardItem"]["properties"]["statCd"]["enum"] == list(DASHBOARD_STATUS_ORDER)
    assert set(components["DashboardItem"]["required"]) == {
        "dataNo", "dataNm", "dataDesc", "statCd", "amt", "tagJson", "regDt",
    }
    assert set(components["DashboardDeleteResult"]["properties"]) == {"dataNo"}
    assert set(components["DashboardWriteRequest"]["required"]) == {"dataNm", "statCd"}
    for name in ("DashboardWriteRequest", "DashboardPatchRequest"):
        assert set(components[name]["properties"]) == {"dataNm", "statCd", "dataDesc", "amt", "tagJson"}
    for owner, row, key in (
        ("SampleDashboardResult", "DashboardStatsItem", "status"),
        ("DashboardStatsResult", "DashboardStatusSummaryItem", "statCd"),
    ):
        ref = components[owner]["properties"]["statusSummaryList"]["items"]["$ref"]
        assert ref == f"#/components/schemas/{row}"
        assert set(components[row]["properties"]) == {key, "count", "amountSum"}
    dashboard = paths["/api/v1/dashboard"]
    assert {p["name"] for p in dashboard["get"]["parameters"] if p["in"] == "query"} == {
        "q", "statCd", "size", "page", "sort",
    }
    for suffix, method in (("", "get"), ("/update", "post"), ("/delete", "post")):
        operation = paths["/api/v1/dashboard/{dataNo}" + suffix][method]
        assert [p["name"] for p in operation["parameters"] if p["in"] == "path"] == ["dataNo"]
    delete = paths["/api/v1/dashboard/{dataNo}/delete"]["post"]
    assert "requestBody" not in delete
    unsupported = delete["responses"]["415"]
    assert unsupported["headers"]["Cache-Control"]["schema"]["example"] == "no-store"
    assert unsupported["content"]["application/json"]["schema"]["$ref"] == "#/components/schemas/ErrorResponse"
    assert components["DashboardListMeta"]["properties"]["sort"]["enum"] == list(ALLOWED_SORT_ORDER)
    assert components["SampleAdminUserItem"]["properties"]["role"]["enum"] == list(SAMPLE_ADMIN_ROLE_ORDER)
    assert components["SampleAdminUserItem"]["properties"]["status"]["enum"] == list(SAMPLE_ADMIN_STATUS_ORDER)

    requestRoutes = {
        ("/api/v1/profile/me/update", "post"): ("ProfileUpdateRequest", 200),
        ("/api/v1/dashboard", "post"): ("DashboardWriteRequest", 201),
        ("/api/v1/dashboard/{dataNo}/update", "post"): ("DashboardPatchRequest", 200),
        ("/api/v1/auth/app/login", "post"): ("AuthAppLoginRequest", 200),
        ("/api/v1/auth/signup", "post"): ("AuthSignupRequest", 201),
        ("/api/v1/auth/password-change", "post"): ("PasswordChangeRequest", 200),
        ("/api/v1/auth/app/refresh", "post"): ("AuthAppRefreshRequest", 200),
        ("/api/v1/sample/tasks", "post"): ("SampleTaskWriteRequest", 201),
        ("/api/v1/sample/tasks/{taskId}/update", "post"): ("SampleTaskPatchRequest", 200),
        ("/api/v1/sample/forms", "post"): ("SampleFormSubmitRequest", 201),
        ("/api/v1/sample/admin/users", "post"): ("SampleAdminUserWriteRequest", 201),
        ("/api/v1/sample/admin/users/{userId}/update", "post"): ("SampleAdminUserPatchRequest", 200),
        ("/api/v1/sample/admin/settings/update", "post"): ("SampleAdminSettingsUpdateRequest", 200),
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
        ("POST", "/api/v1/profile/me/update", {"notifyEmail": 1, marker: True}, "AUTH_422_INVALID_INPUT"),
        ("POST", "/api/v1/dashboard", {"dataNm": marker, "statCd": "ready", "amt": True}, "DASH_422_INVALID_INPUT"),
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


def assertSuccess(response, status, expected):
    assert response.status_code == status
    body = response.json()
    assert body["status"] is True
    assert isinstance(body["message"], str) and body["message"]
    assert body["requestId"] == response.headers["X-Request-Id"]
    assert response.headers["Cache-Control"] == "no-store"
    assert body["result"] == expected


def testDashboardWireResults(publicApiClient, monkeypatch):
    from server import app
    from service import DashboardService

    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: SimpleNamespace(username="fixture"))
    item = {"dataNo": 1, "dataNm": "업무", "dataDesc": "", "statCd": "ready",
            "amt": 3, "tagJson": ["test"], "regDt": None}
    query = {"q": "한글 & ?", "statCd": "ready", "page": 2, "size": 1, "sort": "data_nm_asc"}
    listing = AsyncMock(return_value={**query, "total": 2, "dataTemplateList": [item]})
    detail = AsyncMock(return_value=item)
    create = AsyncMock(return_value=item)
    monkeypatch.setattr(DashboardService, "listDataTemplates", listing)
    monkeypatch.setattr(DashboardService, "getDataTemplateDetail", detail)
    monkeypatch.setattr(DashboardService, "createDataTemplate", create)
    path = "/api/v1/dashboard"
    response = publicApiClient.get(path, params=query)
    assertSuccess(response, 200, {"dataTemplateList": [item], "listMetaObj": {**query, "totalCount": 2}})
    assert response.json()["count"] == 2
    listing.assert_awaited_once_with(userId="fixture", **query)
    assertSuccess(publicApiClient.get(path + "/1"), 200, item)
    detail.assert_awaited_once_with(1, userId="fixture")
    payload = {"dataNm": "업무", "statCd": "ready", "amt": 3, "tagJson": ["test"]}
    assertSuccess(publicApiClient.post(path, json=payload, headers={"Idempotency-Key": "task-001"}), 201, item)
    create.assert_awaited_once_with({**payload, "dataDesc": None}, userId="fixture", idempotencyKey="task-001", scope=ANY)


def testProfileWireResultsPreservePartialUpdates(publicApiClient, monkeypatch):
    from server import app
    from service import ProfileService

    user = SimpleNamespace(username="fixture")
    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: user)
    profile = {"userNo": 1, "userId": "fixture", "userNm": None, "userEml": None, "roleCd": None,
               "notifyEmail": True, "notifySms": True, "notifyPush": False}
    updated = {**profile, "notifySms": False}
    update = AsyncMock(return_value=updated)
    monkeypatch.setattr(ProfileService, "getMyProfile", AsyncMock(return_value=profile))
    monkeypatch.setattr(ProfileService, "updateMyProfile", update)
    path = "/api/v1/profile/me"
    assertSuccess(publicApiClient.get(path), 200, profile)
    assertSuccess(publicApiClient.post(path + "/update", json={"notifySms": False}), 200, updated)
    update.assert_awaited_once_with(user, {"notifySms": False})


def testAppAuthWireResultsAndEmptyLogout(publicApiClient, monkeypatch):
    from router import AuthRouter
    from service import AuthService

    result = {"accessToken": "fixture-access", "refreshToken": "fixture-refresh",
              "tokenType": "bearer", "expiresIn": 60, "refreshExpiresIn": 120}
    revoke = AsyncMock()
    monkeypatch.setattr(AuthRouter, "reserveRateLimit", AsyncMock(return_value=(None, None)))
    monkeypatch.setattr(AuthService, "login", AsyncMock(return_value={"token": {**result, "private": True}}))
    monkeypatch.setattr(AuthService, "revokeRefreshToken", revoke)
    path = "/api/v1/auth/app"
    response = publicApiClient.post(path + "/login", json={"username": "fixture", "password": "synthetic-pass"})
    assertSuccess(response, 200, result)
    assert "Set-Cookie" not in response.headers
    logout = publicApiClient.post(path + "/logout", json={"refreshToken": "fixture-refresh"})
    assert logout.status_code == 204 and logout.content == b""
    revoke.assert_awaited_once_with("fixture-refresh")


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
    ("POST", "/healthz", 405, "HTTP_405_METHOD_NOT_ALLOWED"),
))
def testStarletteErrorsKeepEnvelopeAndProtocolHeaders(publicApiClient, method, path, status, code):
    response = publicApiClient.request(method, path)
    assertErrorEnvelope(response, status, code)
    if status == 405:
        assert "GET" in response.headers["Allow"]


@pytest.mark.parametrize(("method", "path"), (
    ("POST", "/api/v1/profile/me/update"),
    ("POST", "/api/v1/dashboard"),
    ("POST", "/api/v1/dashboard/1/update"),
    ("POST", "/api/v1/dashboard/1/delete"),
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
    headers = {"Content-Type": "application/json", "Origin": "https://web.localhost:4443"}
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


def testPublicOperationsUseOnlyGetOrPostWithUniqueIds():
    from server import app

    document = app.openapi()
    methods = {method for operations in document["paths"].values() for method in operations}
    assert methods == {"get", "post"}
    operationIds = [
        operation["operationId"]
        for operations in document["paths"].values()
        for operation in operations.values()
    ]
    assert len(operationIds) == len(set(operationIds))


def testCorsAllowsOnlyGetAndPost():
    from fastapi.middleware.cors import CORSMiddleware
    from server import app

    options = [entry.kwargs for entry in app.user_middleware if entry.cls is CORSMiddleware]
    assert options and options[0]["allow_methods"] == ["GET", "POST"]


def testPrivateSessionRoutesUseOnlyGetOrPost():
    from internal.session_router import app as privateApp

    methods = {
        method
        for route in privateApp.routes
        for method in (getattr(route, "methods", None) or ())
    }
    assert methods <= {"GET", "POST"}


@pytest.mark.parametrize(("method", "path", "allow"), (
    ("PUT", "/api/v1/dashboard/1", "GET"),
    ("DELETE", "/api/v1/dashboard/1", "GET"),
    ("PUT", "/api/v1/dashboard/1/update", "POST"),
    ("DELETE", "/api/v1/dashboard/1/update", "POST"),
    ("PUT", "/api/v1/dashboard/1/delete", "POST"),
    ("DELETE", "/api/v1/dashboard/1/delete", "POST"),
    ("PUT", "/api/v1/profile/me", "GET"),
    ("PUT", "/api/v1/profile/me/update", "POST"),
    ("PUT", "/api/v1/sample/tasks/1", "GET"),
    ("DELETE", "/api/v1/sample/tasks/1", "GET"),
    ("PUT", "/api/v1/sample/admin/settings", "GET"),
    ("PUT", "/api/v1/sample/tasks/1/update", "POST"),
    ("DELETE", "/api/v1/sample/tasks/1/delete", "POST"),
    ("PUT", "/api/v1/sample/admin/users/1/update", "POST"),
    ("PUT", "/api/v1/sample/admin/settings/update", "POST"),
))
def testFormerWriteMethodsAreRejected(publicApiClient, method, path, allow):
    response = publicApiClient.request(method, path)
    assertErrorEnvelope(response, 405, "HTTP_405_METHOD_NOT_ALLOWED")
    assert set(response.headers["Allow"].split(", ")) == {allow}


def testRetiredAdminUserWriteHasNoRoute(publicApiClient):
    response = publicApiClient.put("/api/v1/sample/admin/users/1")
    assertErrorEnvelope(response, 404, "HTTP_404_NOT_FOUND")


def testSampleDeleteValidatesOriginAndEmptyBody(publicApiClient, monkeypatch):
    from service import SampleService

    calls = []

    async def remove(taskId):
        calls.append(taskId)
        return {"id": taskId}

    monkeypatch.setattr(SampleService, "deleteSampleTask", remove)
    path = "/api/v1/sample/tasks/1/delete"
    for headers, content in (
        ({}, b"{}"), ({"Content-Type": "application/json"}, b"{}"),
        ({"Content-Length": "0"}, b"x"), ({"Content-Length": "1"}, b""),
        ({"Transfer-Encoding": "chunked"}, b""), ({"Transfer-Encoding": "chunked"}, b"x"),
    ):
        assertErrorEnvelope(publicApiClient.post(path, headers=headers, content=content), 415, "HTTP_415")
    for origin in ("https://other.invalid", "null"):
        response = publicApiClient.post(path, headers={"Origin": origin, "Content-Type": "text/plain"})
        assertErrorEnvelope(response, 403, "AUTH_403_ORIGIN_DENIED")
    assert not calls
    for headers in (
        {}, {"Content-Length": "0"}, {"Content-Type": "application/json"}, {"Content-Type": "text/plain"},
        {"Origin": "https://web.localhost:4443", "Content-Type": "application/x-www-form-urlencoded"},
    ):
        assert publicApiClient.post(path, headers=headers).status_code == 200
    emptyRequest = publicApiClient.build_request("POST", path)
    emptyRequest.headers.pop("content-length", None)
    assert publicApiClient.send(emptyRequest).status_code == 200
    assert calls == [1] * 6


@pytest.fixture
def privateApiClient(monkeypatch):
    from internal import session_router

    async def resolve(request, *, aud):
        assert aud == "bff-session"
        return "127.0.0.1"

    monkeypatch.setattr(session_router, "resolveRequestClientIp", resolve)
    client = TestClient(session_router.app, client=("127.0.0.1", 1234))
    try:
        yield client
    finally:
        client.close()


def testPrivateProtocolErrorsKeepCorrelation(privateApiClient):
    prefix = "/internal/bff-session"
    assertErrorEnvelope(privateApiClient.get(prefix + "/unknown"), 404, "HTTP_404_NOT_FOUND")
    rejected = privateApiClient.get(prefix + "/login")
    assertErrorEnvelope(rejected, 405, "HTTP_405_METHOD_NOT_ALLOWED")
    assert rejected.headers["Allow"] == "POST"
    assertErrorEnvelope(privateApiClient.post(prefix + "/login", json={}), 422, "AUTH_422_INVALID_INPUT")


@pytest.mark.parametrize("english", [False, True])
def testSignupAndRateLimitLocale(publicApiClient, privateApiClient, monkeypatch, english):
    from lib import RateLimit
    from service import AuthService
    from router import AuthRouter

    headers = {"Accept-Language": "en-US"} if english else {}
    path = "/api/v1/auth/signup"
    invalid = publicApiClient.post(path, json={}, headers=headers)
    assertErrorEnvelope(invalid, 422, "AUTH_422_INVALID_INPUT")
    assert invalid.json()["message"] == ("invalid input" if english else "잘못된 입력")
    for client, target, code in (
        (publicApiClient, "/api/v1/sample/tasks", "SAMPLE_422_INVALID_INPUT"),
        (privateApiClient, "/internal/bff-session/login", "AUTH_422_INVALID_INPUT"),
    ):
        invalid = client.post(target, json={}, headers=headers)
        assertErrorEnvelope(invalid, 422, code)
        assert invalid.json()["message"] == ("invalid input" if english else "잘못된 입력")

    async def duplicate(*args, **kwargs):
        return None, "AUTH_409_USER_EXISTS"

    async def admit(*args, **kwargs):
        return None

    async def deny(*args, **kwargs):
        raise RateLimit.RateLimitExceeded(7)

    with monkeypatch.context() as local:
        local.setattr(AuthRouter, "checkRateLimit", admit)
        local.setattr(AuthService, "signup", duplicate)
        signup = publicApiClient.post(path, headers=headers, json={
            "name": "Demo", "email": "demo@example.com", "password": "password123",
        })
        assertErrorEnvelope(signup, 409, "AUTH_409_USER_EXISTS")
        assert signup.json()["message"] == ("user already exists" if english else "이미 가입된 사용자입니다")

    manager = SimpleNamespace(dialectName="postgresql", fetchOneQuery=deny)
    monkeypatch.setattr(RateLimit.DB, "getManager", lambda: manager)
    monkeypatch.setattr(RateLimit, "requireRuntimeStateConfiguration", lambda dialect: bytes(32))
    for client, url in ((publicApiClient, "/api/v1/auth/app/login"), (privateApiClient, "/internal/bff-session/login")):
        response = client.post(url, headers=headers, json={"username": "fixture", "password": "synthetic-pass"})
        assertErrorEnvelope(response, 429, "AUTH_429_RATE_LIMIT")
        assert response.headers["Retry-After"] == "7"
        assert response.json()["message"] == ("too many requests" if english else "요청이 너무 많습니다")


@pytest.mark.parametrize("service", [True, False])
def testUnknownErrorsUseControlled500(publicApiClient, monkeypatch, service):
    from fastapi import HTTPException
    from lib.ServiceError import ServiceError
    from service import SampleService

    async def fail():
        if service:
            raise ServiceError("PRIVATE_FIXTURE_BODY")
        raise HTTPException(500, detail="PRIVATE_FIXTURE_BODY")

    monkeypatch.setattr(SampleService, "getSampleOverview", fail)
    response = publicApiClient.get("/api/v1/sample/overview")
    assertErrorEnvelope(response, 500, "HTTP_500_INTERNAL")
    assert "PRIVATE_FIXTURE_BODY" not in response.text
