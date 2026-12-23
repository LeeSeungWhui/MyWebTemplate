"""Exercise the mounted ASGI routes, service, journal and final serializer without a DB or lifespan."""

import asyncio
import json
from contextlib import asynccontextmanager
from copy import deepcopy
from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from lib import Database as DB, Idempotency
from lib.Auth import AuthConfig, getCurrentUser
from lib.Config import effectiveListSize, getConfig
from router import DashboardRouter
from service import SampleService


BASE = "/api/v1/dashboard"
CREATE = {"dataNm": "한글 & ?", "statCd": "ready"}
HEADERS = {"Idempotency-Key": "synthetic-retry"}
ROW = {"dataNo": 1, **CREATE, "dataDesc": "원문", "amt": 2.5, "tagJson": '["보존"]', "regDt": None}


class DashboardStore:
    """Simulate query results and savepoints; all application decisions stay in the real service."""

    dialectName = "postgresql"

    def __init__(self):
        self.rows = {}
        self.entries = {}
        self.inserts = 0
        self.events = []
        self.binds = {}
        self.commitError = None
        self.nowMs = 1000
        self.owner = SimpleNamespace(username="A")
        self.activeTask = None
        self.lock = asyncio.Lock()
        self.waiting = asyncio.Event()
        self.inserted = asyncio.Event()
        self.release = asyncio.Event()
        self.release.set()

    @asynccontextmanager
    async def transaction(self):
        task = asyncio.current_task()
        if task is self.activeTask:
            self.events.append("savepoint")
            yield
            return
        if self.lock.locked():
            self.waiting.set()
        async with self.lock:
            self.activeTask = task
            before = deepcopy((self.rows, self.entries))
            self.events.append("begin")
            try:
                yield
                if self.commitError == "aborted":
                    raise RuntimeError("commit failed")
            except BaseException:
                self.rows, self.entries = before
                self.events.append("rollback")
                raise
            else:
                if self.commitError == "unknown":
                    self.events.append("unknown")
                    raise RuntimeError("commit acknowledgement lost")
                self.events.append("commit")
            finally:
                self.activeTask = None

    def owned(self, binds):
        saved = self.rows.get(binds["dataNo"])
        return saved[1] if saved and saved[0] == binds["userId"] else None

    async def fetchAllQuery(self, query, binds=None):
        if query == "sample.dashboardStatusSummary":
            return [{"statCd": "ready", "count": 3, "amountSum": 7}]
        if query in ("sample.dashboardMonthlyTrend", "sample.dashboardRecent"):
            return []
        assert binds is not None
        self.binds[query] = binds
        rows = [row for owner, row in self.rows.values() if owner == binds["userId"]]
        if query == "dashboard.statusSummary":
            return [{"statCd": "ready", "count": len(rows), "amountSum": sum(row["amt"] for row in rows)}] if rows else []
        assert query == "dashboard.list"
        return rows[binds["offset"]:binds["offset"] + binds["limit"]]

    async def fetchOneQuery(self, query, binds):
        if query.startswith("idempotency."):
            assert self.activeTask is asyncio.current_task()
            key = binds["scopeType"], binds["idempotencyKey"]
            if query == "idempotency.getEntry":
                return self.entries.get(key)
            assert query == "idempotency.claimEntry"
            if key in self.entries:
                return None
            self.entries[key] = {"statusCd": "pending", "responseJson": None,
                                 "payloadDigest": binds["payloadDigest"], "expiresAtMs": binds["expiresAtMs"]}
            return {"statusCd": "pending"}
        self.binds[query] = binds
        if query == "dashboard.listCount":
            return {"totalCount": sum(owner == binds["userId"] for owner, _ in self.rows.values())}
        if query == "dashboard.detail":
            return self.owned(binds)
        assert self.activeTask is asyncio.current_task()
        if query == "dashboard.deleteReturning":
            if self.owned(binds) is None:
                return None
            del self.rows[binds["dataNo"]]
            return {"dataNo": binds["dataNo"]}
        assert query == "dashboard.createReturning"
        self.inserts += 1
        dataNo = max(self.rows, default=0) + 1
        row = {"dataNo": dataNo, "dataNm": binds["dataNm"], "statCd": binds["statCd"],
               "dataDesc": binds["dataDesc"], "amt": binds["amt"], "tagJson": binds["tagJson"], "regDt": None}
        self.rows[dataNo] = binds["userId"], row
        self.inserted.set()
        await self.release.wait()
        return {"dataNo": dataNo}

    async def executeQuery(self, query, binds):
        if query == "idempotency.deleteExpired":
            assert self.activeTask is not asyncio.current_task()
            self.entries = {k: v for k, v in self.entries.items() if v["expiresAtMs"] > binds["nowMs"]}
            self.events.append("cleanup")
            return
        assert self.activeTask is asyncio.current_task()
        if query == "idempotency.completeEntry":
            entry = self.entries[binds["scopeType"], binds["idempotencyKey"]]
            entry.update(statusCd="done", responseJson=binds["responseJson"])
            return
        assert query == "dashboard.update"
        self.binds[query] = binds
        row = self.owned(binds)
        if row is None:
            return 0
        for name in ("dataNm", "dataDesc", "statCd", "amt", "tagJson"):
            if binds["set" + name[0].upper() + name[1:]]:
                row[name] = binds[name]
        return 1


