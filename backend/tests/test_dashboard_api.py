import json
import os
import sys
from fastapi.testclient import TestClient

from conftest import pgTestSettings
from db_support import ensureSignup, executePg, loginAs, loginAsDemo


baseDir = os.path.dirname(os.path.dirname(__file__))
if baseDir not in sys.path:
    sys.path.insert(0, baseDir)



def seedDashboardData():
    executePg(
        pgTestSettings,
        """
        INSERT INTO T_DATA (USER_ID, DATA_NM, DATA_DESC, STAT_CD, AMT, TAG_JSON)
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
        INSERT INTO T_DATA (USER_ID, DATA_NM, DATA_DESC, STAT_CD, AMT, TAG_JSON)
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
        INSERT INTO T_DATA (USER_ID, DATA_NM, DATA_DESC, STAT_CD, AMT, TAG_JSON)
        VALUES ($1, $2, $3, $4, $5, $6)
        """,
        "viewer@demo.demo",
        "다른 사용자 업무",
        "소유권 검증 샘플",
        "ready",
        500,
        '["other"]',
    )


def testDashboardListRestPath():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        response = client.get(
            "/api/v1/dashboard?page=1&size=10&q=테스트&statCd=ready",
            headers=headers,
        )
        assert response.status_code == 200
        body = response.json()
        assert body["status"] is True
        result = body["result"]["dataTemplateList"]
        assert isinstance(result, list)
        assert body["count"] >= 1
        assert result[0]["dataNm"] == "테스트 업무"
        assert isinstance(result[0]["amt"], (int, float))

        statsResponse = client.get("/api/v1/dashboard/stats", headers=headers)
        assert statsResponse.status_code == 200
        statusSummaryList = statsResponse.json()["result"]["statusSummaryList"]
        assert statusSummaryList
        assert set(statusSummaryList[0]) == {"statCd", "count", "amountSum"}
        assert isinstance(statusSummaryList[0]["amountSum"], (int, float))


def testDashboardNameSortBreaksTiesByDescendingDataNo():
    from server import app

    with TestClient(app) as client:
        headers = loginAsDemo(client)
        numbers = []
        for name in ("A", "B", "A"):
            response = client.post("/api/v1/dashboard", json={"dataNm": name, "statCd": "ready"}, headers=headers)
            assert response.status_code == 201
            numbers.append(response.json()["result"]["dataNo"])
        first, second, third = numbers
        for sort, expected in (("data_nm_asc", [third, first, second]), ("data_nm_desc", [second, third, first])):
            response = client.get("/api/v1/dashboard", params={"sort": sort}, headers=headers)
            assert response.status_code == 200
            result = response.json()["result"]
            assert result["listMetaObj"]["sort"] == sort
            assert [row["dataNo"] for row in result["dataTemplateList"]] == expected


def testDashboardCrudFlow():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        createResponse = client.post(
            "/api/v1/dashboard",
            json={
                "dataNm": "신규 업무",
                "dataDesc": "CRUD 생성 테스트",
                "statCd": "running",
                "amt": 32100,
                "tagJson": ["web", "portfolio"],
            },
            headers=headers,
        )
        assert createResponse.status_code == 201
        createBody = createResponse.json()
        assert createBody["status"] is True
        assert createBody["result"]["dataNm"] == "신규 업무"

        listResponse = client.get("/api/v1/dashboard?q=신규 업무&size=10&page=1", headers=headers)
        assert listResponse.status_code == 200
        listItems = listResponse.json()["result"]["dataTemplateList"]
        assert len(listItems) >= 1
        dataNo = int(listItems[0]["dataNo"])

        updateResponse = client.post(
            f"/api/v1/dashboard/{dataNo}/update",
            json={"statCd": "done", "amt": 55500, "tagJson": "release, done"},
            headers=headers,
        )
        assert updateResponse.status_code == 200
        updateResult = updateResponse.json()["result"]
        assert updateResult["statCd"] == "done"
        assert float(updateResult["amt"]) == 55500

        detailResponse = client.get(f"/api/v1/dashboard/{dataNo}", headers=headers)
        assert detailResponse.status_code == 200
        detailResult = detailResponse.json()["result"]
        assert detailResult["statCd"] == "done"

        deleteResponse = client.post(f"/api/v1/dashboard/{dataNo}/delete", headers=headers)
        assert deleteResponse.status_code == 200
        assert deleteResponse.json()["status"] is True
        assert deleteResponse.json()["result"] == {"dataNo": dataNo}

        missingResponse = client.get(f"/api/v1/dashboard/{dataNo}", headers=headers)
        assert missingResponse.status_code == 404
        missingBody = missingResponse.json()
        assert missingBody["status"] is False
        assert missingBody["code"] == "DASH_404_NOT_FOUND"


def testDashboardAcceptsDeeplyNestedTagText():
    from server import app

    tag = "[" * 100_000
    with TestClient(app) as client:
        headers = loginAsDemo(client)
        response = client.post(
            "/api/v1/dashboard",
            json={"dataNm": "Deep tags", "statCd": "ready", "tagJson": tag},
            headers=headers,
        )
        assert response.status_code == 201
        assert json.loads(response.json()["result"]["tagJson"]) == [tag]


