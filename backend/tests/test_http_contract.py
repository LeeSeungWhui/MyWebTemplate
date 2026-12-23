"""Pin all 48 HTTP operations, independently of the request and response implementation."""

import asyncio
import importlib
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from lib.Auth import getCurrentUser

ORIGIN = {"Origin": "https://web.localhost:4443"}
PRIVATE = "/internal/bff-session"
SID = "A" * 43
TOKEN = {"accessToken": "a", "refreshToken": "r", "tokenType": "bearer", "expiresIn": 60, "refreshExpiresIn": 120}
TASK = {"dataNo": 1, "dataNm": "업무", "dataDesc": "", "statCd": "ready", "amt": 1.5, "tagJson": "[]", "regDt": None}
PROFILE = {"userNo": 1, "userId": "fixture", "userNm": "이름", "userEml": None, "roleCd": "user",
           "notifyEmail": True, "notifySms": False, "notifyPush": False}
SAMPLE_TASK = {"id": 1, "title": "업무", "status": "ready", "description": "", "owner": "", "amount": 0.0,
               "attachmentName": "", "createdAt": None}
SAMPLE_USER = {"id": 1, "name": "이름", "email": "a@example.com", "role": "user", "status": "active", "notifyEmail": False,
               "notifySms": False, "notifyPush": False, "profileImageUrl": "", "createdAt": None}
FORM = {"id": 1, "category": "web", "selectedFeatures": ["login"], "createdAt": None, "name": "이름", "email": "a@example.com",
        "phone": "010", "startDate": "2026-01-01", "endDate": "2026-01-02", "budgetRange": "1", "requirement": "",
        "referenceUrl": "", "attachmentName": ""}
PERMISSION = dict.fromkeys(("manageUser", "editContent", "changeSetting", "viewLog", "deleteData"), True)
SETTINGS = {"systemSetting": {"siteName": "Web", "adminEmail": "a@example.com", "maintenanceMode": False,
                              "sessionTimeout": 60, "maxUploadMb": 30}, "rolePermissionMap": {"admin": PERMISSION}}

AUTH, DASH, SAMPLE = "AUTH_422_INVALID_INPUT", "DASH_422_INVALID_INPUT", "SAMPLE_422_INVALID_INPUT"
NOTIFY = {"notifyEmail": "flag", "notifySms": "flag", "notifyPush": "flag"}
TASK_FIELDS = {"dataNm": "text", "statCd": "text", "dataDesc": "text", "amt": "number", "tagJson": "tags"}
SAMPLE_FIELDS = {"title": "text", "status": "text", "description": "text", "owner": "text", "amount": "number",
                 "attachmentName": "text"}
VALID = {"text": "값", "number": 1.5, "integer": 60, "flag": False, "tags": ["가"], "texts": ["login"]}
WRONG = {"text": (1, True, [], {}), "number": ("1", True, []), "integer": ("60", True, 60.0), "flag": (1, 0, "true"),
         "tags": (1, True, [1], {}), "texts": ("login", [1], {})}


def operation(paths, code, call, result, fields, required=(), *, omitted="keep", status=200, wire=None, **valid):
    """omitted: "keep" passes None to the service, "drop" removes the key and "none" allows no optional key."""
    body = {key: valid.get(key, VALID[kind]) for key, kind in fields.items()}
    return [pytest.param(SimpleNamespace(path=path, code=code, call=call, result=result, fields=fields, body=body,
                                         required=required, omitted=omitted, status=status, wire=wire or result),
                         id=path) for path in paths.split()]


