"""Pin all 24 HTTP operations, independently of the request and response implementation."""

import asyncio
import importlib
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from lib.Auth import getCurrentUser
from lib.ServiceError import ServiceError

ORIGIN = {"Origin": "https://web.localhost:4443"}
PRIVATE = "/internal/bff-session"
SID = "A" * 43
TOKEN = {"accessToken": "a", "refreshToken": "r", "tokenType": "bearer", "expiresIn": 60, "refreshExpiresIn": 120}
TASK = {"taskId": 1, "taskNm": "업무", "taskDesc": "", "taskSt": "ready", "taskAmt": "1.5", "tagJson": ["qa"],
        "insertDt": "2026-12-24T14:30:00.000+00:00", "updateDt": "2026-12-24T14:30:00.000+00:00"}
PROFILE = {"userId": "fixture", "userNm": "이름", "emailTxt": "fixture@example.test", "roleCd": "user",
           "emailNotifyYn": True, "smsNotifyYn": False, "pushNotifyYn": False}

AUTH, TASK_INPUT = "AUTH_422_INVALID_INPUT", "TASK_422_INVALID_INPUT"
NOTIFY = {"emailNotifyYn": "flag", "smsNotifyYn": "flag", "pushNotifyYn": "flag"}
TASK_FIELDS = {"taskNm": "text", "taskSt": "text", "taskDesc": "text", "taskAmt": "text", "tagJson": "tags"}
VALID = {"text": "값", "flag": False, "tags": ["가"]}
WRONG = {"text": (1, 1.5, True, [], {}), "flag": (1, 0, "true"),
         "tags": (1, True, [1], {}, "가, 나", '["가"]')}


def operation(path, code, call, result, fields, required=(), *, omitted="keep", status=200, **valid):
    """omitted: "keep" passes None to the service, "drop" removes the key and "none" allows no optional key."""
    body = {key: valid.get(key, VALID[kind]) for key, kind in fields.items()}
    return pytest.param(SimpleNamespace(path=path, code=code, call=call, result=result, fields=fields, body=body,
                                        required=required, omitted=omitted, status=status), id=path)


OPERATIONS = [
    operation("/api/v1/auth/signup", AUTH, "AuthService.signup.0", {"userId": "a", "userNm": "b"},
              {"userNm": "text", "emailTxt": "text", "password": "text"}, ("userNm", "emailTxt", "password"),
              status=201),
    operation("/api/v1/auth/password-reset/request", AUTH, "AuthService.requestPasswordReset.0", {"accepted": True},
              {"email": "text"}, ("email",)),
    operation("/api/v1/auth/password-reset/complete", AUTH,
              "AuthService.completePasswordReset.0", {"completed": True}, {"token": "text", "newPassword": "text"},
              ("token", "newPassword")),
    operation("/api/v1/auth/password-change", AUTH, "AuthService.changePassword.1", {"changed": True},
              {"currentPassword": "text", "newPassword": "text"}, ("currentPassword", "newPassword"),
              currentPassword="1", newPassword="12345678"),
    operation("/api/v1/auth/app/login", AUTH, "AuthService.login.0", TOKEN,
              {"username": "text", "password": "text", "rememberMe": "flag"}, ("username", "password"),
              omitted="none", username="abc", password="12345678"),
    operation("/api/v1/task", TASK_INPUT, "TaskService.createTask.0", TASK, TASK_FIELDS, ("taskNm", "taskSt"),
              status=201),
    operation("/api/v1/task/1/update", TASK_INPUT, "TaskService.updateTask.1", TASK, TASK_FIELDS, omitted="drop"),
    operation("/api/v1/profile/me/update", AUTH, "ProfileService.updateMyProfile.1", PROFILE, {"userNm": "text", **NOTIFY},
              omitted="drop"),
]


