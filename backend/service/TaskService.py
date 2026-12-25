"""
파일명: backend/service/TaskService.py
작성자: LSH
갱신일: 2026-12-25
설명: 업무(T_TASK) 목록/상세/CRUD/집계 서비스 로직
"""

import json
import math
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, Optional

from lib import Database as DB
from lib.Config import effectiveListSize, getConfig
from lib.Idempotency import runIdempotentWrite
from lib.ServiceError import ServiceError
from lib.Transaction import transaction

ALLOWED_STATUS = frozenset(("ready", "pending", "running", "done", "failed"))
MAX_TASK_ID = 2**53 - 1
ALLOWED_SORT = frozenset((
    "insert_dt_desc",
    "insert_dt_asc",
    "task_amt_desc",
    "task_amt_asc",
    "task_nm_desc",
    "task_nm_asc",
))


def clampValue(rawValue: Optional[int], defaultValue: int, minValue: int, maxValue: int) -> int:
    """설명: 생략은 defaultValue, 나머지는 minValue–maxValue 범위로 보정. 갱신일: 2026-12-25"""
    return max(minValue, min(defaultValue if rawValue is None else rawValue, maxValue))


def normalizeSort(sortValue: Optional[str]) -> str:
    """
    설명: 정렬 문자열을 허용 목록(ALLOWED_SORT) 기준으로 정규화
    반환값: 허용된 정렬키. 생략과 빈 문자열은 insert_dt_desc
    실패 동작: 목록에 없는 값은 TASK_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    candidate = str(sortValue or "").strip().lower()
    if not candidate:
        return "insert_dt_desc"
    if candidate not in ALLOWED_SORT:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return candidate


def normalizeStatus(statusValue: Optional[str]) -> str:
    """
    설명: 상태 필터 문자열을 허용 상태 집합(ALLOWED_STATUS) 기준으로 정규화하 유틸
    반환값: 빈 문자열 또는 허용 상태값, 허용 외 입력은 ServiceError를 발생시킨
    갱신일: 2026-02-22
    """
    candidate = str(statusValue or "").strip().lower()
    if not candidate:
        return ""
    if candidate not in ALLOWED_STATUS:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return candidate


def normalizeKeyword(keyword: Optional[str]) -> str:
    """
    설명: 검색어의 좌우 공백을 제거. PostgreSQL이 비교할 수 없는 NUL은 조회 전에 거절
    실패 동작: NUL이 있으면 TASK_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    candidate = str(keyword or "").strip()
    if "\x00" in candidate:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return candidate


def normalizeTags(rawTags: list[str] | None) -> list[str]:
    """설명: 태그의 앞뒤 공백과 빈 태그를 제거. 생략은 빈 목록. 갱신일: 2026-12-25"""
    return [tag.strip() for tag in rawTags or [] if tag.strip()]


def convertAmount(value: Decimal) -> int | float:
    """설명: PostgreSQL NUMERIC을 JSON 숫자로 변환. 정수 금액은 자릿수를 잃지 않는다. 갱신일: 2026-12-25"""
    return int(value) if value == value.to_integral_value() else float(value)


def convertDt(value: datetime) -> str:
    """설명: 시각을 시간대가 있는 밀리초 ISO 문자열로 변환. 모든 JavaScript 엔진이 읽는 형식이다. 갱신일: 2026-12-25"""
    return value.isoformat(timespec="milliseconds")


def checkTaskItem(item: Dict[str, Any]) -> None:
    """
    설명: 공개할 업무 한 건의 정확한 키·타입·상태값·유한 금액을 검사
    처리 규칙: 쓰기와 멱등 재생은 커밋 전에 호출한다. 통과한 값은 JSON 원시값뿐이라 커밋 뒤 직렬화가 실패하지 않는다
    실패 동작: 값을 담지 않은 ValueError
    갱신일: 2026-12-25
    """
    if item.keys() != {"taskId", "taskNm", "taskDesc", "taskSt", "taskAmt", "tagJson", "insertDt", "updateDt"}:
        raise ValueError("Invalid task item keys")
    if (
        parseTaskId(item["taskId"]) is None
        or not all(isinstance(item[key], str) for key in ("taskNm", "taskDesc", "taskSt", "insertDt", "updateDt"))
        or item["taskSt"] not in ALLOWED_STATUS
        or type(item["taskAmt"]) not in (int, float)
        or not math.isfinite(item["taskAmt"])
        or not isinstance(item["tagJson"], list)
        or not all(isinstance(tag, str) for tag in item["tagJson"])
    ):
        raise ValueError("Invalid task item")