@pytest.fixture
def store(monkeypatch):
    from server import app

    db = DashboardStore()
    monkeypatch.setattr(DB, "getManager", lambda: db)
    monkeypatch.setattr(Idempotency, "time", SimpleNamespace(time_ns=lambda: db.nowMs * 1_000_000))
    monkeypatch.setitem(app.dependency_overrides, getCurrentUser, lambda: db.owner)
    return db


@pytest.fixture
def client(store, monkeypatch):
    from server import app

    render = JSONResponse.render

    def recordBytes(response, content):
        encoded = render(response, content)
        if content["status"] is True:
            store.events.append("bytes")
        return encoded

    async def observedApp(scope, receive, send):
        async def recordSend(message):
            if message["type"] == "http.response.start":
                store.events.append(message["status"])
            await send(message)

        await app(scope, receive, recordSend)

    monkeypatch.setattr(JSONResponse, "render", recordBytes)
    api = TestClient(observedApp, raise_server_exceptions=False)
    try:
        yield api
    finally:
        api.close()


def assertEnvelope(response, status, code=None):
    assert response.status_code == status
    body = response.json()
    assert body["status"] is (status < 400)
    assert body["requestId"] == response.headers["X-Request-Id"]
    assert response.headers["Cache-Control"] == "no-store"
    assert body["message"]
    if code:
        assert body["code"] == code
    return body.get("result")


def testDashboardAndSampleAreDistinctAtRuntime(client, store, monkeypatch):
    monkeypatch.setattr(SampleService, "ensureBootstrap", AsyncMock())
    store.rows[1] = "A", {**ROW, "amt": Decimal("2.5"), "regDt": datetime(2026, 12, 16)}
    store.rows[2] = "B", {**ROW, "dataNo": 2, "amt": 100}
    detail = assertEnvelope(client.get(BASE + "/1"), 200)
    assert detail == {**ROW, "regDt": "2026-12-16T00:00:00"}
    listing = assertEnvelope(client.get(BASE), 200)
    assert listing["dataTemplateList"] == [detail]
    assert listing["listMetaObj"]["totalCount"] == 1
    stats = assertEnvelope(client.get(BASE + "/stats"), 200)
    assert stats == {"totalCount": 1, "totalAmount": 2.5,
                     "statusSummaryList": [{"statCd": "ready", "count": 1, "amountSum": 2.5}]}
    sample = assertEnvelope(client.get("/api/v1/sample/dashboard"), 200)
    assert sample["statusSummaryList"][0] == {"status": "ready", "count": 3, "amountSum": 7}
    assert all("statCd" not in row for row in sample["statusSummaryList"])
    assertEnvelope(client.get(BASE + "/2"), 404, "DASH_404_NOT_FOUND")
    assertEnvelope(client.post(BASE + "/2/update", json={"amt": 0}), 404, "DASH_404_NOT_FOUND")
    assertEnvelope(client.post(BASE + "/2/delete"), 404, "DASH_404_NOT_FOUND")
    assert store.rows[2][1]["amt"] == 100
    assert store.events.count("rollback") == 2


