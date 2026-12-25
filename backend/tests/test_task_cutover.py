"""Exercise the mounted ASGI routes, service, journal and commit order without a DB or lifespan."""

import asyncio
import json
from contextlib import asynccontextmanager
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace

import httpx
import pytest
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from lib import Database as DB, Idempotency
from lib.Auth import AuthConfig, getCurrentUser


BASE = "/api/v1/task"
CREATE = {"taskNm": "한글 & ?", "taskSt": "ready"}
HEADERS = {"Idempotency-Key": "synthetic-retry"}
NOW = datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)
STAMP = "2026-01-02T03:04:05.000+00:00"
ROW = {"taskId": 1, **CREATE, "taskDesc": "원문", "taskAmt": Decimal("2.5"), "tagJson": '["보존"]',
       "insertDt": NOW, "updateDt": NOW}
LEGACY_AMOUNT = "10000000000000000303786028427003666890752"  # int(1e40): 41 digits, stored by the former numeric API.
ITEM = {**ROW, "taskAmt": "2.5", "tagJson": ["보존"], "insertDt": STAMP, "updateDt": STAMP}


class TaskStore:
    """Simulate query results and savepoints; all application decisions stay in the real service."""


    def __init__(self):
        self.rows = {}
        self.entries = {}
        self.inserts = 0
        self.events = []
        self.binds = {}
        self.commitError = None
        self.nowDt = NOW
        self.owner = SimpleNamespace(username="A")
        self.activeTask = None
        self.lock = asyncio.Lock()
        self.waiting = asyncio.Event()
        self.inserted = asyncio.Event()
        self.release = asyncio.Event()
        self.release.set()

    @asynccontextmanager
    async def transaction(self, *, isolation=None):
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
        saved = self.rows.get(binds["taskId"])
        return saved[1] if saved and saved[0] == binds["userId"] else None

    async def fetchAllQuery(self, query, binds=None):
        assert binds is not None
        self.binds[query] = binds
        rows = [row for owner, row in self.rows.values() if owner == binds["userId"]]
        if query == "task.statusSummary":
            return [{"taskSt": "ready", "taskCnt": len(rows), "taskAmtSum": sum(row["taskAmt"] for row in rows)}] if rows else []
        assert query == "task.list"
        return rows[binds["offset"]:binds["offset"] + binds["limit"]]

    async def fetchOneQuery(self, query, binds):
        if query.startswith("idempotency."):
            assert self.activeTask is asyncio.current_task()
            key = binds["scopeId"], binds["idempotencyId"]
            if query == "idempotency.getEntry":
                return self.entries.get(key)
            assert query == "idempotency.claimEntry"
            if key in self.entries:
                return None
            self.entries[key] = {"requestSt": "pending", "responseJson": None,
                                 "payloadDigestTxt": binds["payloadDigestTxt"], "expireDt": binds["expireDt"]}
            return {"requestSt": "pending"}
        self.binds[query] = binds
        if query == "task.listCount":
            return {"totalCount": sum(owner == binds["userId"] for owner, _ in self.rows.values())}
        if query == "task.detail":
            return self.owned(binds)
        assert self.activeTask is asyncio.current_task()
        if query == "task.deleteReturning":
            if self.owned(binds) is None:
                return None
            del self.rows[binds["taskId"]]
            return {"taskId": binds["taskId"]}
        if query == "task.update":
            row = self.owned(binds)
            if row is None:
                return None
            for name in ("taskNm", "taskDesc", "taskSt", "taskAmt", "tagJson"):
                if binds["set" + name[0].upper() + name[1:]]:
                    row[name] = binds[name]
            row["updateDt"] = self.nowDt + timedelta(seconds=1)
            return row.copy()
        assert query == "task.createReturning"
        self.inserts += 1
        taskId = max(self.rows, default=0) + 1
        row = {"taskId": taskId, "taskNm": binds["taskNm"], "taskSt": binds["taskSt"],
               "taskDesc": binds["taskDesc"], "taskAmt": binds["taskAmt"], "tagJson": binds["tagJson"],
               "insertDt": NOW, "updateDt": NOW}
        self.rows[taskId] = binds["userId"], row
        self.inserted.set()
        await self.release.wait()
        return row.copy()

    async def executeQuery(self, query, binds):
        if query == "idempotency.deleteExpired":
            assert self.activeTask is not asyncio.current_task()
            self.entries = {k: v for k, v in self.entries.items() if v["expireDt"] > binds["nowDt"]}
            self.events.append("cleanup")
            return
        assert self.activeTask is asyncio.current_task()
        assert query == "idempotency.completeEntry"
        entry = self.entries[binds["scopeId"], binds["idempotencyId"]]
        entry.update(requestSt="done", responseJson=binds["responseJson"])