def convertTaskRow(row: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 조회한 업무의 금액·태그·시각을 JSON 표현으로 변환
    반환값: 공개 열만 포함한 dict. 필수 열 누락·추가와 잘못된 값은 출력 오류
    갱신일: 2026-12-25
    """
    result = {
        "taskId": row["taskId"],
        "taskNm": row["taskNm"],
        "taskDesc": row["taskDesc"],
        "taskSt": row["taskSt"],
        "taskAmt": convertAmount(row["taskAmt"]),
        "tagJson": json.loads(row["tagJson"]),
        "insertDt": convertDt(row["insertDt"]),
        "updateDt": convertDt(row["updateDt"]),
    }
    if len(row) != len(result):
        raise ValueError("Invalid task row")
    checkTaskItem(result)
    return result


def normalizeTitle(rawTitle: Any) -> str:
    """
    설명: 제목 필드 길이/타입 제약을 검증하는 정규화 단계
    반환값: 공백 제거된 제목 문자열, 형식 위반 시 ServiceError를 발생시킨
    갱신일: 2026-02-22
    """
    if not isinstance(rawTitle, str):
        raise ServiceError("TASK_422_INVALID_INPUT")
    title = rawTitle.strip()
    if not title or len(title) > 200:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return title


def normalizeDescription(rawDescription: Any) -> str:
    """
    설명: 설명 필드의 타입/널 입력을 처리하는 정규화 단계
    반환값: 공백 제거된 설명 문자열(null 입력 시 빈 문자열)
    갱신일: 2026-02-22
    """
    if rawDescription is None:
        return ""
    if not isinstance(rawDescription, str):
        raise ServiceError("TASK_422_INVALID_INPUT")
    return rawDescription.strip()


def normalizeAmount(rawAmount: Any) -> Decimal:
    """
    설명: 금액을 NUMERIC에 그대로 저장할 Decimal로 변환
    처리 규칙: 0.1은 0.1로 저장하고, 1과 1.0은 같은 값으로 만들어 멱등 비교가 달라지지 않는다
    반환값: Decimal 금액. 생략은 0
    실패 동작: 숫자가 아니거나 유한하지 않으면 TASK_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    if rawAmount is None:
        return Decimal(0)
    if isinstance(rawAmount, bool) or not isinstance(rawAmount, (int, float)):
        raise ServiceError("TASK_422_INVALID_INPUT")
    try:
        finite = math.isfinite(rawAmount)
    except OverflowError:
        finite = False
    if not finite:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return Decimal(int(rawAmount)) if rawAmount == int(rawAmount) else Decimal(str(rawAmount))


def parseTaskId(rawResult: Any) -> Optional[int]:
    """
    설명: DB에서 받은 업무 번호의 정수 타입과 소비자 표현 범위 검사
    반환값: 양의 안전 정수 또는 None
    갱신일: 2026-12-16
    """
    if type(rawResult) is int and 1 <= rawResult <= MAX_TASK_ID:
        return rawResult
    return None


def buildCreatePayload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 신규 등록 payload를 DB insert 바인딩 형태로 구성하 매퍼
    반환값: DB insert 바인딩에 바로 사용할 정규화 payload dict
    갱신일: 2026-02-22
    """
    taskNm = normalizeTitle(payload["taskNm"])
    taskSt = normalizeStatus(payload["taskSt"])
    if not taskSt:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return {
        "taskNm": taskNm,
        "taskDesc": normalizeDescription(payload.get("taskDesc")),
        "taskSt": taskSt,
        "taskAmt": normalizeAmount(payload.get("taskAmt")),
        "tagJson": json.dumps(normalizeTags(payload.get("tagJson")), ensure_ascii=False),
    }


def buildUpdatePayload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 부분 수정 payload를 필드별 존재 플래그와 DB 입력값으로 정규화
    반환값: 기존 행 스냅샷을 병합하지 않는 원자적 update 바인딩 dict
    갱신일: 2026-07-11
    """
    setTaskNm = "taskNm" in payload
    setTaskDesc = "taskDesc" in payload
    setTaskSt = "taskSt" in payload
    setTaskAmt = "taskAmt" in payload
    setTagJson = "tagJson" in payload

    if not (setTaskNm or setTaskDesc or setTaskSt or setTaskAmt or setTagJson):
        raise ServiceError("TASK_422_INVALID_INPUT")
    taskSt = normalizeStatus(payload["taskSt"]) if setTaskSt else None
    if setTaskSt and not taskSt:
        raise ServiceError("TASK_422_INVALID_INPUT")

    return {
        "setTaskNm": setTaskNm,
        "taskNm": normalizeTitle(payload["taskNm"]) if setTaskNm else None,
        "setTaskDesc": setTaskDesc,
        "taskDesc": normalizeDescription(payload["taskDesc"]) if setTaskDesc else None,
        "setTaskSt": setTaskSt,
        "taskSt": taskSt,
        "setTaskAmt": setTaskAmt,
        "taskAmt": normalizeAmount(payload["taskAmt"]) if setTaskAmt else None,
        "setTagJson": setTagJson,
        "tagJson": json.dumps(normalizeTags(payload["tagJson"]), ensure_ascii=False) if setTagJson else None,
    }


async def listTasks(
    userId: str,
    q: Optional[str] = None,
    taskSt: Optional[str] = None,
    page: Optional[int] = None,
    size: Optional[int] = None,
    sort: Optional[str] = None,
) -> Dict[str, Any]:
    """
    설명: 검색/필터/페이지네이션 파라미터를 안전값으로 보정해 업무 목록을 조회
    반환값: 이 쪽의 taskList와 적용한 조건·전체 건수를 담은 listMetaObj
    갱신일: 2026-12-25
    """
    sortValue = normalizeSort(sort)
    keywordValue = normalizeKeyword(q)
    taskSt = normalizeStatus(taskSt)
    db = DB.requireManager()
    pageValue = clampValue(page, 1, 1, 100000)
    sizeValue = effectiveListSize(
        getConfig(), clampValue(size, 20, 1, 500), section="API_POLICY.task.list", maximum=500,
    )
    countBinds = {
        "userId": userId,
        "q": keywordValue,
        "qLike": f"%{keywordValue}%" if keywordValue else "",
        "taskSt": taskSt,
    }
    rows = await db.fetchAllQuery("task.list", {
        **countBinds, "sort": sortValue, "limit": sizeValue, "offset": (pageValue - 1) * sizeValue,
    })
    countRow = await db.fetchOneQuery("task.listCount", countBinds)
    if countRow is None:
        raise ValueError("Missing task count")
    return {
        "taskList": [convertTaskRow(row) for row in rows],
        "listMetaObj": {
            "page": pageValue,
            "size": sizeValue,
            "sort": sortValue,
            "q": keywordValue,
            "taskSt": taskSt,
            "totalCount": countRow["totalCount"],
        },
    }


async def getTask(taskId: int, userId: str) -> Dict[str, Any]:
    """
    설명: 소유한 업무 한 건을 조회
    실패 동작: 없거나 다른 사용자의 업무면 TASK_404_NOT_FOUND
    갱신일: 2026-12-25
    """
    row = await DB.requireManager().fetchOneQuery("task.detail", {"taskId": taskId, "userId": userId})
    if row is None:
        raise ServiceError("TASK_404_NOT_FOUND")
    if row["taskId"] != taskId:
        raise ValueError("Wrong task detail")
    return convertTaskRow(row)


async def createTask(
    payload: Dict[str, Any], userId: str, idempotencyKey: str | None = None,
) -> Dict[str, Any]:
    """
    설명: 업무를 신규 등록하고, 같은 멱등성 키의 재시도에는 처음 결과를 반환
    반환값: 커밋된 업무 한 건
    갱신일: 2026-12-25
    """
    insertPayload = buildCreatePayload(payload)
    insertPayload["userId"] = userId
    return await runIdempotentWrite(
        f"task.create.{userId}", idempotencyKey, {**insertPayload, "taskAmt": str(insertPayload["taskAmt"])},
        lambda: insertTask(insertPayload), accept=checkTaskItem,
    )


async def insertTask(insertPayload: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 신규 업무 한 행을 저장. 호출자가 연 트랜잭션 안에서만 사용
    반환값: DB가 저장한 행의 공개 표현
    실패 동작: 저장된 행이 없거나 계약과 다르면 ValueError로 업무와 멱등 원장을 함께 롤백
    갱신일: 2026-12-25
    """
    row = await DB.requireManager().fetchOneQuery("task.createReturning", insertPayload)
    if row is None:
        raise ValueError("Missing created task")
    return convertTaskRow(row)


async def updateTask(taskId: int, payload: Dict[str, Any], userId: str) -> Dict[str, Any]:
    """
    설명: 전달한 항목만 수정. 입력 검사는 트랜잭션을 열기 전에 끝낸다
    반환값: 커밋된 업무 한 건
    갱신일: 2026-12-25
    """
    nextPayload = buildUpdatePayload(payload)
    nextPayload["taskId"] = taskId
    nextPayload["userId"] = userId
    return await saveTask(nextPayload)


@transaction()
async def saveTask(nextPayload: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 소유한 업무 한 행을 수정하고 저장된 행을 커밋 전에 검사. 수정 시각은 DB가 기록한다
    실패 동작: 대상이 없으면 TASK_404_NOT_FOUND, 저장된 행이 계약과 다르면 롤백 후 ValueError
    갱신일: 2026-12-25
    """
    row = await DB.requireManager().fetchOneQuery("task.update", nextPayload)
    if row is None:
        raise ServiceError("TASK_404_NOT_FOUND")
    if row["taskId"] != nextPayload["taskId"]:
        raise ValueError("Wrong task update target")
    return convertTaskRow(row)


@transaction()
async def deleteTask(taskId: int, userId: str) -> Dict[str, Any]:
    """
    설명: 소유한 업무 한 행을 삭제
    실패 동작: 대상이 없으면 TASK_404_NOT_FOUND, 삭제된 행이 요청과 다르면 롤백 후 ValueError
    반환값: 삭제한 업무 번호
    갱신일: 2026-12-25
    """
    row = await DB.requireManager().fetchOneQuery("task.deleteReturning", {"taskId": taskId, "userId": userId})
    if row is None:
        raise ServiceError("TASK_404_NOT_FOUND")
    if row.keys() != {"taskId"} or parseTaskId(row["taskId"]) != taskId:
        raise ValueError("Wrong task delete target")
    return {"taskId": taskId}


async def getTaskStats(userId: str) -> Dict[str, Any]:
    """
    설명: 상태별 건수와 금액 합계를 집계
    반환값: 전체 건수·전체 금액과 업무가 있는 상태만 담은 taskStSummaryList
    갱신일: 2026-12-25
    """
    rows = await DB.requireManager().fetchAllQuery("task.statusSummary", {"userId": userId})
    if any(len(row) != 3 or row["taskSt"] not in ALLOWED_STATUS for row in rows):
        raise ValueError("Invalid task summary")
    return {
        "totalCount": sum(row["taskCnt"] for row in rows),
        "totalTaskAmt": convertAmount(sum((row["taskAmtSum"] for row in rows), Decimal(0))),
        "taskStSummaryList": [
            {"taskSt": row["taskSt"], "taskCnt": row["taskCnt"], "taskAmtSum": convertAmount(row["taskAmtSum"])}
            for row in rows
        ],
    }