@pytest.mark.parametrize(("method", "suffix"), [
    ("GET", ""), ("GET", "/stats"), ("GET", "/1"), ("POST", ""), ("POST", "/1/update"), ("POST", "/1/delete"),
])
def testDashboardAuthAndUnavailableStore(client, store, monkeypatch, method, suffix):
    from server import app

    with monkeypatch.context() as patch:
        patch.delitem(app.dependency_overrides, getCurrentUser)
        patch.setattr(AuthConfig, "tokenEnable", True)
        response = client.request(method, BASE + suffix, content=b"{", headers={"Content-Type": "application/json"})
        assertEnvelope(response, 401, "AUTH_401_UNAUTHORIZED")
        assert response.headers["WWW-Authenticate"] == "Bearer"
    monkeypatch.setattr(DB, "getManager", lambda: None)
    body = CREATE if method == "POST" and suffix != "/1/delete" else None
    assertEnvelope(client.request(method, BASE + suffix, json=body), 503, "DB_503_NOT_READY")
    assert not store.binds and "begin" not in store.events


@pytest.mark.parametrize("sort", ["data_nm_asc", "data_nm_desc", "reg_dt_asc", "reg_dt_desc", "amt_asc", "amt_desc",
                                  "unsupported_asc", None])
def testSortAndPaginationAtServiceBoundary(client, store, sort):
    query = {"q": "  한글 & ?  ", "statCd": " READY ", "page": " 100001 ", "size": "501"}
    if sort:
        query["sort"] = sort
    result = assertEnvelope(client.get(BASE, params=query), 200)
    expected = "reg_dt_desc" if sort in (None, "unsupported_asc") else sort
    size = effectiveListSize(getConfig(), 500, section="API_POLICY.dashboard.list", maximum=500)
    assert result["listMetaObj"] == {"page": 100000, "size": size, "sort": expected,
                                     "q": "한글 & ?", "statCd": "ready", "totalCount": 0}
    filters = {"userId": "A", "q": "한글 & ?", "qLike": "%한글 & ?%", "statCd": "ready"}
    assert store.binds["dashboard.listCount"] == filters
    assert store.binds["dashboard.list"] == {**filters, "sort": expected, "offset": 99999 * size, "limit": size}


@pytest.mark.parametrize("query", ["status=ready", "status=ready&statCd=done", "statCd=invalid", "page=1.5", "size=0.1",
                                   "sort=title_asc", "sort=title_desc", "sort=%20TITLE_ASC%20",
                                   "sort=title_asc&statCd=ready", "sort=title_desc&statCd=ready",
                                   "status=ready&statCd=done&sort=data_nm_asc", "status=ready&statCd=done&sort=data_nm_desc"])
def testRejectedDashboardQueriesNeverDispatch(client, store, query):
    assertEnvelope(client.get(BASE + "?" + query), 422)
    assert not store.binds


@pytest.mark.parametrize("query", ["foo=1", "pageSize=5", "_=1", "foo=1&pageSize=5&_=1"])
def testUnrelatedQueryKeysRemainIgnored(client, store, query):
    result = assertEnvelope(client.get(f"{BASE}?{query}&statCd=ready"), 200)
    assert result["listMetaObj"] == {
        "page": 1, "size": 20, "sort": "reg_dt_desc", "q": "", "statCd": "ready", "totalCount": 0,
    }
    assert store.binds["dashboard.list"]["statCd"] == "ready"