OPERATIONS = [
    *operation("/api/v1/auth/signup", AUTH, "AuthService.signup.0", ({"userId": "a", "userNm": "b"}, None),
               {"name": "text", "email": "text", "password": "text"}, ("name", "email", "password"),
               status=201, wire={"userId": "a", "userNm": "b"}),
    *operation("/api/v1/auth/passwordResetRequest /api/v1/auth/passwordReset/request /api/v1/auth/password-reset/request",
               AUTH, "AuthService.requestPasswordReset.0", ({"accepted": True}, None), {"email": "text"}, ("email",),
               wire={"accepted": True}),
    *operation("/api/v1/auth/passwordResetComplete /api/v1/auth/password-reset/complete", AUTH,
               "AuthService.completePasswordReset.0", ({"completed": True}, None), {"token": "text", "newPassword": "text"},
               ("token", "newPassword"), wire={"completed": True}),
    *operation("/api/v1/auth/password-change", AUTH, "AuthService.changePassword.1", ({"changed": True}, None),
               {"currentPassword": "text", "newPassword": "text"}, ("currentPassword", "newPassword"),
               wire={"changed": True}, currentPassword="1", newPassword="12345678"),
    *operation("/api/v1/auth/app/login", AUTH, "AuthService.login.0", {"token": TOKEN},
               {"username": "text", "password": "text", "rememberMe": "flag"}, ("username", "password"),
               omitted="none", wire=TOKEN, username="abc", password="12345678"),
    *operation("/api/v1/dashboard", DASH, "DashboardService.createDataTemplate.0", TASK, TASK_FIELDS, ("dataNm", "statCd"),
               status=201),
    *operation("/api/v1/dashboard/1/update", DASH, "DashboardService.updateDataTemplate.1", TASK, TASK_FIELDS, omitted="drop"),
    *operation("/api/v1/profile/me/update", AUTH, "ProfileService.updateMyProfile.1", PROFILE, {"userNm": "text", **NOTIFY},
               omitted="drop"),
    *operation("/api/v1/sample/tasks", SAMPLE, "SampleService.createSampleTask.0", SAMPLE_TASK, SAMPLE_FIELDS,
               ("title", "status"), status=201),
    *operation("/api/v1/sample/tasks/1/update", SAMPLE, "SampleService.updateSampleTask.1", SAMPLE_TASK, SAMPLE_FIELDS,
               omitted="drop"),
    *operation("/api/v1/sample/forms", SAMPLE, "SampleService.submitSampleForm.0", FORM,
               {**dict.fromkeys(("name", "email", "phone", "category", "startDate", "endDate", "budgetRange", "requirement",
                                 "referenceUrl", "attachmentName"), "text"), "selectedFeatures": "texts"},
               ("name", "email", "phone", "category", "startDate", "endDate", "budgetRange"), status=201),
    *operation("/api/v1/sample/admin/users", SAMPLE, "SampleService.createSampleAdminUser.0", SAMPLE_USER,
               {"name": "text", "email": "text", "role": "text", "status": "text", **NOTIFY, "profileImageUrl": "text"},
               ("name", "email", "role", "status"), omitted="drop", status=201),
    *operation("/api/v1/sample/admin/users/1/update", SAMPLE, "SampleService.updateSampleAdminUser.1", SAMPLE_USER,
               {"name": "text", "role": "text", "status": "text", **NOTIFY, "profileImageUrl": "text"}, omitted="drop"),
    *operation("/api/v1/sample/admin/settings/update", SAMPLE, "SampleService.updateSampleAdminSettings.0", SETTINGS,
               {"siteName": "text", "adminEmail": "text", "sessionTimeout": "integer", "maxUploadMb": "integer",
                "maintenanceMode": "flag"}, ("siteName", "adminEmail", "sessionTimeout", "maxUploadMb"), omitted="drop"),
]


@pytest.fixture
def api(monkeypatch):
    from router import AuthRouter
    from server import app

    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: SimpleNamespace(username="fixture"))
    monkeypatch.setattr(AuthRouter, "checkRateLimit", AsyncMock(return_value=None))
    monkeypatch.setattr(AuthRouter, "reserveRateLimit", AsyncMock(return_value=(None, None)))
    client = TestClient(app, headers=ORIGIN, raise_server_exceptions=False)
    yield client
    client.close()


def stub(monkeypatch, name, result):
    module, function, *position = name.split(".")
    mock = AsyncMock(return_value=result)
    monkeypatch.setattr(importlib.import_module(f"service.{module}"), function, mock)
    return mock, int(position[0]) if position else 0


def assertRejected(response, code, *, bearer=False):
    assert response.status_code == 422, response.text
    body = response.json()
    assert body == {"status": False, "code": code, "message": "잘못된 입력", "requestId": response.headers["X-Request-Id"]}
    assert response.headers["Cache-Control"] == "no-store"
    assert (response.headers.get("WWW-Authenticate") == "Bearer") is bearer


def post(client, path, body):
    return client.post(path, content=json.dumps(body), headers={"Content-Type": "application/json"})