@pytest.fixture
def store(monkeypatch):
    from server import app

    db = TaskStore()
    monkeypatch.setattr(DB, "getManager", lambda: db)
    monkeypatch.setattr(Idempotency, "datetime", SimpleNamespace(now=lambda _zone: db.nowDt))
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


def testTaskServesOnlyOwnedRows(client, store):
    store.rows[1] = "A", ROW.copy()
    store.rows[2] = "B", {**ROW, "taskId": 2, "taskAmt": Decimal(100)}
    detail = assertEnvelope(client.get(BASE + "/1"), 200)
    assert detail == ITEM
    listing = assertEnvelope(client.get(BASE), 200)
    assert listing["taskList"] == [detail]
    assert listing["listMetaObj"]["totalCount"] == 1
    stats = assertEnvelope(client.get(BASE + "/stats"), 200)
    assert stats == {"totalCount": 1, "totalTaskAmt": "2.5",
                     "taskStSummaryList": [{"taskSt": "ready", "taskCnt": 1, "taskAmtSum": "2.5"}]}
    assertEnvelope(client.get(BASE + "/2"), 404, "TASK_404_NOT_FOUND")
    assertEnvelope(client.post(BASE + "/2/update", json={"taskAmt": "0"}), 404, "TASK_404_NOT_FOUND")
    assertEnvelope(client.post(BASE + "/2/delete"), 404, "TASK_404_NOT_FOUND")
    assert store.rows[2][1]["taskAmt"] == 100
    assert store.events.count("rollback") == 2


@pytest.mark.parametrize(("method", "suffix"), [
    ("GET", ""), ("GET", "/stats"), ("GET", "/1"), ("POST", ""), ("POST", "/1/update"), ("POST", "/1/delete"),
])
def testTaskAuthAndUnavailableStore(client, store, monkeypatch, method, suffix):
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


@pytest.mark.parametrize("sort", ["task_nm_asc", "task_nm_desc", "insert_dt_asc", "insert_dt_desc", "task_amt_asc", "task_amt_desc",
                                  " TASK_NM_ASC ", "", None])
def testSortAndPaginationAtServiceBoundary(client, store, sort):
    query = {"q": "  한글 & ?  ", "taskSt": " READY ", "page": " 100001 ", "size": "501"}
    if sort is not None:
        query["sort"] = sort
    result = assertEnvelope(client.get(BASE, params=query), 200)
    expected = (sort or "").strip().lower() or "insert_dt_desc"
    size = 200  # config.example.ini의 [API_POLICY.task.list]. 100이면 INI 섹션 이름이 예전 것이다.
    assert result["listMetaObj"] == {"page": 100000, "size": size, "sort": expected,
                                     "q": "한글 & ?", "taskSt": "ready", "totalCount": 0}
    filters = {"userId": "A", "q": "한글 & ?", "qLike": "%한글 & ?%", "taskSt": "ready"}
    assert store.binds["task.listCount"] == filters
    assert store.binds["task.list"] == {**filters, "sort": expected, "offset": 99999 * size, "limit": size}


@pytest.mark.parametrize("query", ["taskSt=invalid", "page=1.5", "size=0.1", "sort=unsupported_asc", "sort=task_nm",
                                   "sort=task_nm_asc&sort=unsupported", "sort=insert_dt_desc%3BDROP"])
def testRejectedTaskQueriesNeverDispatch(client, store, query):
    assertEnvelope(client.get(BASE + "?" + query), 422)
    assert not store.binds


@pytest.mark.parametrize("query", ["foo=1", "pageSize=5", "status=done", "foo=1&pageSize=5&_=1"])
def testUnrelatedQueryKeysRemainIgnored(client, store, query):
    result = assertEnvelope(client.get(f"{BASE}?{query}&taskSt=ready"), 200)
    assert result["listMetaObj"] == {
        "page": 1, "size": 20, "sort": "insert_dt_desc", "q": "", "taskSt": "ready", "totalCount": 0,
    }
    assert store.binds["task.list"]["taskSt"] == "ready"