@pytest.mark.parametrize("query", ["status", "status=&statCd=ready", "foo=1&status=done&status=&statCd=done"])
def testRetiredStatusCannotHideAmongIgnoredQueryKeys(client, store, query):
    assertEnvelope(client.get(BASE + "?" + query), 422, "DASH_422_INVALID_INPUT")
    assert not store.binds


@pytest.mark.parametrize("sorts", [
    ["title_asc", "amt_desc"],
    ["amt_desc", "title_asc"],
    ["  TiTLe_DeSC ", "data_nm_asc"],
    ["data_nm_asc", "  TiTLe_DeSC "],
    ["reg_dt_desc", " TITLE_ASC ", "amt_asc"],
])
def testRetiredSortCannotHideAmongRepeatedKeys(client, store, monkeypatch, sorts):
    listing = AsyncMock()
    monkeypatch.setattr(DashboardRouter.DashboardService, "listDataTemplates", listing)
    assertEnvelope(client.get(BASE, params={"sort": sorts}), 422, "DASH_422_INVALID_INPUT")
    listing.assert_not_called()
    assert not store.binds


def testRepeatedSortKeepsLastValueAndAuthPrecedence(client, store, monkeypatch):
    from server import app

    with monkeypatch.context() as patch:
        patch.delitem(app.dependency_overrides, getCurrentUser)
        patch.setattr(AuthConfig, "tokenEnable", True)
        response = client.get(BASE + "?sort=title_desc&sort=amt_asc")
        assertEnvelope(response, 401, "AUTH_401_UNAUTHORIZED")
        assert response.headers["WWW-Authenticate"] == "Bearer"
        assert not store.binds

    result = assertEnvelope(client.get(BASE + "?sort=amt_desc&foo=1&sort=data_nm_asc"), 200)
    assert result["listMetaObj"]["sort"] == "data_nm_asc"
    assert store.binds["dashboard.list"]["sort"] == "data_nm_asc"


def testDashboardPaginationDefaultsAndMinimum(client, store):
    for query, page, size in (("", 1, 20), ("?page=1&size=0", 1, 1), ("?page=-1&size=-2", 1, 1)):
        result = assertEnvelope(client.get(BASE + query), 200)
        assert result["listMetaObj"] == {"page": page, "size": size, "sort": "reg_dt_desc", "q": "", "statCd": "", "totalCount": 0}
        assert store.binds["dashboard.list"]["offset"] == 0


@pytest.mark.parametrize("suffix", ["", "/1/update"])
def testDashboardInvalidWritesNeverStartTransaction(client, store, suffix):
    target = BASE + suffix
    for key in ("title", "description", "status", "amount", "tags", "id", "createdAt", "dataId", "dataNo", "regDt", "userId", "extra"):
        for payload in ({key: "private-value"}, {**CREATE, key: "private-value"}):
            response = client.post(target, json=payload)
            assertEnvelope(response, 422, "DASH_422_INVALID_INPUT")
            assert "private-value" not in response.text
    for bad in ({"dataNm": " "}, {"dataNm": "가" * 201}, {"statCd": "unknown"}, {"statCd": " "}, {"dataNm": 1},
                {"amt": True}, {"amt": "1"}, {"tagJson": [1]}, {"dataDesc": 3}, {"tagJson": {}}):
        assertEnvelope(client.post(target, json={**CREATE, **bad}), 422, "DASH_422_INVALID_INPUT")
    for content in (b"{", b'{"dataNm":"test","statCd":"ready","amt":1e309}', b"null", b"[]"):
        assertEnvelope(client.post(target, content=content, headers={"Content-Type": "application/json"}),
                       422, "DASH_422_INVALID_INPUT")
    for payload in ({}, {"amt": None}, {"dataNm": None, "statCd": None, "tagJson": None}):
        assertEnvelope(client.post(target, json=payload), 422, "DASH_422_INVALID_INPUT")
    assert "begin" not in store.events and not store.binds