@pytest.mark.parametrize("op", OPERATIONS)
def testBodyOperationPassesOnlyCheckedFields(api, monkeypatch, op):
    mock, position = stub(monkeypatch, op.call, op.result)
    optional = op.fields.keys() - set(op.required)
    bodies = [op.body, {key: op.body[key] for key in op.required} or {next(iter(op.fields)): op.body[next(iter(op.fields))]}]
    if op.omitted != "none":
        bodies.append({**op.body, **dict.fromkeys(sorted(optional)[1:])})
    for sent in bodies:
        response = post(api, op.path, sent)
        assert response.status_code == op.status, response.text
        body = response.json()
        assert body == {"status": True, "message": body["message"], "result": op.wire,
                        "requestId": response.headers["X-Request-Id"]}
        assert response.headers["Cache-Control"] == "no-store"
        expected = {key: sent.get(key) for key in op.fields}
        if op.omitted == "none":
            expected["rememberMe"] = sent.get("rememberMe", False)
        if op.omitted == "drop":
            expected = {key: value for key, value in expected.items() if value is not None}
        actual = mock.await_args.args[position]
        assert actual == expected and {k: type(v) for k, v in actual.items()} == {k: type(v) for k, v in expected.items()}


@pytest.mark.parametrize("op", OPERATIONS)
def testBodyOperationRejectsBeforeService(api, monkeypatch, op):
    mock, _ = stub(monkeypatch, op.call, op.result)
    bearer = op.path.endswith("/app/login")
    bodies = [{**op.body, "extra": "private-value"}, [], None, "text", 1, True]
    bodies += [{k: v for k, v in op.body.items() if k != key} for key in op.required]
    bodies += [{**op.body, key: None} for key in (op.fields if op.omitted == "none" else op.required)]
    bodies += [{**op.body, key: wrong} for key, kind in op.fields.items() for wrong in WRONG[kind]]
    for sent in bodies:
        assertRejected(post(api, op.path, sent), op.code, bearer=bearer)
    number = next((key for key, kind in op.fields.items() if kind in ("number", "integer")), None)
    raw = [b"", b"{", b"\xff", b"[" * 100_000, b'{"a":' + b"1" * 5000 + b"}"]
    raw += [json.dumps({**op.body, number: "N"}).replace('"N"', text).encode() for text in ("NaN", "-Infinity", "1e999")
            ] if number else []
    for content in raw:
        assertRejected(api.post(op.path, content=content, headers={"Content-Type": "application/json"}), op.code, bearer=bearer)
    for media in (None, "text/plain", "application/x-www-form-urlencoded", "application/jsonx"):
        response = api.post(op.path, content=json.dumps(op.body), headers={"Content-Type": media} if media else {})
        assertRejected(response, op.code, bearer=bearer)
    assert post(api, op.path, op.body).status_code == op.status
    assert mock.await_count == 1


@pytest.mark.parametrize(("path", "body", "bearer"), [
    ("/api/v1/auth/password-change", {"currentPassword": "1", "newPassword": "12345678"}, False),
    ("/api/v1/auth/app/login", {"username": "abc", "password": "12345678"}, True),
])
def testCredentialLengthBounds(api, path, body, bearer):
    for key, shortest in body.items():
        assertRejected(post(api, path, {**body, key: shortest[1:]}), AUTH, bearer=bearer)


@pytest.mark.parametrize(("operation", "bearer"), [("refresh", True), ("logout", False)])
def testAppTokenBodies(api, monkeypatch, operation, bearer):
    refresh, _ = stub(monkeypatch, "AuthService.refresh", TOKEN)
    revoke, _ = stub(monkeypatch, "AuthService.revokeRefreshToken", None)
    path = f"/api/v1/auth/app/{operation}"
    for sent in ({"extra": 1}, {"refreshToken": "r", "extra": 1}, [], None, "r"):
        assertRejected(post(api, path, sent), AUTH, bearer=bearer)
    assertRejected(api.post(path, content=b"{", headers={"Content-Type": "application/json"}), AUTH, bearer=bearer)
    assert not refresh.await_count and not revoke.await_count
    for value in (None, 1, True, [], {}, ""):
        response = post(api, path, {"refreshToken": value})
        assert response.status_code == (401 if bearer else 204)
    if bearer:
        assertRejected(api.post(path), AUTH, bearer=True)
        assert response.json()["code"] == "AUTH_401_INVALID" and not refresh.await_count
        assert post(api, path, {"refreshToken": "r"}).json()["result"] == TOKEN
        refresh.assert_awaited_once_with("r")
    else:
        assert api.post(path).status_code == api.post(path, headers={"Content-Type": "text/plain"}).status_code == 204
        assert [call.args[0] for call in revoke.await_args_list] == [None] * 5 + ["", None, None]