def testRepeatedSortKeepsLastValue(client, store):
    result = assertEnvelope(client.get(BASE + "?sort=task_amt_desc&foo=1&sort=task_nm_asc"), 200)
    assert result["listMetaObj"]["sort"] == "task_nm_asc"
    assert store.binds["task.list"]["sort"] == "task_nm_asc"


def testTaskPaginationDefaultsAndMinimum(client, store):
    for query, page, size in (("", 1, 20), ("?page=1&size=0", 1, 1), ("?page=-1&size=-2", 1, 1)):
        result = assertEnvelope(client.get(BASE + query), 200)
        assert result["listMetaObj"] == {"page": page, "size": size, "sort": "insert_dt_desc", "q": "", "taskSt": "", "totalCount": 0}
        assert store.binds["task.list"]["offset"] == 0


@pytest.mark.parametrize("suffix", ["", "/1/update"])
def testInvalidTaskWritesNeverStartTransaction(client, store, suffix):
    target = BASE + suffix
    for key in ("title", "unknown", "taskId", "insertDt", "updateDt", "userId", "extra"):
        for payload in ({key: "private-value"}, {**CREATE, key: "private-value"}):
            response = client.post(target, json=payload)
            assertEnvelope(response, 422, "TASK_422_INVALID_INPUT")
            assert "private-value" not in response.text
    for bad in ({"taskNm": " "}, {"taskNm": "가" * 201}, {"taskSt": "unknown"}, {"taskSt": " "}, {"taskNm": 1},
                {"taskAmt": True}, {"taskAmt": 1}, {"taskAmt": 1.5}, {"taskAmt": ""}, {"taskAmt": " 1"}, {"taskAmt": "5000-"},
                {"taskAmt": "1e"}, {"taskAmt": "1-2"}, {"taskAmt": "."}, {"taskAmt": "1" * 50}, {"tagJson": [1]}, {"taskDesc": 3}, {"tagJson": {}}, {"tagJson": "A, B"}, {"tagJson": '["A"]'}):
        assertEnvelope(client.post(target, json={**CREATE, **bad}), 422, "TASK_422_INVALID_INPUT")
    for content in (b"{", b'{"taskNm":"test","taskSt":"ready","taskAmt":1e309}', b"null", b"[]"):
        assertEnvelope(client.post(target, content=content, headers={"Content-Type": "application/json"}),
                       422, "TASK_422_INVALID_INPUT")
    for payload in ({}, {"taskAmt": None}, {"taskNm": None, "taskSt": None, "tagJson": None}):
        assertEnvelope(client.post(target, json=payload), 422, "TASK_422_INVALID_INPUT")
    assert "begin" not in store.events and not store.binds


@pytest.mark.parametrize(("invalid", "status", "code"), [
    ("0", 404, "TASK_404_NOT_FOUND"), ("-1", 404, "TASK_404_NOT_FOUND"),
    (str(2**53), 404, "TASK_404_NOT_FOUND"), (str(2**63), 404, "TASK_404_NOT_FOUND"),
    ("1.5", 422, "VALID_422_REQUEST"), ("not-a-number", 422, "VALID_422_REQUEST"),
])
def testInvalidDataNoNeverReachesPersistence(client, store, invalid, status, code):
    path = f"{BASE}/{invalid}"
    assertEnvelope(client.get(path), status, code)
    assertEnvelope(client.post(path + "/update", json={"taskAmt": "0"}), status, code)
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


def testTaskDeleteRequiresEmptyRequestAfterAuth(client, store):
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
        assert assertEnvelope(client.send(request), 200) == {"taskId": 1}
        assert not store.rows


def testTaskDefaultsAndPartialUpdateBinds(client, store):
    for options in ({}, {"taskDesc": None, "taskAmt": None, "tagJson": None}):
        created = assertEnvelope(client.post(BASE, json={**CREATE, **options}), 201)
        assert created == {**ITEM, "taskId": store.inserts, "taskDesc": "", "taskAmt": "0", "tagJson": []}
    item = {"taskNm": "가" * 200, "taskDesc": "원문", "taskSt": "running", "taskAmt": "2.5", "tagJson": [" 보존 ", " "]}
    created = assertEnvelope(client.post(BASE, json={**item, "taskNm": f' {item["taskNm"]} '}), 201)
    assert created == {**ITEM, **item, "taskId": 3, "tagJson": ["보존"]}
    path = BASE + "/3/update"
    updated = assertEnvelope(client.post(path, json={"taskAmt": "0"}), 200)
    assert updated == {**created, "taskAmt": "0", "updateDt": "2026-01-02T03:04:06.000+00:00"}
    assert store.binds["task.update"] == {
        "taskId": 3, "userId": "A", "setTaskNm": False, "taskNm": None, "setTaskDesc": False, "taskDesc": None,
        "setTaskSt": False, "taskSt": None, "setTaskAmt": True, "taskAmt": 0, "setTagJson": False, "tagJson": None,
    }
    cleared = assertEnvelope(client.post(path, json={"taskDesc": "", "taskAmt": None, "tagJson": None}), 200)
    assert cleared == {**updated, "taskDesc": ""}
    tagged = assertEnvelope(client.post(path, json={"tagJson": [" A, B ", "", "C"]}), 200)
    assert tagged == {**cleared, "tagJson": ["A, B", "C"]}
    assert store.binds["task.update"]["tagJson"] == '["A, B", "C"]'
    assert assertEnvelope(client.post(path, json={"tagJson": []}), 200) == cleared | {"tagJson": []}