@pytest.mark.parametrize(("invalid", "status", "code"), [
    ("0", 404, "DASH_404_NOT_FOUND"), ("-1", 404, "DASH_404_NOT_FOUND"),
    (str(2**53), 404, "DASH_404_NOT_FOUND"), (str(2**63), 404, "DASH_404_NOT_FOUND"),
    ("1.5", 422, "VALID_422_REQUEST"), ("not-a-number", 422, "VALID_422_REQUEST"),
])
def testInvalidDataNoNeverReachesPersistence(client, store, invalid, status, code):
    path = f"{BASE}/{invalid}"
    assertEnvelope(client.get(path), status, code)
    assertEnvelope(client.post(path + "/update", json={"amt": 0}), status, code)
    assertEnvelope(client.post(path + "/delete"), status, code)
    assert not store.binds and "begin" not in store.events


def testAnonymousDeleteRejectsFramingOnlyAfterAuthentication(client, store, monkeypatch):
    from server import app

    monkeypatch.delitem(app.dependency_overrides, getCurrentUser)
    monkeypatch.setattr(AuthConfig, "tokenEnable", True)
    for headers, content in (({}, b"{}"), ({"Transfer-Encoding": "chunked"}, b""), ({"Content-Length": "1"}, b"")):
        response = client.post(BASE + "/1/delete", headers=headers, content=content)
        assertEnvelope(response, 401, "AUTH_401_UNAUTHORIZED")
        assert response.headers["WWW-Authenticate"] == "Bearer"
    assert not store.binds and "begin" not in store.events


def testDashboardDeleteRequiresEmptyRequestAfterAuth(client, store):
    path = BASE + "/1/delete"
    for headers, content in (({}, b"{}"), ({"Content-Type": "application/json"}, b"{}"),
                             ({"Content-Length": "0"}, b"x"), ({"Content-Length": "1"}, b""),
                             ({"Transfer-Encoding": "chunked"}, b""), ({"Transfer-Encoding": "chunked"}, b"x")):
        assertEnvelope(client.post(path, headers=headers, content=content), 415, "HTTP_415")
    assert "begin" not in store.events
    for length in (None, "0"):
        store.rows[1] = "A", ROW.copy()
        request = client.build_request("POST", path)
        if length is None:
            request.headers.pop("content-length", None)
        else:
            request.headers["content-length"] = length
        assert assertEnvelope(client.send(request), 200) == {"dataNo": 1}
        assert not store.rows


def testDashboardDefaultsAndPartialUpdateBinds(client, store):
    for options in ({}, {"dataDesc": None, "amt": None, "tagJson": None}):
        created = assertEnvelope(client.post(BASE, json={**CREATE, **options}), 201)
        assert created == {**CREATE, "dataNo": store.inserts, "regDt": None, "dataDesc": "", "amt": 0, "tagJson": "[]"}
    item = {"dataNm": "가" * 200, "dataDesc": "원문", "statCd": "running", "amt": 2.5, "tagJson": [" 보존 ", " "]}
    created = assertEnvelope(client.post(BASE, json={**item, "dataNm": f' {item["dataNm"]} '}), 201)
    assert created == {**item, "dataNo": 3, "regDt": None, "tagJson": '["보존"]'}
    path = BASE + "/3/update"
    updated = assertEnvelope(client.post(path, json={"amt": 0}), 200)
    assert updated == {**created, "amt": 0}
    assert store.binds["dashboard.update"] == {
        "dataNo": 3, "userId": "A", "setDataNm": False, "dataNm": None, "setDataDesc": False, "dataDesc": None,
        "setStatCd": False, "statCd": None, "setAmt": True, "amt": 0, "setTagJson": False, "tagJson": None,
    }
    cleared = assertEnvelope(client.post(path, json={"dataDesc": "", "amt": None, "tagJson": None}), 200)
    assert cleared == {**updated, "dataDesc": ""}
    for tagJson in ('[" A ", "B"]', " A, , B ", ["A", " B "]):
        assert assertEnvelope(client.post(path, json={"tagJson": tagJson}), 200) == {**cleared, "tagJson": '["A", "B"]'}


