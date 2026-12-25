"""
파일명: backend/service/TaskService.py
작성자: LSH
갱신일: 2026-12-25
설명: 업무(T_TASK) 목록/상세/CRUD/집계 서비스 로직
"""

import json
import re
from datetime import datetime
from decimal import MAX_EMAX, MAX_PREC, MIN_EMIN, Decimal, localcontext
from typing import Any, Dict, Optional

from lib import Database as DB
from lib.Config import effectiveListSize, getConfig
from lib.Idempotency import runIdempotentWrite
from lib.ServiceError import ServiceError
from lib.Transaction import transaction

ALLOWED_STATUS = frozenset(("ready", "pending", "running", "done", "failed"))
MAX_TASK_ID = 2**53 - 1
# 요청 하나로 매우 긴 숫자를 저장하지 못하게 막는 입력 상한. 이미 저장된 금액의 자릿수는 제한하지 않는다.
AMOUNT_INPUT_PATTERN = re.compile(r"-?[0-9]{1,30}(?:\.[0-9]{1,20})?")
AMOUNT_OUTPUT_PATTERN = re.compile(r"(?!-0\Z)-?(?:0|[1-9][0-9]*)(?:\.[0-9]*[1-9])?")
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
    """설명: 상태의 공백과 대소문자를 정리. 생략은 빈 문자열, 모르는 상태는 TASK_422_INVALID_INPUT. 갱신일: 2026-12-25"""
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


def convertAmount(value: Decimal) -> str:
    """설명: 금액을 지수·끝자리 0·-0이 없는 10진수 문자열로 반올림 없이 변환. NaN·Infinity는 ValueError. 갱신일: 2026-12-25"""
    if not value.is_finite():
        raise ValueError("Invalid amount")
    amount = format(value, "f")
    if "." in amount:
        amount = amount.rstrip("0").rstrip(".")
    return "0" if amount == "-0" else amount


def convertDt(value: datetime) -> str:
    """설명: 시각을 시간대가 있는 밀리초 ISO 문자열로 변환. 모든 JavaScript 엔진이 읽는 형식이다. 갱신일: 2026-12-25"""
    return value.isoformat(timespec="milliseconds")


def checkTaskItem(item: Dict[str, Any]) -> None:
    """
    설명: 공개할 업무 한 건의 정확한 키·타입·상태값·금액 형식을 검사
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
        or not isinstance(item["taskAmt"], str)
        or AMOUNT_OUTPUT_PATTERN.fullmatch(item["taskAmt"]) is None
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
    """설명: 업무명의 앞뒤 공백을 제거하고 길이를 검사. 비었거나 200자를 넘으면 TASK_422_INVALID_INPUT. 갱신일: 2026-12-25"""
    if not isinstance(rawTitle, str):
        raise ServiceError("TASK_422_INVALID_INPUT")
    title = rawTitle.strip()
    if not title or len(title) > 200:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return title


def normalizeDescription(rawDescription: Any) -> str:
    """설명: 설명의 앞뒤 공백을 제거. null은 빈 문자열, 문자열이 아니면 TASK_422_INVALID_INPUT. 갱신일: 2026-12-25"""
    if rawDescription is None:
        return ""
    if not isinstance(rawDescription, str):
        raise ServiceError("TASK_422_INVALID_INPUT")
    return rawDescription.strip()


def normalizeAmount(rawAmount: str | None) -> Decimal:
    """
    설명: 10진수 문자열 금액을 NUMERIC에 그대로 저장할 Decimal로 변환
    처리 규칙: 공백을 다듬지 않는다. Decimal이 받아 주는 전각 숫자·밑줄·지수·NaN은 형식 검사에서 먼저 거절한다
    반환값: Decimal 금액. 생략은 0
    실패 동작: 정수부 30자리·소수부 20자리 형식이 아니면 TASK_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    if rawAmount is None:
        return Decimal(0)
    if AMOUNT_INPUT_PATTERN.fullmatch(rawAmount) is None:
        raise ServiceError("TASK_422_INVALID_INPUT")
    return Decimal(rawAmount)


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
    """설명: 등록 입력을 모두 검사해 INSERT 바인드로 구성. 생략한 설명·금액·태그는 빈 값이나 0. 갱신일: 2026-12-25"""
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
    처리 규칙: 1과 1.0은 같은 금액이므로 정리한 문자열로 본문이 같은지 비교한다
    반환값: 커밋된 업무 한 건
    갱신일: 2026-12-25
    """
    insertPayload = buildCreatePayload(payload)
    insertPayload["userId"] = userId
    return await runIdempotentWrite(
        f"task.create.{userId}", idempotencyKey, {**insertPayload, "taskAmt": convertAmount(insertPayload["taskAmt"])},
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
    처리 규칙: 기본 문맥은 28자리에서 반올림하므로 전체 금액은 자릿수 제한이 없는 문맥에서 더한다
    반환값: 전체 건수·전체 금액과 업무가 있는 상태만 담은 taskStSummaryList
    갱신일: 2026-12-25
    """
    rows = await DB.requireManager().fetchAllQuery("task.statusSummary", {"userId": userId})
    if any(len(row) != 3 or row["taskSt"] not in ALLOWED_STATUS for row in rows):
        raise ValueError("Invalid task summary")
    with localcontext(prec=MAX_PREC, Emax=MAX_EMAX, Emin=MIN_EMIN):
        totalTaskAmt = sum((row["taskAmtSum"] for row in rows), Decimal(0))
    return {
        "totalCount": sum(row["taskCnt"] for row in rows),
        "totalTaskAmt": convertAmount(totalTaskAmt),
        "taskStSummaryList": [
            {"taskSt": row["taskSt"], "taskCnt": row["taskCnt"], "taskAmtSum": convertAmount(row["taskAmtSum"])}
            for row in rows
        ],
    }