def testLongStoredAmountStaysReadableAndUntouchedByOtherEdits(client, store):
    store.rows[1] = "A", {**ROW, "taskAmt": Decimal(LEGACY_AMOUNT)}
    detail = assertEnvelope(client.get(BASE + "/1"), 200)
    assert detail == {**ITEM, "taskAmt": LEGACY_AMOUNT}
    assert assertEnvelope(client.get(BASE), 200)["taskList"] == [detail]
    path = BASE + "/1/update"
    renamed = assertEnvelope(client.post(path, json={"taskNm": "새 제목"}), 200)
    assert renamed == {**detail, "taskNm": "새 제목", "updateDt": "2026-01-02T03:04:06.000+00:00"}
    assert store.binds["task.update"]["setTaskAmt"] is False
    # Sending the stored amount back is still an input over the 30-digit limit.
    assertEnvelope(client.post(path, json={"taskAmt": LEGACY_AMOUNT}), 422, "TASK_422_INVALID_INPUT")
    assert store.rows[1][1]["taskAmt"] == Decimal(LEGACY_AMOUNT)


def writeRequest(client, operation):
    if operation == "update":
        return client.post(BASE + "/1/update", json={"taskAmt": "0"})
    if operation == "delete":
        return client.post(BASE + "/1/delete")
    return client.post(BASE, json=CREATE, headers={} if operation == "plain" else HEADERS)


ROW_FAULTS = {"missing": None, "extra": "private-value", "wrong-target": 2, "unsafe": 2**53, "boolean": True, "string": "1",
              "amount": "private-value", "status": "private-value", "tags": "private-value"}


@pytest.mark.parametrize(("operation", "fault"), [
    (operation, fault) for operation in ("plain", "keyed", "update", "delete", "replay") for fault in ROW_FAULTS
    if not (operation == "delete" and fault in ("amount", "status", "tags"))
    # A new row has no requested number to compare with.
    and not (operation in ("plain", "keyed") and fault == "wrong-target")
])
def testInvalidRowsRollBackBeforeAnyResponseAndAllowRetry(client, store, monkeypatch, operation, fault):
    if operation in ("update", "delete"):
        store.rows[1] = "A", ROW.copy()
    elif operation == "replay":
        assertEnvelope(writeRequest(client, operation), 201)
    before = deepcopy((store.rows, store.entries))
    begin = ["begin"]
    if operation in ("keyed", "replay"):
        # Housekeeping commits separately; a later rollback must not resurrect unrelated expired entries.
        store.entries["other", "expired"] = {"expireDt": store.nowDt}
        begin = ["cleanup", "begin"]
    fetch = store.fetchOneQuery

    async def invalid(query, binds):
        row = await fetch(query, binds)
        if query not in ("task.createReturning", "task.update", "task.deleteReturning", "idempotency.getEntry"):
            return row
        result = json.loads(row["responseJson"]) if operation == "replay" else row.copy()
        if fault == "missing":
            result.pop("taskId" if operation == "delete" else "taskDesc")
        else:
            key = {"extra": "userId", "amount": "taskAmt", "status": "taskSt", "tags": "tagJson"}.get(fault, "taskId")
            result[key] = 0 if (operation, fault) == ("replay", "wrong-target") else ROW_FAULTS[fault]
        return {**row, "responseJson": json.dumps(result)} if operation == "replay" else result

    store.events.clear()
    with monkeypatch.context() as patch:
        patch.setattr(store, "fetchOneQuery", invalid)
        failed = writeRequest(client, operation)
    assertEnvelope(failed, 500)
    assert "private-value" not in failed.text
    assert (store.rows, store.entries) == before
    assert store.events == [*begin, "rollback", 500]
    store.events.clear()
    expected = 200 if operation in ("delete", "update") else 201
    assert assertEnvelope(writeRequest(client, operation), expected)["taskId"] == 1
    assert store.events == [*begin, "commit", "bytes", expected]
    if operation == "replay":
        assert store.inserts == 1