def writeRequest(client, operation):
    if operation == "update":
        return client.post(BASE + "/1/update", json={"amt": 0})
    if operation == "delete":
        return client.post(BASE + "/1/delete")
    return client.post(BASE, json=CREATE, headers={} if operation == "plain" else HEADERS)


@pytest.mark.parametrize("operation", ["plain", "keyed", "update", "delete", "replay"])
@pytest.mark.parametrize("fault", ["missing", "type", "target", "extra", "requestId", "status", "message", "serialize"])
def testWriteFailuresRollbackBeforeSendAndRetry(client, store, monkeypatch, operation, fault):
    if operation in ("update", "delete"):
        store.rows[1] = "A", ROW.copy()
    elif operation == "replay":
        assertEnvelope(writeRequest(client, operation), 201)
    before = deepcopy((store.rows, store.entries))
    if operation in ("keyed", "replay"):
        # Housekeeping commits separately; a later rollback must not resurrect unrelated expired entries.
        store.entries["other", "expired"] = {"expiresAtMs": store.nowMs}
    store.events.clear()
    original = DashboardRouter.successResponse

    def corrupt(result, message):
        body = original(result=result, message=message)
        if fault == "missing":
            result.pop("dataNo" if operation == "delete" else "regDt")
        elif fault == "type":
            result["dataNo" if operation == "delete" else "amt"] = "private-value"
        elif fault == "target":
            result["dataNo"] += 1
        elif fault == "extra":
            result["private"] = "private-value"
        elif fault == "requestId":
            body.pop("requestId")
        elif fault == "status":
            body["status"] = 1
        elif fault == "message":
            body["message"] = "private-value"
        return body

    render = JSONResponse.render

    def failSerialization(response, content):
        if content["status"] is not True:
            return render(response, content)
        store.events.append("serializer failed")
        raise ValueError("private-value")

    with monkeypatch.context() as patch:
        if fault == "serialize":
            patch.setattr(JSONResponse, "render", failSerialization)
        else:
            patch.setattr(DashboardRouter, "successResponse", corrupt)
        failed = writeRequest(client, operation)
    assertEnvelope(failed, 500, "HTTP_500_INTERNAL")
    assert "private-value" not in failed.text
    assert (store.rows, store.entries) == before
    begin = ["cleanup", "begin"] if operation in ("keyed", "replay") else ["begin"]
    assert store.events == [*begin, *(["serializer failed"] if fault == "serialize" else []), "rollback", 500]
    assert not any(event in (200, 201) for event in store.events)
    store.events.clear()
    expected = 200 if operation in ("delete", "update") else 201
    result = assertEnvelope(writeRequest(client, operation), expected)
    assert result["dataNo"] == 1
    assert store.events == [*begin, "bytes", "commit", expected]
    assert len(store.rows) == int(operation != "delete")
    assert len(store.entries) == int(operation in ("keyed", "replay"))
    if operation == "replay":
        assert store.inserts == 1
    if operation == "update":
        assert store.rows[1][1]["amt"] == 0