READS = [
    ("/healthz", "CommonService.healthz", {"ok": True, "version": "v", "gitSha": "g", "startedAt": "s", "uptimeSeconds": 1}, None),
    ("/api/v1/auth/me", "AuthService.me", {"username": "fixture"}, None),
    ("/api/v1/dashboard/1", "DashboardService.getDataTemplateDetail", TASK, None),
    ("/api/v1/dashboard/stats", "DashboardService.dataTemplateStats",
     {"totalCount": 1, "totalAmount": 1.5, "statusSummaryList": [{"statCd": "ready", "count": 1, "amountSum": 1.5}]}, None),
    ("/api/v1/dashboard", "DashboardService.listDataTemplates",
     {"dataTemplateList": [TASK], "count": 1, "total": 3, "page": 1, "size": 20, "sort": "reg_dt_desc", "q": "", "statCd": ""},
     {"dataTemplateList": [TASK], "listMetaObj": {"page": 1, "size": 20, "sort": "reg_dt_desc", "q": "", "statCd": "",
                                                  "totalCount": 3}}),
    ("/api/v1/profile/me", "ProfileService.getMyProfile", PROFILE, None),
    ("/api/v1/sample/overview", "SampleService.getSampleOverview", {"taskCount": 1, "adminUserCount": 2, "formSubmissionCount": 3}, None),
    ("/api/v1/sample/dashboard", "SampleService.getSampleDashboard",
     {"statusSummaryList": [{"status": "ready", "count": 1, "amountSum": 1.0}],
      "trendList": [{"label": "1월", "count": 1, "amount": 1.0}], "recentList": [SAMPLE_TASK]}, None),
    ("/api/v1/sample/tasks", "SampleService.listSampleTasks",
     {"sampleTaskList": [SAMPLE_TASK], "total": 3, "page": 1, "size": 20, "q": "", "status": "", "fromDate": "", "toDate": ""},
     {"sampleTaskList": [SAMPLE_TASK], "listMetaObj": {"page": 1, "size": 20, "q": "", "status": "", "fromDate": "", "toDate": "",
                                                       "totalCount": 3}}),
    ("/api/v1/sample/tasks/1", "SampleService.getSampleTaskDetail", SAMPLE_TASK, None),
    ("/api/v1/sample/forms/meta", "SampleService.getSampleFormMeta",
     {"categoryCodeList": ["web"], "featureCodeList": ["login"], "submissionCount": 0, "latestSubmission": None}, None),
    ("/api/v1/sample/admin/users", "SampleService.listSampleAdminUsers",
     {"sampleAdminUserList": [SAMPLE_USER], "total": 3, "page": 1, "size": 20},
     {"sampleAdminUserList": [SAMPLE_USER], "listMetaObj": {"page": 1, "size": 20, "totalCount": 3}}),
    ("/api/v1/sample/admin/settings", "SampleService.getSampleAdminSettings", SETTINGS, None),
]


@pytest.mark.parametrize(("path", "call", "result", "wire"), READS, ids=[row[0] for row in READS])
def testReadOperationEnvelope(api, monkeypatch, path, call, result, wire):
    stub(monkeypatch, call, result)
    response = api.get(path)
    assert response.status_code == 200 and response.headers["Cache-Control"] == "no-store"
    assert response.headers["Content-Type"] == "application/json"
    expected = {"status": True, "message": "success", "result": wire or result, "requestId": response.headers["X-Request-Id"]}
    if wire:
        expected["count"] = 3
    assert response.json() == expected


@pytest.mark.parametrize("path", ["/api/v1/dashboard", "/api/v1/sample/tasks", "/api/v1/sample/admin/users"])
@pytest.mark.parametrize(("query", "names"), [
    ("page=x", ["page"]), ("size=1.5", ["size"]), ("page=", ["page"]), ("page=1&page=x", ["page"]),
    ("page=x&size=y", ["page", "size"]),
])
def testListQueryErrorsKeepLocationAndType(api, path, query, names):
    response = api.get(f"{path}?{query}")
    assert response.status_code == 422 and response.json()["code"] == "VALID_422_REQUEST"
    assert response.json()["result"] == {"path": path, "detail": [
        {"loc": ["query", name], "msg": "Input should be a valid integer, unable to parse string as an integer",
         "type": "int_parsing"} for name in names]}


@pytest.mark.parametrize("path", ["/api/v1/dashboard/x/update", "/api/v1/sample/tasks/x/update", "/api/v1/sample/admin/users/x/update"])
def testPathErrorPrecedesBodyError(api, path):
    response = api.post(path, content=b"{", headers={"Content-Type": "application/json"})
    assert response.status_code == 422 and response.json()["code"] == "VALID_422_REQUEST"


