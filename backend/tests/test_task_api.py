import os
import sys
from fastapi.testclient import TestClient

from conftest import pgTestSettings
from db_support import ensureSignup, executePg, loginAs, loginAsDemo


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)



def seedTasks():
    executePg(
        pgTestSettings,
        """
        INSERT INTO T_TASK (USER_ID, TASK_NM, TASK_DESC, TASK_ST, TASK_AMT, TAG_JSON)
        VALUES ($1, $2, $3, $4, $5, $6)
        """,
        "demo@demo.demo",
        "테스트 업무",
        "REST 경로 검증",
        "ready",
        1000,
        '["qa"]',
    )
    executePg(
        pgTestSettings,
        """
        INSERT INTO T_TASK (USER_ID, TASK_NM, TASK_DESC, TASK_ST, TASK_AMT, TAG_JSON)
        VALUES ($1, $2, $3, $4, $5, $6)
        """,
        "demo@demo.demo",
        "운영 점검",
        "필터용 샘플",
        "pending",
        2000,
        '["ops","night"]',
    )
    executePg(
        pgTestSettings,
        """
        INSERT INTO T_TASK (USER_ID, TASK_NM, TASK_DESC, TASK_ST, TASK_AMT, TAG_JSON)
        VALUES ($1, $2, $3, $4, $5, $6)
        """,
        "viewer@demo.demo",
        "다른 사용자 업무",
        "소유권 검증 샘플",
        "ready",
        500,
        '["other"]',
    )


def testTaskListRestPath():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        response = client.get(
            "/api/v1/task?page=1&size=10&q=테스트&taskSt=ready",
            headers=headers,
        )
        assert response.status_code == 200
        body = response.json()
        assert body["status"] is True
        result = body["result"]["taskList"]
        assert isinstance(result, list)
        assert "count" not in body
        assert body["result"]["listMetaObj"]["totalCount"] == 1
        assert result[0]["taskNm"] == "테스트 업무"
        assert result[0]["taskAmt"] == "1000"

        statsResponse = client.get("/api/v1/task/stats", headers=headers)
        assert statsResponse.status_code == 200
        taskStSummaryList = statsResponse.json()["result"]["taskStSummaryList"]
        assert taskStSummaryList
        assert set(taskStSummaryList[0]) == {"taskSt", "taskCnt", "taskAmtSum"}
        assert sorted(row["taskAmtSum"] for row in taskStSummaryList) == ["1000", "2000"]


def testTaskNameSortBreaksTiesByDescendingTaskId():
    from server import app

    with TestClient(app) as client:
        headers = loginAsDemo(client)
        numbers = []
        for name in ("A", "B", "A"):
            response = client.post("/api/v1/task", json={"taskNm": name, "taskSt": "ready"}, headers=headers)
            assert response.status_code == 201
            numbers.append(response.json()["result"]["taskId"])
        first, second, third = numbers
        for sort, expected in (("task_nm_asc", [third, first, second]), ("task_nm_desc", [second, third, first])):
            response = client.get("/api/v1/task", params={"sort": sort}, headers=headers)
            assert response.status_code == 200
            result = response.json()["result"]
            assert result["listMetaObj"]["sort"] == sort
            assert [row["taskId"] for row in result["taskList"]] == expected


def testTaskCrudFlow():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        createResponse = client.post(
            "/api/v1/task",
            json={
                "taskNm": "신규 업무",
                "taskDesc": "CRUD 생성 테스트",
                "taskSt": "running",
                "taskAmt": "32100",
                "tagJson": ["web", "portfolio"],
            },
            headers=headers,
        )
        assert createResponse.status_code == 201
        createBody = createResponse.json()
        assert createBody["status"] is True
        assert createBody["result"]["taskNm"] == "신규 업무"

        listResponse = client.get("/api/v1/task?q=신규 업무&size=10&page=1", headers=headers)
        assert listResponse.status_code == 200
        listItems = listResponse.json()["result"]["taskList"]
        assert len(listItems) >= 1
        taskId = int(listItems[0]["taskId"])

        executePg(pgTestSettings, "UPDATE T_TASK SET UPDATE_DT = UPDATE_DT - INTERVAL '1 second' WHERE TASK_ID = $1", taskId)
        updateResponse = client.post(
            f"/api/v1/task/{taskId}/update",
            json={"taskSt": "done", "taskAmt": "55500", "tagJson": ["release", "done"]},
            headers=headers,
        )
        assert updateResponse.status_code == 200
        updateResult = updateResponse.json()["result"]
        assert updateResult["taskSt"] == "done"
        assert updateResult["taskAmt"] == "55500"
        assert updateResult["tagJson"] == ["release", "done"]
        created = createBody["result"]
        assert updateResult["insertDt"] == created["insertDt"] == created["updateDt"] <= updateResult["updateDt"]

        detailResponse = client.get(f"/api/v1/task/{taskId}", headers=headers)
        assert detailResponse.status_code == 200
        detailResult = detailResponse.json()["result"]
        assert detailResult == updateResult

        deleteResponse = client.post(f"/api/v1/task/{taskId}/delete", headers=headers)
        assert deleteResponse.status_code == 200
        assert deleteResponse.json()["status"] is True
        assert deleteResponse.json()["result"] == {"taskId": taskId}

        missingResponse = client.get(f"/api/v1/task/{taskId}", headers=headers)
        assert missingResponse.status_code == 404
        missingBody = missingResponse.json()
        assert missingBody["status"] is False
        assert missingBody["code"] == "TASK_404_NOT_FOUND"