@pytest.mark.parametrize("fault", ["missing", "wrong-target", "unsafe", "boolean", "string", "extra"])
@pytest.mark.parametrize("operation", ["keyed", "update", "delete", "replay"])
def testInvalidStoredResultsFailClosed(client, store, monkeypatch, operation, fault):
    if operation in ("update", "delete"):
        store.rows[1] = "A", ROW.copy()
    if operation == "replay":
        assertEnvelope(writeRequest(client, operation), 201)
    before = deepcopy((store.rows, store.entries))
    fetch = store.fetchOneQuery

    async def invalid(query, binds):
        row = await fetch(query, binds)
        if query not in ("dashboard.detail", "dashboard.deleteReturning", "idempotency.getEntry"):
            return row
        result = json.loads(row["responseJson"]) if operation == "replay" else row.copy()
        if fault == "missing":
            result.pop("dataNo" if operation == "delete" else "dataDesc")
        elif fault == "extra":
            result["userId"] = "private-value"
        else:
            result["dataNo"] = {"wrong-target": 0 if operation == "replay" else 2,
                                "unsafe": 2**53, "boolean": True, "string": "1"}[fault]
        return {**row, "responseJson": json.dumps(result)} if operation == "replay" else result

    store.events.clear()
    with monkeypatch.context() as patch:
        patch.setattr(store, "fetchOneQuery", invalid)
        response = writeRequest(client, operation)
    assertEnvelope(response, 500)
    assert "private-value" not in response.text
    assert (store.rows, store.entries) == before
    assert store.events[-2:] == ["rollback", 500]
    assertEnvelope(writeRequest(client, operation), 201 if operation in ("keyed", "replay") else 200)
    if operation == "replay":
        assert store.inserts == 1


@pytest.mark.parametrize("operation", ["plain", "keyed", "update", "delete", "replay"])
@pytest.mark.parametrize("outcome", ["aborted", "unknown"])
def testCommitFailureDoesNotRetryOrSendSuccess(client, store, operation, outcome):
    if operation in ("delete", "update"):
        store.rows[1] = "A", ROW.copy()
    if operation == "replay":
        assertEnvelope(writeRequest(client, operation), 201)
    store.events.clear()
    before = deepcopy((store.rows, store.entries))
    store.commitError = outcome
    assertEnvelope(writeRequest(client, operation), 500)
    assert store.inserts == int(operation in ("plain", "keyed", "replay"))
    assert store.events == [
        *(["cleanup"] if operation in ("keyed", "replay") else []), "begin",
        "bytes", "rollback" if outcome == "aborted" else "unknown", 500,
    ]
    if outcome == "aborted" or operation == "replay":
        assert (store.rows, store.entries) == before
    elif operation == "delete":
        assert not store.rows
    elif operation == "update":
        assert store.rows[1][1]["amt"] == 0
    else:
        assert len(store.rows) == 1 and len(store.entries) == int(operation == "keyed")
    if operation == "keyed":
        store.commitError = None
        assertEnvelope(writeRequest(client, "keyed"), 201)
        assert store.inserts == (1 if outcome == "unknown" else 2)
        assert len(store.entries) == len(store.rows) == 1


def testInvalidKeyPerformsNoCleanupOrBusinessWrite(client, store):
    response = client.post(BASE, json=CREATE, headers={"Idempotency-Key": "short"})
    assertEnvelope(response, 422, "IDEMPOTENCY_422_INVALID_INPUT")
    assert store.events == [422] and not store.rows


@pytest.mark.parametrize("sensitive", [False, True])
def testOtherJournalConsumersRetainLocalTransactionAndUnkeyedCallback(store, sensitive):
    async def write():
        store.events.append("write")
        return {"saved": True}

    async def submit(key):
        return await Idempotency.runIdempotentWrite("other", key, {"value": 1}, write, sensitive=sensitive)

    assert asyncio.run(submit(None)) == {"saved": True}
    assert store.events == ["write"] and not store.entries
    store.events.clear()
    assert asyncio.run(submit("other-retry")) == {"saved": True}
    assert store.events == ["cleanup", "begin", "write", "commit"]
    store.events.clear()
    assert asyncio.run(submit("other-retry")) == {"saved": True}
    assert store.events == ["cleanup", "begin", "commit"]
    assert len(store.entries) == 1