@pytest.mark.parametrize("path", [op.values[0].path for op in OPERATIONS if "/auth/" in op.values[0].path and "/app/" not in op.values[0].path])
def testOriginPrecedesBodyError(api, path):
    response = api.post(path, content=b"{", headers={"Content-Type": "application/json", "Origin": "https://evil.example"})
    assert response.status_code == 403 and response.json()["code"] == "AUTH_403_ORIGIN_DENIED"


def testInvalidBodyPrecedesMissingDashboardItem(api):
    path = "/api/v1/dashboard/0/update"
    assertRejected(post(api, path, {"extra": 1}), DASH)
    assert post(api, path, {"amt": 1}).json()["code"] == "DASH_404_NOT_FOUND"


def testReadyzTransactionAndDeletes(api, monkeypatch):
    for ready, status in ((True, 200), (False, 503)):
        result = {"ok": ready, "db": "up" if ready else "down", "dbTimeoutMs": 300}
        stub(monkeypatch, "CommonService.readyz", (result, ready))
        response = api.get("/readyz")
        assert response.status_code == status and response.json()["result"] == result
        assert response.json().get("code") == (None if ready else "OBS_503_NOT_READY")
        assert response.headers["Cache-Control"] == "no-store"
    stub(monkeypatch, "TransactionService.testSingle", {"inserted": "x"})
    stub(monkeypatch, "TransactionService.testUniqueViolation", None)
    assert api.post("/api/v1/transaction/test/single").json()["result"] == {"inserted": "x"}
    assert api.post("/api/v1/transaction/test/unique-violation").json()["result"] == {"ok": True}
    stub(monkeypatch, "DashboardService.deleteDataTemplate", {"dataNo": 1})
    stub(monkeypatch, "SampleService.deleteSampleTask", {"id": 1})
    for path, result in (("/api/v1/dashboard/1/delete", {"dataNo": 1}), ("/api/v1/sample/tasks/1/delete", {"id": 1})):
        assert api.post(path).json()["result"] == result
        assert api.post(path, content=b"{}").status_code == 415
    for operation in ("login", "refresh", "logout"):
        response = api.post(f"/api/v1/auth/{operation}")
        assert response.status_code == 410 and response.json()["code"] == "AUTH_410_WEB_COOKIE_RETIRED"


def testReadOnlySamplesExposeOnlyPublicFixtures():
    from router import SampleReadOnlyRouter

    app = FastAPI()
    app.include_router(SampleReadOnlyRouter.router)
    with TestClient(app) as client:
        overview, settings = (client.get(f"/api/v1/sample/{path}") for path in ("overview", "admin/settings"))
    assert overview.json()["result"] == {"taskCount": 0, "adminUserCount": 0, "formSubmissionCount": 0}
    assert settings.json()["result"]["systemSetting"].keys() == {"siteName", "maintenanceMode", "sessionTimeout", "maxUploadMb"}
    assert {role: set(value) for role, value in settings.json()["result"]["rolePermissionMap"].items()} == dict.fromkeys(
        ("admin", "editor", "user"), set(PERMISSION))
    assert overview.headers["Cache-Control"] == settings.headers["Cache-Control"] == "no-store"


@pytest.fixture
def privateApi(monkeypatch):
    from internal import session_router
    from service import AuthService

    store = SimpleNamespace(create=AsyncMock(return_value=(SID, 60)), authorize=AsyncMock(return_value=("access", 60)),
                            logout=AsyncMock(), revokeAll=AsyncMock(return_value=True), db=None)
    monkeypatch.setattr(session_router, "resolveRequestClientIp", AsyncMock(return_value="127.0.0.1"))
    monkeypatch.setattr(session_router, "reserveRateLimit", AsyncMock(return_value=(None, None)))
    monkeypatch.setattr(session_router, "databaseNow", AsyncMock())
    monkeypatch.setattr(session_router, "requireHopKeyring", lambda: None)
    monkeypatch.setattr(AuthService, "authenticateUser", AsyncMock(return_value=({"authVersion": 1}, "user")))
    monkeypatch.setattr(session_router.app.state, "sessionStore", store, raising=False)
    client = TestClient(session_router.app, client=("127.0.0.1", 1234))
    yield client, store
    client.close()