@pytest.mark.parametrize("operation", ["plain", "keyed"])
def testCreateWithoutReturnedRowRollsBack(client, store, monkeypatch, operation):
    fetch = store.fetchOneQuery

    async def loseRow(query, binds):
        row = await fetch(query, binds)
        return None if query == "task.createReturning" else row

    with monkeypatch.context() as patch:
        patch.setattr(store, "fetchOneQuery", loseRow)
        assertEnvelope(writeRequest(client, operation), 500, "HTTP_500_INTERNAL")
    assert store.inserts == 1 and not store.rows and not store.entries
    assert store.events[-2:] == ["rollback", 500]
    assert assertEnvelope(writeRequest(client, operation), 201)["taskId"] == 1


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
        "rollback" if outcome == "aborted" else "unknown", 500,
    ]
    if outcome == "aborted" or operation == "replay":
        assert (store.rows, store.entries) == before
    elif operation == "delete":
        assert not store.rows
    elif operation == "update":
        assert store.rows[1][1]["taskAmt"] == 0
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
def testFreshAndReplayedResultsAreAcceptedBeforeCommit(store, sensitive):
    async def write():
        store.events.append("write")
        return {"saved": True}

    def accept(result):
        assert result == {"saved": True}
        store.events.append("accept")

    def reject(result):
        accept(result)
        raise ValueError("Invalid result")

    def submit(key, check):
        store.events.clear()
        return asyncio.run(Idempotency.runIdempotentWrite("other", key, {"value": 1}, write, accept=check, sensitive=sensitive))

    for key, cleanup, entries in ((None, [], 0), ("other-retry", ["cleanup"], 1)):
        with pytest.raises(ValueError, match="Invalid result"):
            submit(key, reject)
        assert store.events == [*cleanup, "begin", "write", "accept", "rollback"] and not store.entries
        assert submit(key, accept) == {"saved": True}
        assert store.events == [*cleanup, "begin", "write", "accept", "commit"] and len(store.entries) == entries
    with pytest.raises(ValueError, match="Invalid result"):
        submit("other-retry", reject)
    assert store.events == ["cleanup", "begin", "accept", "rollback"]
    assert submit("other-retry", accept) == {"saved": True}
    assert store.events == ["cleanup", "begin", "accept", "commit"] and len(store.entries) == 1


def testOwnerScopedReplayAfterLostResponseAndConflict(client, store):
    # Ignore the first response body to model a lost acknowledgement.
    assert client.post(BASE, json={**CREATE, "taskAmt": None}, headers=HEADERS).status_code == 201
    replay = assertEnvelope(client.post(BASE, json={"taskNm": " 한글 & ? ", "taskSt": " READY ", "taskAmt": "-0.00"}, headers=HEADERS), 201)
    assert replay == {**ITEM, "taskDesc": "", "taskAmt": "0", "tagJson": []}
    assertEnvelope(client.post(BASE, json={**CREATE, "taskAmt": "1"}, headers=HEADERS), 409, "IDEMPOTENCY_409_PAYLOAD_MISMATCH")
    assert store.inserts == len(store.entries) == 1
    store.owner.username = "B"
    second = assertEnvelope(writeRequest(client, "keyed"), 201)
    assert second["taskId"] == 2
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
    now = store.nowDt
    first = assertEnvelope(writeRequest(client, "keyed"), 201)
    entry = next(iter(store.entries.values()))
    assert entry["expireDt"] == now + timedelta(hours=24)
    entry["requestSt"] = "pending"
    assertEnvelope(writeRequest(client, "keyed"), 409, "IDEMPOTENCY_409_IN_PROGRESS")
    assert store.inserts == 1
    next(iter(store.entries.values()))["requestSt"] = "done"
    store.nowDt = entry["expireDt"] + timedelta(milliseconds=delta)
    result = assertEnvelope(writeRequest(client, "keyed"), 201)
    if delta < 0:
        assert result == first and store.inserts == 1
    else:
        assert result["taskId"] != first["taskId"] and store.inserts == 2
    assert len(store.entries) == 1