def testTaskAmountAndTagsRoundTripExactly():
    from server import app

    tags = ["[" * 100_000, "쉼표, 포함", '따옴표 "']
    with TestClient(app) as client:
        headers = loginAsDemo(client)
        for amount in ("0.1", "0.2"):
            response = client.post(
                "/api/v1/task",
                json={"taskNm": "정확한 금액", "taskSt": "ready", "taskAmt": amount, "tagJson": tags},
                headers=headers,
            )
            assert response.status_code == 201
            assert response.json()["result"]["taskAmt"] == amount
            assert response.json()["result"]["tagJson"] == tags
        stats = client.get("/api/v1/task/stats", headers=headers).json()["result"]
    assert stats == {
        "totalCount": 2, "totalTaskAmt": "0.3", "taskStSummaryList": [{"taskSt": "ready", "taskCnt": 2, "taskAmtSum": "0.3"}],
    }


def testLongStoredAmountStaysReadableAndUntouchedByOtherEdits():
    from server import app

    # The former numeric API could store int(1e40), which is longer than the 30 digits an input may have now.
    legacy = "10000000000000000303786028427003666890752"
    insert = "INSERT INTO T_TASK (USER_ID, TASK_NM, TASK_ST, TASK_AMT) VALUES ($1, $2, $3, CAST($4::text AS NUMERIC))"
    executePg(pgTestSettings, insert, "demo@demo.demo", "긴 금액", "ready", legacy)
    executePg(pgTestSettings, insert, "demo@demo.demo", "소수 금액", "done", "0.10")
    with TestClient(app) as client:
        headers = loginAsDemo(client)
        listed = client.get("/api/v1/task", headers=headers).json()["result"]["taskList"]
        assert {row["taskNm"]: row["taskAmt"] for row in listed} == {"긴 금액": legacy, "소수 금액": "0.1"}
        assert client.get("/api/v1/task/stats", headers=headers).json()["result"]["totalTaskAmt"] == legacy + ".1"
        [long] = [row for row in listed if row["taskAmt"] == legacy]
        path = f"/api/v1/task/{long['taskId']}"
        assert client.get(path, headers=headers).json()["result"] == long
        renamed = client.post(path + "/update", json={"taskNm": "새 제목"}, headers=headers)
        assert renamed.status_code == 200
        assert renamed.json()["result"] == {**long, "taskNm": "새 제목", "updateDt": renamed.json()["result"]["updateDt"]}
        for target in ("/api/v1/task", path + "/update"):
            rejected = client.post(target, json={"taskNm": "긴 입력", "taskSt": "ready", "taskAmt": "1" * 50}, headers=headers)
            assert rejected.status_code == 422 and rejected.json()["code"] == "TASK_422_INVALID_INPUT"
        assert client.get(path, headers=headers).json()["result"]["taskNm"] == "새 제목"


def testTaskCreateReplaysSameIdempotencyKey():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        authHeaders = loginAsDemo(client)
        headers = {
            **authHeaders,
            "Idempotency-Key": "task-create:stable-001",
        }
        payload = {
            "taskNm": "멱등 생성 업무",
            "taskDesc": "같은 키 재시도",
            "taskSt": "ready",
            "taskAmt": "700",
            "tagJson": ["idempotency"],
        }

        firstResponse = client.post("/api/v1/task", json=payload, headers=headers)
        replayResponse = client.post("/api/v1/task", json=payload, headers=headers)

        assert firstResponse.status_code == 201
        assert replayResponse.status_code == 201
        assert replayResponse.json()["result"]["taskId"] == firstResponse.json()["result"]["taskId"]

        listResponse = client.get("/api/v1/task?q=멱등 생성 업무", headers=authHeaders)
        assert listResponse.status_code == 200
        assert len(listResponse.json()["result"]["taskList"]) == 1