def testDashboardCreateReplaysSameIdempotencyKey():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        authHeaders = loginAsDemo(client)
        headers = {
            **authHeaders,
            "Idempotency-Key": "dashboard-create:stable-001",
        }
        payload = {
            "dataNm": "멱등 생성 업무",
            "dataDesc": "같은 키 재시도",
            "statCd": "ready",
            "amt": 700,
            "tagJson": ["idempotency"],
        }

        firstResponse = client.post("/api/v1/dashboard", json=payload, headers=headers)
        replayResponse = client.post("/api/v1/dashboard", json=payload, headers=headers)

        assert firstResponse.status_code == 201
        assert replayResponse.status_code == 201
        assert replayResponse.json()["result"]["dataNo"] == firstResponse.json()["result"]["dataNo"]

        listResponse = client.get("/api/v1/dashboard?q=멱등 생성 업무", headers=authHeaders)
        assert listResponse.status_code == 200
        assert len(listResponse.json()["result"]["dataTemplateList"]) == 1


def testDashboardNormalizesNullableDatabaseFields():
    from server import app

    seedDashboardData()
    executePg(
        pgTestSettings,
        """
        INSERT INTO T_DATA (USER_ID, DATA_NM, DATA_DESC, STAT_CD, AMT, TAG_JSON)
        VALUES ($1, $2, NULL, $3, NULL, NULL)
        """,
        "demo@demo.demo",
        "NULL 응답 업무",
        "ready",
    )

    with TestClient(app) as client:
        headers = loginAsDemo(client)
        response = client.get("/api/v1/dashboard?q=NULL 응답 업무", headers=headers)

    assert response.status_code == 200
    item = response.json()["result"]["dataTemplateList"][0]
    assert item["dataDesc"] == ""
    assert item["amt"] == 0
    assert item["tagJson"] == "[]"


def testDashboardRejectsNonFiniteAmount():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        headers = loginAsDemo(client)
        response = client.post(
            "/api/v1/dashboard",
            content='{"dataNm":"비유한 금액","statCd":"ready","amt":1e309}',
            headers={
                **headers,
                "Content-Type": "application/json",
            },
        )

    assert response.status_code == 422
    assert response.json()["code"] == "DASH_422_INVALID_INPUT"


def testDashboardInvalidPayloadReturns422():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        response = client.post(
            "/api/v1/dashboard",
            json={"dataNm": "", "statCd": "unknown"},
            headers=headers,
        )
        assert response.status_code == 422
        body = response.json()
        assert body["status"] is False
        assert body["code"] == "DASH_422_INVALID_INPUT"


def testDashboardRejectsUnknownWriteFields():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        headers = loginAsDemo(client)

        createResponse = client.post(
            "/api/v1/dashboard",
            json={"dataNm": "신규 업무", "statCd": "ready", "unknownField": True},
            headers=headers,
        )
        assert createResponse.status_code == 422
        createBody = createResponse.json()
        assert createBody["status"] is False
        assert createBody["code"] == "DASH_422_INVALID_INPUT"

        listResponse = client.get("/api/v1/dashboard?q=테스트 업무&size=10&page=1", headers=headers)
        assert listResponse.status_code == 200
        dataNo = int(listResponse.json()["result"]["dataTemplateList"][0]["dataNo"])

        updateResponse = client.post(
            f"/api/v1/dashboard/{dataNo}/update",
            json={"statCd": "done", "unknownField": True},
            headers=headers,
        )
        assert updateResponse.status_code == 422
        updateBody = updateResponse.json()
        assert updateBody["status"] is False
        assert updateBody["code"] == "DASH_422_INVALID_INPUT"


def testDashboardRequiresAuth():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        response = client.get("/api/v1/dashboard")
        assert response.status_code == 401
        assert response.headers.get("WWW-Authenticate") == "Bearer"


def testDashboardRejectsCrossUserDetailAccess():
    from server import app

    seedDashboardData()
    with TestClient(app) as client:
        ownerHeaders = loginAsDemo(client)
        ownerList = client.get("/api/v1/dashboard?q=테스트 업무&size=10&page=1", headers=ownerHeaders)
        assert ownerList.status_code == 200
        ownerItems = ownerList.json()["result"]["dataTemplateList"]
        assert len(ownerItems) == 1
        ownerDataNo = int(ownerItems[0]["dataNo"])

    with TestClient(app) as client:
        ensureSignup(client, name="Viewer", email="viewer@demo.demo", password="password123")
        viewerHeaders = loginAs(client, "viewer@demo.demo", "password123")
        detailResponse = client.get(f"/api/v1/dashboard/{ownerDataNo}", headers=viewerHeaders)
        assert detailResponse.status_code == 404
        body = detailResponse.json()
        assert body["status"] is False
        assert body["code"] == "DASH_404_NOT_FOUND"

        listResponse = client.get("/api/v1/dashboard?q=테스트 업무", headers=viewerHeaders)
        assert listResponse.status_code == 200
        assert listResponse.json()["result"]["dataTemplateList"] == []

        updateResponse = client.post(
            f"/api/v1/dashboard/{ownerDataNo}/update",
            json={"statCd": "done"},
            headers=viewerHeaders,
        )
        assert updateResponse.status_code == 404
        assert updateResponse.json()["code"] == "DASH_404_NOT_FOUND"

        deleteResponse = client.post(
            f"/api/v1/dashboard/{ownerDataNo}/delete", headers=viewerHeaders,
        )
        assert deleteResponse.status_code == 404
        assert deleteResponse.json()["code"] == "DASH_404_NOT_FOUND"

        ownerReadback = client.get(f"/api/v1/dashboard/{ownerDataNo}", headers=ownerHeaders)
        assert ownerReadback.status_code == 200
        assert ownerReadback.json()["result"]["statCd"] == "ready"

        ownerDelete = client.post(f"/api/v1/dashboard/{ownerDataNo}/delete", headers=ownerHeaders)
        assert ownerDelete.status_code == 200
        assert ownerDelete.json()["status"] is True