def testPrivateSessionOperations(privateApi):
    client, store = privateApi
    credentials = {"username": "abc", "password": "12345678"}
    for remember in ({}, {"rememberMe": True}):
        response = post(client, f"{PRIVATE}/login", {**credentials, **remember})
        assert response.status_code == 200 and response.json()["result"] == {"sid": SID, "expiresIn": 60}
        assert store.create.await_args.args == ("user", 1, remember.get("rememberMe", False))
    for change in ({"username": "ab"}, {"username": "a" * 255}, {"password": "1234567"}, {"password": "1" * 4097},
                   {"rememberMe": None}, {"rememberMe": 1}, {"sid": SID}, {"username": 1}):
        assertRejected(post(client, f"{PRIVATE}/login", {**credentials, **change}), AUTH)
    assert store.create.await_count == 2
    for operation in ("authorize", "logout", "revoke-all"):
        for sent in ({}, {"sid": SID[1:]}, {"sid": SID + "A"}, {"sid": SID + "\n"}, {"sid": "=" * 43}, {"sid": 1}, {"sid": None},
                     {"sid": SID, "extra": 1}, None, []):
            assertRejected(post(client, f"{PRIVATE}/{operation}", sent), AUTH)
    assert not any(getattr(store, name).await_count for name in ("authorize", "logout", "revokeAll"))
    response = post(client, f"{PRIVATE}/authorize", {"sid": SID})
    assert response.json()["result"] == {"accessToken": "access", "tokenType": "bearer", "expiresIn": 60}
    assert response.headers["Cache-Control"] == "no-store"
    for operation in ("logout", "revoke-all"):
        response = post(client, f"{PRIVATE}/{operation}", {"sid": SID})
        assert response.status_code == 204 and response.content == b""


def testPrivateListenerHealth(privateApi):
    client, _ = privateApi
    for path, result in (("/healthz", {"status": "up"}), ("/readyz", {"status": "up", "db": "up"})):
        response = client.get(path)
        assert response.json() == {"status": True, "message": "success", "result": result,
                                   "requestId": response.headers["X-Request-Id"]}


LIMIT = 1_048_576
JSON = {"Content-Type": "application/json"}


@pytest.mark.parametrize("op", OPERATIONS)
def testBodyOverOneMebibyteStopsBeforeService(api, monkeypatch, op):
    mock, _ = stub(monkeypatch, op.call, op.result)
    raw = json.dumps(op.body).encode()
    fits, exceeds = raw.ljust(LIMIT), raw.ljust(LIMIT + 1)
    assert api.post(op.path, content=fits, headers=JSON).status_code == op.status
    for content in (exceeds, (exceeds[index:index + 65_536] for index in range(0, len(exceeds), 65_536))):
        response = api.post(op.path, content=content, headers=JSON)
        assert response.status_code == 413
        body = response.json()
        assert body == {"status": False, "code": "HTTP_413", "message": "요청 본문이 너무 큽니다",
                        "result": {"path": op.path}, "requestId": response.headers["X-Request-Id"]}
        assert response.headers["Cache-Control"] == "no-store"
    assert mock.await_count == 1


def testBodyStreamStopsAtLimit():
    from fastapi import HTTPException, Request

    from lib.JsonPayloadRoute import readJsonObject

    received = []

    async def receive():
        received.append(1)
        return {"type": "http.request", "body": b" " * 65_536, "more_body": True}

    request = Request({"type": "http", "method": "POST", "headers": [(b"content-type", b"application/json")]}, receive)
    with pytest.raises(HTTPException) as caught:
        asyncio.run(readJsonObject(request))
    assert caught.value.status_code == 413 and len(received) == 17


@pytest.mark.parametrize("op", OPERATIONS)
def testAmbiguousJsonStopsBeforeService(api, monkeypatch, op):
    mock, _ = stub(monkeypatch, op.call, op.result)
    text = json.dumps(op.body)
    key = next(iter(op.body))
    duplicate = text[:-1] + f", {json.dumps(key)}: {json.dumps(op.body[key])}" + "}"
    contents = [duplicate.encode(), text.encode("utf-16"), text.encode("utf-32"), b"\xef\xbb\xbf" + text.encode()]
    if name := next((key for key, kind in op.fields.items() if kind == "text"), None):
        contents.append(json.dumps({**op.body, name: "\ud800"}).encode())
    for content in contents:
        assertRejected(api.post(op.path, content=content, headers=JSON), op.code, bearer=op.path.endswith("/app/login"))
    assert not mock.await_count