def testTaskOmittedFieldsUseDatabaseDefaults():
    from server import app

    executePg(
        pgTestSettings, "INSERT INTO T_TASK (USER_ID, TASK_NM, TASK_ST) VALUES ($1, $2, $3)",
        "demo@demo.demo", "기본값 업무", "ready",
    )
    with TestClient(app) as client:
        response = client.get("/api/v1/task", headers=loginAsDemo(client))
    assert response.status_code == 200
    [item] = response.json()["result"]["taskList"]
    assert (item["taskDesc"], item["taskAmt"], item["tagJson"]) == ("", "0", [])
    assert item["insertDt"] == item["updateDt"]


def testTaskRejectsNonFiniteAmount():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        headers = loginAsDemo(client)
        response = client.post(
            "/api/v1/task",
            content='{"taskNm":"비유한 금액","taskSt":"ready","taskAmt":1e309}',
            headers={
                **headers,
                "Content-Type": "application/json",
            },
        )

    assert response.status_code == 422
    assert response.json()["code"] == "TASK_422_INVALID_INPUT"


def testTaskInvalidPayloadReturns422():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        response = client.post(
            "/api/v1/task",
            json={"taskNm": "", "taskSt": "unknown"},
            headers=headers,
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "TASK_422_INVALID_INPUT"


def testTaskRejectsUnknownWriteFields():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        createResponse = client.post(
            "/api/v1/task",
            json={"taskNm": "신규 업무", "taskSt": "ready", "unknownField": True},
            headers=headers,
        )
        assert createResponse.status_code == 422
        createBody = createResponse.json()
        assert createBody["status"] is False
        assert createBody["code"] == "TASK_422_INVALID_INPUT"

        listResponse = client.get("/api/v1/task?q=테스트 업무&size=10&page=1", headers=headers)
        assert listResponse.status_code == 200
        taskId = int(listResponse.json()["result"]["taskList"][0]["taskId"])

        updateResponse = client.post(
            f"/api/v1/task/{taskId}/update",
            json={"taskSt": "done", "unknownField": True},
            headers=headers,
        )
        assert updateResponse.status_code == 422
        updateBody = updateResponse.json()
        assert updateBody["status"] is False
        assert updateBody["code"] == "TASK_422_INVALID_INPUT"


def testTaskRequiresAuth():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        response = client.get("/api/v1/task")
        assert response.status_code == 401
        assert response.headers.get("WWW-Authenticate") == "Bearer"


def testTaskRejectsCrossUserDetailAccess():
    from server import app

    seedTasks()
    with TestClient(app) as client:
        ownerHeaders = loginAsDemo(client)
        ownerList = client.get("/api/v1/task?q=테스트 업무&size=10&page=1", headers=ownerHeaders)
        assert ownerList.status_code == 200
        ownerItems = ownerList.json()["result"]["taskList"]
        assert len(ownerItems) == 1
        ownerTaskId = int(ownerItems[0]["taskId"])

    with TestClient(app) as client:
        ensureSignup(client, name="Viewer", email="viewer@demo.demo", password="password123")
        viewerHeaders = loginAs(client, "viewer@demo.demo", "password123")
        detailResponse = client.get(f"/api/v1/task/{ownerTaskId}", headers=viewerHeaders)
        assert detailResponse.status_code == 404
        body = detailResponse.json()
        assert body["status"] is False
        assert body["code"] == "TASK_404_NOT_FOUND"

        listResponse = client.get("/api/v1/task?q=테스트 업무", headers=viewerHeaders)
        assert listResponse.status_code == 200
        assert listResponse.json()["result"]["taskList"] == []

        updateResponse = client.post(
            f"/api/v1/task/{ownerTaskId}/update",
            json={"taskSt": "done"},
            headers=viewerHeaders,
        )
        assert updateResponse.status_code == 404
        assert updateResponse.json()["code"] == "TASK_404_NOT_FOUND"

        deleteResponse = client.post(
            f"/api/v1/task/{ownerTaskId}/delete", headers=viewerHeaders,
        )
        assert deleteResponse.status_code == 404
        assert deleteResponse.json()["code"] == "TASK_404_NOT_FOUND"

        ownerReadback = client.get(f"/api/v1/task/{ownerTaskId}", headers=ownerHeaders)
        assert ownerReadback.status_code == 200
        assert ownerReadback.json()["result"]["taskSt"] == "ready"

        ownerDelete = client.post(f"/api/v1/task/{ownerTaskId}/delete", headers=ownerHeaders)
        assert ownerDelete.status_code == 200
        assert ownerDelete.json()["status"] is True