@pytest.fixture
def refund(monkeypatch):
    """Admit every attempt without a database and expose the refund of a reserved one."""
    from lib import RateLimit
    from router import AuthRouter

    consume, refund = AsyncMock(return_value=()), AsyncMock()
    monkeypatch.setattr(AuthRouter, "consumeRateLimit", consume)
    monkeypatch.setattr(RateLimit, "consumeRateLimit", consume)
    monkeypatch.setattr(RateLimit, "refundRateLimit", refund)
    return refund


@pytest.fixture
def api(monkeypatch, refund):
    from server import app

    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: SimpleNamespace(username="fixture"))
    client = TestClient(app, headers=ORIGIN, raise_server_exceptions=False)
    yield client
    client.close()


def stub(monkeypatch, name, result):
    module, function, *position = name.split(".")
    mock = AsyncMock(return_value=result)
    monkeypatch.setattr(importlib.import_module(f"service.{module}"), function, mock)
    return mock, int(position[0]) if position else 0


def assertRejected(response, code):
    assert response.status_code == 422, response.text
    body = response.json()
    assert body == {"status": False, "code": code, "message": "잘못된 입력입니다", "requestId": response.headers["X-Request-Id"]}
    assert response.headers["Cache-Control"] == "no-store"
    assert "WWW-Authenticate" not in response.headers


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
        assert body == {"status": True, "message": body["message"], "result": op.result,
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
    bodies = [{**op.body, "extra": "private-value"}, [], None, "text", 1, True]
    bodies += [{k: v for k, v in op.body.items() if k != key} for key in op.required]
    bodies += [{**op.body, key: None} for key in (op.fields if op.omitted == "none" else op.required)]
    bodies += [{**op.body, key: wrong} for key, kind in op.fields.items() for wrong in WRONG[kind]]
    for sent in bodies:
        assertRejected(post(api, op.path, sent), op.code)
    first = next(iter(op.fields))
    raw = [b"", b"{", b"\xff", b"[" * 100_000, b'{"a":' + b"1" * 5000 + b"}"]
    raw += [json.dumps({**op.body, first: "N"}).replace('"N"', text).encode() for text in ("NaN", "-Infinity", "1e999")]
    for content in raw:
        assertRejected(api.post(op.path, content=content, headers={"Content-Type": "application/json"}), op.code)
    for media in (None, "text/plain", "application/x-www-form-urlencoded", "application/jsonx"):
        response = api.post(op.path, content=json.dumps(op.body), headers={"Content-Type": media} if media else {})
        assertRejected(response, op.code)
    assert post(api, op.path, op.body).status_code == op.status
    assert mock.await_count == 1


@pytest.mark.parametrize(("path", "body"), [
    ("/api/v1/auth/password-change", {"currentPassword": "1", "newPassword": "12345678"}),
    ("/api/v1/auth/app/login", {"username": "abc", "password": "12345678"}),
])
def testCredentialLengthBounds(api, monkeypatch, path, body):
    for key, shortest in body.items():
        assertRejected(post(api, path, {**body, key: shortest[1:]}), AUTH)
    call, result = ("changePassword", {"changed": True}) if "newPassword" in body else ("login", TOKEN)
    stub(monkeypatch, f"AuthService.{call}", result)
    for key in body.keys() - {"username"}:
        # The limit counts characters: each emoji is one, not two UTF-16 units or four bytes.
        for character in ("a", "😀"):
            assert post(api, path, {**body, key: character * 256}).status_code == 200
            assertRejected(post(api, path, {**body, key: character * 257}), AUTH)


@pytest.mark.parametrize("operation", ["refresh", "logout"])
def testAppTokenBodies(api, monkeypatch, operation):
    refresh, _ = stub(monkeypatch, "AuthService.refresh", TOKEN)
    revoke, _ = stub(monkeypatch, "AuthService.revokeRefreshToken", None)
    path = f"/api/v1/auth/app/{operation}"
    for sent in ({"extra": 1}, {"refreshToken": "r", "extra": 1}, [], None, "r"):
        assertRejected(post(api, path, sent), AUTH)
    assertRejected(api.post(path, content=b"{", headers={"Content-Type": "application/json"}), AUTH)
    assert not refresh.await_count and not revoke.await_count
    for value in (1, True, [], {}):
        assertRejected(post(api, path, {"refreshToken": value}), AUTH)
    if operation == "refresh":
        for sent in ({}, {"refreshToken": None}):
            assertRejected(post(api, path, sent), AUTH)
        assertRejected(api.post(path), AUTH)
        assert not refresh.await_count
        assert post(api, path, {"refreshToken": "r"}).json()["result"] == TOKEN
        refresh.assert_awaited_once_with("r")
    else:
        for response in (post(api, path, {"refreshToken": None}), post(api, path, {"refreshToken": ""}), api.post(path),
                         api.post(path, headers={"Content-Type": "text/plain"})):
            assert response.status_code == 204
        assert [call.args[0] for call in revoke.await_args_list] == [None, "", None, None]


@pytest.mark.parametrize("token", ["", " ", "not-a-jwt"])
def testAppRefreshReportsUnusableTokenAsRefreshFailure(api, token):
    response = post(api, "/api/v1/auth/app/refresh", {"refreshToken": token})
    assert response.status_code == 401 and response.headers["WWW-Authenticate"] == "Bearer"
    assert response.json()["code"] == "AUTH_401_REFRESH_INVALID"
    assert response.json()["message"] == "유효하지 않은 리프레시 토큰입니다"


READS = [
    ("/healthz", "CommonService.healthz", {"ok": True, "version": "v", "gitSha": "g", "startedAt": "s", "uptimeSeconds": 1}),
    ("/api/v1/auth/me", "AuthService.me", {"username": "fixture"}),
    ("/api/v1/task/1", "TaskService.getTask", TASK),
    ("/api/v1/task/stats", "TaskService.getTaskStats",
     {"totalCount": 1, "totalTaskAmt": "1.5", "taskStSummaryList": [{"taskSt": "ready", "taskCnt": 1, "taskAmtSum": "1.5"}]}),
    ("/api/v1/task", "TaskService.listTasks",
     {"taskList": [TASK], "listMetaObj": {"page": 1, "size": 20, "sort": "insert_dt_desc", "q": "", "taskSt": "",
                                          "totalCount": 3}}),
    ("/api/v1/profile/me", "ProfileService.getMyProfile", PROFILE),
]


@pytest.mark.parametrize(("path", "call", "result"), READS, ids=[row[0] for row in READS])
def testReadOperationEnvelope(api, monkeypatch, path, call, result):
    stub(monkeypatch, call, result)
    response = api.get(path)
    assert response.status_code == 200 and response.headers["Cache-Control"] == "no-store"
    assert response.headers["Content-Type"] == "application/json"
    expected = {"status": True, "message": "success", "result": result, "requestId": response.headers["X-Request-Id"]}
    assert response.json() == expected


@pytest.mark.parametrize(("query", "names"), [
    ("page=x", ["page"]), ("size=1.5", ["size"]), ("page=", ["page"]), ("page=1&page=x", ["page"]),
    ("page=x&size=y", ["page", "size"]),
])
def testListQueryErrorsKeepLocationAndType(api, query, names):
    path = "/api/v1/task"
    response = api.get(f"{path}?{query}")
    assert response.status_code == 422 and response.json()["code"] == "VALID_422_REQUEST"
    assert response.json()["result"] == {"path": path, "detail": [
        {"loc": ["query", name], "msg": "Input should be a valid integer, unable to parse string as an integer",
         "type": "int_parsing"} for name in names]}


def testPathErrorPrecedesBodyError(api):
    response = api.post("/api/v1/task/x/update", content=b"{", headers={"Content-Type": "application/json"})
    assert response.status_code == 422 and response.json()["code"] == "VALID_422_REQUEST"


@pytest.mark.parametrize("path", [op.values[0].path for op in OPERATIONS if "/auth/" in op.values[0].path and "/app/" not in op.values[0].path])
def testOriginPrecedesBodyError(api, path):
    response = api.post(path, content=b"{", headers={"Content-Type": "application/json", "Origin": "https://evil.example"})
    assert response.status_code == 403 and response.json()["code"] == "AUTH_403_ORIGIN_DENIED"


def testInvalidBodyPrecedesMissingTask(api):
    path = "/api/v1/task/0/update"
    assertRejected(post(api, path, {"extra": 1}), TASK_INPUT)
    assert post(api, path, {"taskAmt": "1"}).json()["code"] == "TASK_404_NOT_FOUND"


def testReadyzAndTaskDelete(api, monkeypatch):
    for ready, status in ((True, 200), (False, 503)):
        result = {"ok": ready, "db": "up" if ready else "down", "dbTimeoutMs": 300}
        readyz, _ = stub(monkeypatch, "CommonService.readyz", result)
        readyz.side_effect = None if ready else ServiceError("OBS_503_NOT_READY", result=result)
        response = api.get("/readyz")
        assert response.status_code == status and response.json()["result"] == result
        assert response.json().get("code") == (None if ready else "OBS_503_NOT_READY")
        assert response.headers["Cache-Control"] == "no-store"
    stub(monkeypatch, "TaskService.deleteTask", {"taskId": 1})
    path = "/api/v1/task/1/delete"
    assert api.post(path).json()["result"] == {"taskId": 1}
    assert api.post(path, content=b"{}").status_code == 415


@pytest.fixture
def privateApi(monkeypatch, refund):
    from internal import BffSessionServer
    from service import AuthService

    store = SimpleNamespace(create=AsyncMock(return_value=(SID, 60)), authorize=AsyncMock(return_value=("access", 60)),
                            logout=AsyncMock(), revokeAll=AsyncMock(return_value=True), db=None)
    hop = SimpleNamespace(clientIp="127.0.0.1")
    monkeypatch.setattr(BffSessionServer, "verifyRequestHop", lambda request, *, aud, nowDt: hop)
    monkeypatch.setattr(BffSessionServer, "consumeHopNonce", AsyncMock())
    monkeypatch.setattr(BffSessionServer, "databaseNow", AsyncMock())
    monkeypatch.setattr(BffSessionServer.DB, "primaryManager", object())
    monkeypatch.setattr(BffSessionServer, "requireHopKeyring", lambda: None)
    monkeypatch.setattr(AuthService, "authenticateUser", AsyncMock(return_value=("user", 1)))
    monkeypatch.setattr(BffSessionServer.app.state, "sessionService", store, raising=False)
    client = TestClient(BffSessionServer.app, client=("127.0.0.1", 1234))
    yield client, store
    client.close()


def testPrivateSessionOperations(privateApi):
    client, store = privateApi
    credentials = {"username": "abc", "password": "12345678"}
    for remember in ({}, {"rememberMe": True}):
        response = post(client, f"{PRIVATE}/login", {**credentials, **remember})
        assert response.status_code == 200 and response.json()["result"] == {"sid": SID, "expiresIn": 60}
        assert store.create.await_args.args == ("user", 1, remember.get("rememberMe", False))
    for password in ("😀" * 8, "a" * 256, "😀" * 256):
        assert post(client, f"{PRIVATE}/login", {**credentials, "password": password}).status_code == 200
    store.create.reset_mock()
    for change in ({"username": "ab"}, {"username": "a" * 255}, {"password": "1234567"}, {"password": "😀" * 7},
                   {"password": "a" * 257}, {"password": "😀" * 257},
                   {"rememberMe": None}, {"rememberMe": 1}, {"sid": SID}, {"username": 1}):
        assertRejected(post(client, f"{PRIVATE}/login", {**credentials, **change}), AUTH)
    assert not store.create.await_count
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


@pytest.mark.parametrize(("path", "call", "body", "keepCode"), [
    ("/api/v1/auth/app/login", "AuthService.login", {"username": "abc", "password": "12345678"}, "AUTH_401_INVALID"),
    (f"{PRIVATE}/login", "AuthService.authenticateUser", {"username": "abc", "password": "12345678"}, "AUTH_401_INVALID"),
    ("/api/v1/auth/password-change", "AuthService.changePassword", {"currentPassword": "1", "newPassword": "12345678"},
     "AUTH_400_CURRENT_PASSWORD_INVALID"),
], ids=["app-login", "private-login", "password-change"])
def testOnlyWrongCredentialsKeepTheRateLimitCharge(api, privateApi, refund, monkeypatch, path, call, body, keepCode):
    client = privateApi[0] if path.startswith(PRIVATE) else api
    service, _ = stub(monkeypatch, call, None)
    for error, status, code in (
        (ServiceError(keepCode), int(keepCode.split("_")[1]), keepCode),
        (ServiceError("AUTH_422_INVALID_INPUT"), 422, "AUTH_422_INVALID_INPUT"),
        (ServiceError("DB_503_NOT_READY"), 503, "DB_503_NOT_READY"),
        (RuntimeError("private-detail"), 500, "HTTP_500_INTERNAL"),
    ):
        refund.reset_mock()
        service.side_effect = error
        response = post(client, path, body)
        assert response.status_code == status and response.json()["code"] == code
        assert response.headers["Cache-Control"] == "no-store" and "private-detail" not in response.text
        assert refund.await_count == (0 if code == keepCode else 1)


@pytest.mark.parametrize("failure", [
    ServiceError("DB_503_NOT_READY"),
    __import__("sqlalchemy.exc", fromlist=["DBAPIError"]).DBAPIError("DELETE FROM T_RATE_LIMIT", {}, RuntimeError("lock")),
])
def testCommittedPasswordChangeSurvivesRefundOutage(api, refund, monkeypatch, failure):
    stub(monkeypatch, "AuthService.changePassword", {"changed": True})
    refund.side_effect = failure
    response = post(api, "/api/v1/auth/password-change", {"currentPassword": "1", "newPassword": "12345678"})
    assert response.status_code == 200 and response.json()["result"] == {"changed": True}
    refund.assert_awaited_once()


def testPrivateSessionFailuresShareOneUnauthorizedCode(privateApi):
    client, store = privateApi
    store.create.return_value = store.authorize.return_value = None
    store.revokeAll.return_value = False
    for path, body in (("login", {"username": "abc", "password": "12345678"}), ("authorize", {"sid": SID}), ("revoke-all", {"sid": SID})):
        response = post(client, f"{PRIVATE}/{path}", body)
        assert response.status_code == 401 and response.json()["code"] == "AUTH_401_SESSION_INVALID"
        assert response.headers["WWW-Authenticate"] == "Bearer"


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
    contents += [json.dumps({**op.body, key: value}).encode()
                 for key, kind in op.fields.items() if kind == "text" for value in ("\ud800", "valid\x00text")]
    for content in contents:
        assertRejected(api.post(op.path, content=content, headers=JSON), op.code)
    assert not mock.await_count


@pytest.mark.parametrize("value", ["NaN", "Infinity", "1e999", '"\\ud800"'])
def testAppTokenRejectsInvalidJsonNumbersAndSurrogates(api, value):
    response = api.post("/api/v1/auth/app/refresh", content=f'{{"refreshToken":{value}}}'.encode(), headers=JSON)
    assertRejected(response, AUTH)


def testTaskSearchRejectsNulBeforeQuery(api):
    assertRejected(api.get("/api/v1/task", params={"q": "업무\x00"}), TASK_INPUT)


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


PROFILE_RESULT_KEYS = {"userId", "userNm", "emailTxt", "roleCd", "emailNotifyYn", "smsNotifyYn", "pushNotifyYn"}


class _FakeServiceTransaction:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


class _FakeServiceDb:
    def __init__(self, profileRow):
        self.profileRow = profileRow
        self.executed = []

    def transaction(self, isolation=None):
        return _FakeServiceTransaction()

    async def fetchOneQuery(self, query, binds=None):
        self.executed.append((query, binds))
        return self.profileRow


def _installServiceDb(monkeypatch, db):
    from lib import Database as DB

    monkeypatch.setattr(DB, "primaryManager", db)


def testRealProfileServicePreservesExactKeys(api, monkeypatch):
    from service import ProfileService

    profileRow = dict(PROFILE)
    db = _FakeServiceDb(profileRow)
    _installServiceDb(monkeypatch, db)
    user = SimpleNamespace(username="fixture")

    fetched = asyncio.run(ProfileService.getMyProfile(user))
    assert set(fetched) == PROFILE_RESULT_KEYS
    assert fetched["emailTxt"] == PROFILE["emailTxt"]
    assert fetched["roleCd"] == PROFILE["roleCd"]

    response = api.get("/api/v1/profile/me")
    assert response.status_code == 200
    assert set(response.json()["result"]) == PROFILE_RESULT_KEYS

    updatedRow = {**profileRow, "userNm": "새이름", "emailNotifyYn": False}
    db.profileRow = updatedRow
    db.executed.clear()
    updated = asyncio.run(ProfileService.updateMyProfile(user, {"userNm": "새이름", "emailNotifyYn": False}))
    assert set(updated) == PROFILE_RESULT_KEYS
    assert updated["userNm"] == "새이름" and updated["emailNotifyYn"] is False
    binds = {"userId": "fixture", "userNm": "새이름", "emailNotifyYn": False, "smsNotifyYn": None, "pushNotifyYn": None}
    assert db.executed == [("profile.updateMe", binds)]

    db.executed.clear()
    response = post(api, "/api/v1/profile/me/update", {"userNm": "새이름", "emailNotifyYn": False})
    assert response.status_code == 200
    assert set(response.json()["result"]) == PROFILE_RESULT_KEYS
    assert db.executed == [("profile.updateMe", binds)]


@pytest.mark.parametrize("changes", [{}, {"userNm": " A "}, {"userNm": "A" * 81}, {"userNm": 1, "smsNotifyYn": True}])
def testInvalidProfileUpdateNeverOpensTransaction(monkeypatch, changes):
    from service import ProfileService

    class ClosedDb:
        def transaction(self, isolation=None):
            raise AssertionError("invalid input opened a transaction")

        async def fetchOneQuery(self, query, binds=None):
            raise AssertionError("invalid input reached the database")

    _installServiceDb(monkeypatch, ClosedDb())
    with pytest.raises(ServiceError, match="AUTH_422_INVALID_INPUT"):
        asyncio.run(ProfileService.updateMyProfile(SimpleNamespace(username="fixture"), changes))


@pytest.mark.parametrize("variant", ["missing", "extra", "null", "integer"])
def testRealProfileServiceRejectsMalformedRows(api, monkeypatch, variant):
    from service import ProfileService

    profileRow: dict[str, object] = dict(PROFILE)
    if variant == "missing":
        profileRow.pop("emailTxt")
    elif variant == "extra":
        profileRow["extra"] = "private-value"
    elif variant == "null":
        profileRow["userNm"] = None
    else:
        profileRow["emailNotifyYn"] = 1
    db = _FakeServiceDb(profileRow)
    _installServiceDb(monkeypatch, db)
    user = SimpleNamespace(username="fixture")

    with pytest.raises(ValueError):
        asyncio.run(ProfileService.getMyProfile(user))
    with pytest.raises(ValueError):
        asyncio.run(ProfileService.updateMyProfile(user, {"userNm": "새이름"}))

    for response in (
        api.get("/api/v1/profile/me"),
        post(api, "/api/v1/profile/me/update", {"userNm": "새이름"}),
    ):
        assert response.status_code == 500
        assert response.json()["code"] == "HTTP_500_INTERNAL"
        assert "private-value" not in response.text