@pytest.mark.parametrize("value", ["NaN", "Infinity", "1e999", '"\\ud800"'])
def testAppTokenRejectsInvalidJsonNumbersAndSurrogates(api, value):
    response = api.post("/api/v1/auth/app/refresh", content=f'{{"refreshToken":{value}}}'.encode(), headers=JSON)
    assertRejected(response, AUTH, bearer=True)


def testPrivateListenerRejectsLargeAndAmbiguousBodies(privateApi):
    client, store = privateApi
    raw = json.dumps({"sid": SID}).encode()
    for operation in ("authorize", "logout", "revoke-all"):
        path = f"{PRIVATE}/{operation}"
        response = client.post(path, content=raw.ljust(LIMIT + 1), headers=JSON)
        assert response.status_code == 413 and response.json()["code"] == "HTTP_413"
        assert response.json()["message"] == "요청 본문이 너무 큽니다"
        assertRejected(client.post(path, content=raw[:-1] + b"," + raw[1:], headers=JSON), AUTH)
    assert not any(getattr(store, name).await_count for name in ("authorize", "logout", "revokeAll"))


PROFILE_RESULT_KEYS = {"userNo", "userId", "userNm", "userEml", "roleCd", "notifyEmail", "notifySms", "notifyPush"}
SAMPLE_SETTING_KEYS = {"siteName", "adminEmail", "maintenanceMode", "sessionTimeout", "maxUploadMb"}
SAMPLE_PERMISSION_KEYS = {"manageUser", "editContent", "changeSetting", "viewLog", "deleteData"}
SAMPLE_ROLE_LIST = ("admin", "editor", "user")


class _FakeServiceTransaction:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


class _FakeServiceDb:
    dialectName = "postgresql"

    def __init__(self, *, profileRow=None, setting=None, permissions=None, overview=None):
        self.profileRow = profileRow
        self.setting = setting
        self.permissions = permissions
        self.overview = overview
        self.executed = []

    def transaction(self, isolation=None):
        return _FakeServiceTransaction()

    async def executeQuery(self, query, binds=None):
        self.executed.append((query, binds))
        return 1

    async def fetchOneQuery(self, query, binds=None):
        if query == "profile.me":
            return self.profileRow
        if query == "sample.overview":
            return self.overview
        if query == "sample.configByKey":
            assert binds is not None
            key = binds["configKey"]
            if key == "sample.bootstrap.version":
                return {"configKey": key, "configJson": '{"version": 1}'}
            if key == "sample.admin.setting":
                return None if self.setting is None else {
                    "configKey": key, "configJson": json.dumps(self.setting, ensure_ascii=False),
                }
            if key == "sample.admin.rolePermissionMap":
                return None if self.permissions is None else {
                    "configKey": key, "configJson": json.dumps(self.permissions, ensure_ascii=False),
                }
        raise AssertionError(query)


def _installServiceDb(monkeypatch, db):
    from lib import Database as DB

    monkeypatch.setattr(DB, "getManager", lambda name=None: db)
    monkeypatch.setitem(DB.dbManagers, "main_db", db)


def _samplePermissionMap():
    return {role: dict(PERMISSION) for role in SAMPLE_ROLE_LIST}


def testRealProfileServicePreservesExactKeys(api, monkeypatch):
    from service import ProfileService

    profileRow = dict(PROFILE)
    db = _FakeServiceDb(profileRow=profileRow)
    _installServiceDb(monkeypatch, db)
    user = SimpleNamespace(username="fixture")

    fetched = asyncio.run(ProfileService.getMyProfile(user))
    assert set(fetched) == PROFILE_RESULT_KEYS
    assert fetched["userEml"] == PROFILE["userEml"]
    assert fetched["roleCd"] == PROFILE["roleCd"]

    response = api.get("/api/v1/profile/me")
    assert response.status_code == 200
    assert set(response.json()["result"]) == PROFILE_RESULT_KEYS

    updatedRow = {**profileRow, "userNm": "새이름", "notifyEmail": 0}
    db.profileRow = updatedRow
    db.executed.clear()
    updated = asyncio.run(ProfileService.updateMyProfile(user, {"userNm": "새이름", "notifyEmail": False}))
    assert set(updated) == PROFILE_RESULT_KEYS
    assert updated["userNm"] == "새이름" and updated["notifyEmail"] is False
    assert [query for query, _ in db.executed] == ["profile.updateMe", "profile.updateNotify"]

    db.executed.clear()
    response = post(api, "/api/v1/profile/me/update", {"userNm": "새이름", "notifyEmail": False})
    assert response.status_code == 200
    assert set(response.json()["result"]) == PROFILE_RESULT_KEYS
    assert [query for query, _ in db.executed] == ["profile.updateMe", "profile.updateNotify"]