def testOwnerScopedReplayAfterLostResponseAndConflict(client, store):
    # Ignore the first response body to model a lost acknowledgement.
    assert client.post(BASE, json={**CREATE, "amt": None}, headers=HEADERS).status_code == 201
    replay = assertEnvelope(client.post(BASE, json={"dataNm": " 한글 & ? ", "statCd": " READY ", "amt": 0}, headers=HEADERS), 201)
    assert replay == store.rows[1][1]
    assertEnvelope(client.post(BASE, json={**CREATE, "amt": 1}, headers=HEADERS), 409, "IDEMPOTENCY_409_PAYLOAD_MISMATCH")
    assert store.inserts == len(store.entries) == 1
    store.owner.username = "B"
    second = assertEnvelope(writeRequest(client, "keyed"), 201)
    assert second["dataNo"] == 2
    assert assertEnvelope(writeRequest(client, "keyed"), 201) == second
    assert store.inserts == len(store.entries) == 2
    store.owner.username = "A"
    assertEnvelope(client.post(BASE + "/1/delete"), 200)
    assert assertEnvelope(writeRequest(client, "keyed"), 201) == replay
    assert store.inserts == 2 and 1 not in store.rows


def testDuplicateSubmissionsWaitForTheSameWinner(store):
    from server import app

    async def submit():
        store.release.clear()
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://testserver") as api:
            async with asyncio.timeout(5), asyncio.TaskGroup() as group:
                first = group.create_task(api.post(BASE, json=CREATE, headers=HEADERS))
                await store.inserted.wait()
                second = group.create_task(api.post(BASE, json=CREATE, headers=HEADERS))
                await store.waiting.wait()
                assert not first.done() and not second.done()
                store.release.set()
            assert assertEnvelope(first.result(), 201) == assertEnvelope(second.result(), 201)

    asyncio.run(submit())
    assert store.inserts == len(store.rows) == len(store.entries) == 1


@pytest.mark.parametrize("delta", [-1, 0, 1])
def testExpiryBoundaryAndPendingJournal(client, store, delta):
    now = store.nowMs
    first = assertEnvelope(writeRequest(client, "keyed"), 201)
    entry = next(iter(store.entries.values()))
    assert entry["expiresAtMs"] == now + 24 * 60 * 60 * 1000
    entry["statusCd"] = "pending"
    assertEnvelope(writeRequest(client, "keyed"), 409, "IDEMPOTENCY_409_IN_PROGRESS")
    assert store.inserts == 1
    next(iter(store.entries.values()))["statusCd"] = "done"
    store.nowMs = entry["expiresAtMs"] + delta
    result = assertEnvelope(writeRequest(client, "keyed"), 201)
    if delta < 0:
        assert result == first and store.inserts == 1
    else:
        assert result["dataNo"] != first["dataNo"] and store.inserts == 2
    assert len(store.entries) == 1


@pytest.mark.parametrize("delta", [-1, 0, 1])
def testPriorContractCannotReplayAcrossExpiry(client, store, delta):
    assertEnvelope(writeRequest(client, "keyed"), 201)
    (scope, _), entry = next(iter(store.entries.items()))
    previous = {"title": CREATE["dataNm"], "description": "", "status": "ready", "amount": 0.0,
                "tags": "[]", "userId": "A"}
    entry["payloadDigest"] = Idempotency.buildIdempotencyPayloadDigest(scope, previous)
    entry["responseJson"] = json.dumps({"id": 1, "title": CREATE["dataNm"], "status": "ready"})
    store.nowMs = entry["expiresAtMs"] + delta
    response = writeRequest(client, "keyed")
    if delta < 0:
        assertEnvelope(response, 409, "IDEMPOTENCY_409_PAYLOAD_MISMATCH")
        assert store.inserts == 1
    else:
        result = assertEnvelope(response, 201)
        assert result == store.rows[2][1] and "id" not in result
        assert store.inserts == 2