@pytest.mark.parametrize("variant", ["missing", "extra"])
def testRealProfileServiceRejectsMalformedRows(api, monkeypatch, variant):
    from service import ProfileService

    profileRow = dict(PROFILE)
    if variant == "missing":
        profileRow.pop("userEml")
    else:
        profileRow["extra"] = "private-value"
    db = _FakeServiceDb(profileRow=profileRow)
    _installServiceDb(monkeypatch, db)
    user = SimpleNamespace(username="fixture")
    expected = ValueError if variant == "extra" else (KeyError, ValueError)

    with pytest.raises(expected):
        asyncio.run(ProfileService.getMyProfile(user))
    with pytest.raises(expected):
        asyncio.run(ProfileService.updateMyProfile(user, {"userNm": "새이름"}))

    for response in (
        api.get("/api/v1/profile/me"),
        post(api, "/api/v1/profile/me/update", {"userNm": "새이름"}),
    ):
        assert response.status_code == 500
        assert response.json()["code"] == "HTTP_500_INTERNAL"
        assert "private-value" not in response.text


def testRealSampleAdminSettingsPreservesExactKeys(api, monkeypatch):
    from service import SampleService

    setting = dict(SETTINGS["systemSetting"])
    permissions = _samplePermissionMap()
    db = _FakeServiceDb(setting=setting, permissions=permissions)
    _installServiceDb(monkeypatch, db)

    result = asyncio.run(SampleService.getSampleAdminSettings())
    assert set(result) == {"systemSetting", "rolePermissionMap"}
    assert set(result["systemSetting"]) == SAMPLE_SETTING_KEYS
    assert result["systemSetting"] == setting
    assert set(result["rolePermissionMap"]) == set(SAMPLE_ROLE_LIST)
    for role in SAMPLE_ROLE_LIST:
        assert set(result["rolePermissionMap"][role]) == SAMPLE_PERMISSION_KEYS
        assert result["rolePermissionMap"][role] == permissions[role]

    response = api.get("/api/v1/sample/admin/settings")
    assert response.status_code == 200
    routeResult = response.json()["result"]
    assert set(routeResult) == {"systemSetting", "rolePermissionMap"}
    assert set(routeResult["systemSetting"]) == SAMPLE_SETTING_KEYS
    for role in SAMPLE_ROLE_LIST:
        assert set(routeResult["rolePermissionMap"][role]) == SAMPLE_PERMISSION_KEYS


@pytest.mark.parametrize("variant", ["missing_setting", "extra_setting", "missing_permission", "extra_permission"])
def testRealSampleAdminSettingsRejectsMalformedConfig(api, monkeypatch, variant):
    from service import SampleService

    setting = dict(SETTINGS["systemSetting"])
    permissions = _samplePermissionMap()
    if variant == "missing_setting":
        setting.pop("maxUploadMb")
    elif variant == "extra_setting":
        setting["extra"] = "private-value"
    elif variant == "missing_permission":
        permissions["admin"].pop("viewLog")
    else:
        permissions["admin"]["extra"] = True
    db = _FakeServiceDb(setting=setting, permissions=permissions)
    _installServiceDb(monkeypatch, db)
    expected = ValueError if variant.startswith("extra") else (KeyError, ValueError)

    with pytest.raises(expected):
        asyncio.run(SampleService.getSampleAdminSettings())
    response = api.get("/api/v1/sample/admin/settings")
    assert response.status_code == 500
    assert response.json()["code"] == "HTTP_500_INTERNAL"
    assert "private-value" not in response.text


def testRealSampleOverviewPreservesExactKeys(api, monkeypatch):
    from service import SampleService

    overview = {"taskCount": 11, "adminUserCount": 7, "formSubmissionCount": 3}
    db = _FakeServiceDb(overview=overview)
    _installServiceDb(monkeypatch, db)

    result = asyncio.run(SampleService.getSampleOverview())
    assert set(result) == {"taskCount", "adminUserCount", "formSubmissionCount"}
    assert result == overview

    response = api.get("/api/v1/sample/overview")
    assert response.status_code == 200
    assert set(response.json()["result"]) == {"taskCount", "adminUserCount", "formSubmissionCount"}
    assert response.json()["result"] == overview
