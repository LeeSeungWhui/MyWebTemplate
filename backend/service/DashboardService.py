"""
파일명: backend/service/DashboardService.py
작성자: LSH
갱신일: 2026-12-22
설명: 대시보드 업무(T_DATA) 목록/상세/CRUD/집계 서비스 로직
"""

import json
import math
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack
from datetime import date
from decimal import Decimal
from typing import Any, Dict, List, Optional

from lib import Database as DB
from lib.Config import effectiveListSize, getConfig
from lib.Idempotency import runIdempotentWrite
from lib.ServiceError import ServiceError

DASHBOARD_STATUS_ORDER = ("ready", "pending", "running", "done", "failed")
ALLOWED_STATUS = frozenset(DASHBOARD_STATUS_ORDER)
MAX_DATA_NO = 2**53 - 1
ALLOWED_SORT_ORDER = (
    "reg_dt_desc",
    "reg_dt_asc",
    "amt_desc",
    "amt_asc",
    "data_nm_desc",
    "data_nm_asc",
)
ALLOWED_SORT = frozenset(ALLOWED_SORT_ORDER)


def toIntOrDefault(rawValue: Optional[Any], defaultValue: int) -> int:
    """
    설명: 정수값 파싱 실패 시 기본값으로 대체
    반환값: 파싱 성공 시 정수값, 실패 시 defaultValue
    갱신일: 2026-02-22
    """
    if rawValue is None:
        return defaultValue
    try:
        return int(rawValue)
    except (TypeError, ValueError, OverflowError):
        return defaultValue


def clampValue(rawValue: Optional[Any], defaultValue: int, minValue: int, maxValue: int) -> int:
    """
    설명: 정수값을 범위로 보정
    반환값: minValue~maxValue 범위로 제한된 정수값
    갱신일: 2026-02-22
    """
    value = toIntOrDefault(rawValue, defaultValue)
    return max(minValue, min(value, maxValue))


def normalizeSort(sortValue: Optional[str]) -> str:
    """
    설명: 폐기된 정렬은 거절하고 그 밖의 미지원 값은 기본 정렬로 보정
    반환값: 허용 목록(ALLOWED_SORT) 내 정렬키 또는 기본값 reg_dt_desc
    갱신일: 2026-12-16
    """
    candidate = str(sortValue or "").strip().lower()
    if candidate in ("title_asc", "title_desc"):
        raise ServiceError("DASH_422_INVALID_INPUT")
    return candidate if candidate in ALLOWED_SORT else "reg_dt_desc"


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
        raise ServiceError("DASH_422_INVALID_INPUT")
    return candidate


def normalizeKeyword(keyword: Optional[str]) -> str:
    """
    설명: 검색 키워드 문자열의 공백 정리를 담당하는 정규화 유틸
    반환값: 좌우 공백이 제거된 검색어 문자열
    갱신일: 2026-02-22
    """
    return str(keyword or "").strip()


def parseTagList(rawTags: Any) -> List[str]:
    """
    설명: tagJson 입력(raw list/json/comma text)을 문자열 리스트로 통일하는 파서
    반환값: 공백/빈값이 제거된 태그 문자열 리스트
    갱신일: 2026-02-22
    """
    if rawTags is None:
        return []
    if isinstance(rawTags, list):
        tagList = [str(tag).strip() for tag in rawTags if str(tag).strip()]
        return tagList
    if isinstance(rawTags, str):
        text = rawTags.strip()
        if not text:
            return []
        try:
            parsed = json.loads(text)
        except (json.JSONDecodeError, RecursionError):
            parsed = None
        if isinstance(parsed, list):
            return [str(tag).strip() for tag in parsed if str(tag).strip()]
        return [tag.strip() for tag in text.split(",") if tag.strip()]
    raise ServiceError("DASH_422_INVALID_INPUT")


def normalizeDashboardJsonValue(value: Any) -> Any:
    """
    설명: asyncpg/PostgreSQL numeric 등 JSONResponse가 직접 직렬화하지 못하는 값을 JSON-safe 값으로 변환
    반환값: Decimal은 int 또는 float, 날짜와 시각은 ISO 문자열
    갱신일: 2026-12-16
    """
    if isinstance(value, Decimal):
        integralValue = value.to_integral_value()
        return int(integralValue) if value == integralValue else float(value)
    if isinstance(value, date):
        return value.isoformat()
    return value


def checkDashboardItem(item: Dict[str, Any]) -> None:
    """
    설명: 공개할 업무 한 건의 정확한 키·타입·상태값·유한 금액을 커밋 전에 검사
    실패 동작: 값을 담지 않은 ValueError. 입력 오류로 바꾸면 커밋되므로 InvalidJsonBody를 쓰지 않는다
    갱신일: 2026-12-22
    """
    if item.keys() != {"dataNo", "dataNm", "dataDesc", "statCd", "amt", "tagJson", "regDt"}:
        raise ValueError("Invalid dashboard item keys")
    tagJson = item["tagJson"]
    if (
        parseDataNo(item["dataNo"]) is None
        or not all(isinstance(item[key], str) for key in ("dataNm", "dataDesc", "statCd"))
        or item["statCd"] not in ALLOWED_STATUS
        or type(item["amt"]) not in (int, float)
        or not math.isfinite(item["amt"])
        or not isinstance(tagJson, (str, list))
        or not all(isinstance(tag, str) for tag in tagJson)
        or not isinstance(item["regDt"], str | None)
    ):
        raise ValueError("Invalid dashboard item")


def convertDashboardRow(row: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 조회한 업무의 명시적인 NULL만 기존 응답 표현으로 변환
    반환값: 공개 열만 포함한 dict. 필수 열 누락·추가와 잘못된 값은 출력 오류
    갱신일: 2026-12-22
    """
    dataDesc = row["dataDesc"]
    amt = row["amt"]
    tagJson = row["tagJson"]
    result = {
        "dataNo": row["dataNo"],
        "dataNm": row["dataNm"],
        "dataDesc": "" if dataDesc is None else dataDesc,
        "statCd": row["statCd"],
        "amt": 0 if amt is None else normalizeDashboardJsonValue(amt),
        "tagJson": "[]" if tagJson is None else tagJson,
        "regDt": normalizeDashboardJsonValue(row["regDt"]),
    }
    if len(row) != len(result):
        raise ValueError("Invalid dashboard row")
    checkDashboardItem(result)
    return result


def normalizeTitle(rawTitle: Any) -> str:
    """
    설명: 제목 필드 길이/타입 제약을 검증하는 정규화 단계
    반환값: 공백 제거된 제목 문자열, 형식 위반 시 ServiceError를 발생시킨
    갱신일: 2026-02-22
    """
    if not isinstance(rawTitle, str):
        raise ServiceError("DASH_422_INVALID_INPUT")
    title = rawTitle.strip()
    if not title or len(title) > 200:
        raise ServiceError("DASH_422_INVALID_INPUT")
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
        raise ServiceError("DASH_422_INVALID_INPUT")
    return rawDescription.strip()


def normalizeAmount(rawAmount: Any) -> float:
    """
    설명: 금액 필드를 수치형으로 보정
    반환값: float 금액값(None은 0.0), 변환 실패 시 ServiceError 발생
    갱신일: 2026-12-16
    """
    if rawAmount is None:
        return 0.0
    if isinstance(rawAmount, bool) or not isinstance(rawAmount, (int, float)):
        raise ServiceError("DASH_422_INVALID_INPUT")
    try:
        amount = float(rawAmount)
    except (TypeError, ValueError, OverflowError) as error:
        raise ServiceError("DASH_422_INVALID_INPUT") from error
    if not math.isfinite(amount):
        raise ServiceError("DASH_422_INVALID_INPUT")
    return amount


def parseDataNo(rawResult: Any) -> Optional[int]:
    """
    설명: DB에서 받은 업무 번호의 정수 타입과 소비자 표현 범위 검사
    반환값: 양의 안전 정수 또는 None
    갱신일: 2026-12-16
    """
    if type(rawResult) is int and 1 <= rawResult <= MAX_DATA_NO:
        return rawResult
    return None


def parseAffectedRowCount(rawResult: Any) -> Optional[int]:
    """
    설명: DB execute 결과에서 변경 행 수 후보를 추출
    반환값: 0 이상 정수 또는 드라이버 결과를 판별할 수 없으면 None
    갱신일: 2026-07-11
    """
    if isinstance(rawResult, bool):
        return None
    if isinstance(rawResult, int):
        return rawResult if rawResult >= 0 else None
    if isinstance(rawResult, float) and rawResult.is_integer():
        value = int(rawResult)
        return value if value >= 0 else None
    if isinstance(rawResult, str):
        text = rawResult.strip()
        if text.isdigit():
            return int(text)
    return None


def buildCreatePayload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 신규 등록 payload를 DB insert 바인딩 형태로 구성하 매퍼
    반환값: DB insert 바인딩에 바로 사용할 정규화 payload dict
    갱신일: 2026-02-22
    """
    dataNm = normalizeTitle(payload["dataNm"])
    statCd = normalizeStatus(payload["statCd"])
    if not statCd:
        raise ServiceError("DASH_422_INVALID_INPUT")
    return {
        "dataNm": dataNm,
        "dataDesc": normalizeDescription(payload.get("dataDesc")),
        "statCd": statCd,
        "amt": normalizeAmount(payload.get("amt")),
        "tagJson": json.dumps(parseTagList(payload.get("tagJson")), ensure_ascii=False),
    }


def buildUpdatePayload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    설명: 부분 수정 payload를 필드별 존재 플래그와 DB 입력값으로 정규화
    반환값: 기존 행 스냅샷을 병합하지 않는 원자적 update 바인딩 dict
    갱신일: 2026-07-11
    """
    setDataNm = "dataNm" in payload
    setDataDesc = "dataDesc" in payload
    setStatCd = "statCd" in payload
    setAmt = "amt" in payload
    setTagJson = "tagJson" in payload

    if not (setDataNm or setDataDesc or setStatCd or setAmt or setTagJson):
        raise ServiceError("DASH_422_INVALID_INPUT")
    statCd = normalizeStatus(payload["statCd"]) if setStatCd else None
    if setStatCd and not statCd:
        raise ServiceError("DASH_422_INVALID_INPUT")

    return {
        "setDataNm": setDataNm,
        "dataNm": normalizeTitle(payload["dataNm"]) if setDataNm else None,
        "setDataDesc": setDataDesc,
        "dataDesc": normalizeDescription(payload["dataDesc"]) if setDataDesc else None,
        "setStatCd": setStatCd,
        "statCd": statCd,
        "setAmt": setAmt,
        "amt": normalizeAmount(payload["amt"]) if setAmt else None,
        "setTagJson": setTagJson,
        "tagJson": json.dumps(parseTagList(payload["tagJson"]), ensure_ascii=False) if setTagJson else None,
    }


def normalizeUserId(rawUserId: Any) -> str:
    """
    설명: 인증 사용자 식별자를 서비스 공통 바인딩 키로 정규화
    실패 동작: 빈 문자열/비문자 입력은 ServiceError를 발생시킨
    반환값: 공백 제거된 사용자 식별자 문자열
    갱신일: 2026-03-03
    """
    if not isinstance(rawUserId, str):
        raise ServiceError("DASH_401_UNAUTHORIZED")
    userId = rawUserId.strip()
    if not userId:
        raise ServiceError("DASH_401_UNAUTHORIZED")
    return userId


async def listDataTemplates(
    userId: str,
    q: Optional[str] = None,
    statCd: Optional[str] = None,
    page: Optional[int] = None,
    size: Optional[int] = None,
    sort: Optional[str] = None,
) -> Dict[str, Any]:
    """
    설명: 검색/필터/페이지네이션 파라미터를 안전값으로 보정해 업무 목록을 조회하 서비스
    반환값: dataTemplateList/total/page/size/sort를 포함한 목록 조회 결과 dict
    갱신일: 2026-02-22
    """
    ownerUserId = normalizeUserId(userId)
    sortValue = normalizeSort(sort)
    keywordValue = normalizeKeyword(q)
    statCd = normalizeStatus(statCd)
    db = DB.requireManager()
    pageValue = clampValue(page, 1, 1, 100000)
    sizeValue = effectiveListSize(
        getConfig(), clampValue(size, 20, 1, 500), section="API_POLICY.dashboard.list", maximum=500,
    )
    offsetValue = (pageValue - 1) * sizeValue

    binds = {
        "userId": ownerUserId,
        "q": keywordValue,
        "qLike": f"%{keywordValue}%" if keywordValue else "",
        "statCd": statCd,
        "sort": sortValue,
        "limit": sizeValue,
        "offset": offsetValue,
    }
    countBinds = {
        "userId": ownerUserId,
        "q": keywordValue,
        "qLike": f"%{keywordValue}%" if keywordValue else "",
        "statCd": statCd,
    }
    rows = await db.fetchAllQuery("dashboard.list", binds)
    countRow = await db.fetchOneQuery("dashboard.listCount", countBinds)
    if countRow is None:
        raise ValueError("Missing dashboard count")
    dataTemplateList = [convertDashboardRow(row) for row in rows]

    return {
        "dataTemplateList": dataTemplateList,
        "count": len(dataTemplateList),
        "total": countRow["totalCount"],
        "page": pageValue,
        "size": sizeValue,
        "sort": sortValue,
        "q": keywordValue,
        "statCd": statCd,
    }


async def getDataTemplateDetail(dataNo: int, userId: str) -> Dict[str, Any]:
    """
    설명: dataNo 기준 업무 단건 상세를 조회하고 camelCase 결과로 반환하는 서비스
    반환값: camelCase 변환된 단건 상세 dict, 미존재 시 ServiceError를 발생시킨
    갱신일: 2026-02-22
    """
    db = DB.requireManager()
    ownerUserId = normalizeUserId(userId)
    row = await db.fetchOneQuery("dashboard.detail", {"dataNo": dataNo, "userId": ownerUserId})
    if row is None:
        raise ServiceError("DASH_404_NOT_FOUND")
    if row["dataNo"] != dataNo:
        raise ValueError("Wrong dashboard detail")
    return convertDashboardRow(row)


async def dashboardWriteScope() -> AsyncIterator[AsyncExitStack]:
    """
    설명: 서비스에서 입력 검사 후 연 트랜잭션을 최종 응답 직렬화까지 유지
    처리 규칙: FastAPI function 범위가 정상 종료될 때만 전송 전에 커밋
    갱신일: 2026-12-16
    """
    async with AsyncExitStack() as scope:
        yield scope


async def createDataTemplate(
    payload: Dict[str, Any], userId: str, idempotencyKey: str | None = None, *, scope: AsyncExitStack,
) -> Dict[str, Any]:
    """
    설명: 업무를 신규 등록
    반환값: 신규 생성된 업무 상세 dict, 생성 후보 확인 실패 시 ServiceError를 발생시킨
    갱신일: 2026-02-22
    """
    if not isinstance(payload, dict):
        raise ServiceError("DASH_422_INVALID_INPUT")
    ownerUserId = normalizeUserId(userId)
    insertPayload = buildCreatePayload(payload)
    insertPayload["userId"] = ownerUserId
    return await runIdempotentWrite(
        f"dashboard.create.{ownerUserId}", idempotencyKey, insertPayload,
        lambda: createDataTemplateInTransaction(insertPayload, ownerUserId),
        dashboardScope=scope,
    )


async def createDataTemplateInTransaction(
    insertPayload: Dict[str, Any],
    userId: str,
) -> Dict[str, Any]:
    """
    설명: 업무를 신규 등록하는 트랜잭션 내부 단계
    반환값: 신규 생성된 업무 상세 dict, 생성 후보 확인 실패 시 ServiceError를 발생시킨
    갱신일: 2026-06-24
    """
    db = DB.requireManager()
    if db.dialectName == "postgresql":
        insertedRow = await db.fetchOneQuery("dashboard.createReturning", insertPayload)
        if insertedRow is None or insertedRow.keys() != {"dataNo"}:
            raise ServiceError("DASH_500_CREATE_FAILED")
        dataNo = parseDataNo(insertedRow["dataNo"])
    else:
        dataNo = parseDataNo(await db.executeQuery("dashboard.create", insertPayload))
    if dataNo is None:
        raise ServiceError("DASH_500_CREATE_FAILED")
    row = await db.fetchOneQuery("dashboard.detail", {"dataNo": dataNo, "userId": userId})
    if row is None or row["dataNo"] != dataNo:
        raise ServiceError("DASH_500_CREATE_FAILED")
    return convertDashboardRow(row)


async def updateDataTemplate(
    dataNo: int, payload: Dict[str, Any], userId: str, *, scope: AsyncExitStack,
) -> Dict[str, Any]:
    """
    설명: 업무를 수정(부분 수정 지원)
    반환값: 수정 완료 후 재조회한 업무 상세 dict
    갱신일: 2026-02-22
    """
    if not isinstance(payload, dict):
        raise ServiceError("DASH_422_INVALID_INPUT")
    ownerUserId = normalizeUserId(userId)
    nextPayload = buildUpdatePayload(payload)
    nextPayload["dataNo"] = dataNo
    nextPayload["userId"] = ownerUserId
    db = DB.requireManager()
    await scope.enter_async_context(db.transaction())
    updatedResult = await db.executeQuery("dashboard.update", nextPayload)
    if parseAffectedRowCount(updatedResult) == 0:
        raise ServiceError("DASH_404_NOT_FOUND")
    row = await db.fetchOneQuery("dashboard.detail", {"dataNo": dataNo, "userId": ownerUserId})
    if row is None:
        raise ServiceError("DASH_404_NOT_FOUND")
    return convertDashboardRow(row)


async def deleteDataTemplate(dataNo: int, userId: str, *, scope: AsyncExitStack) -> Dict[str, Any]:
    """
    설명: 업무 삭제
    반환값: 삭제된 업무 ID dict, 대상 미존재 시 ServiceError를 발생시킨
    갱신일: 2026-02-22
    """
    db = DB.requireManager()
    ownerUserId = normalizeUserId(userId)
    deleteBinds = {"dataNo": dataNo, "userId": ownerUserId}
    await scope.enter_async_context(db.transaction())
    databaseFamily = db.dialectName
    if databaseFamily == "postgresql":
        deletedRow = await db.fetchOneQuery("dashboard.deleteReturning", deleteBinds)
        if deletedRow is None:
            raise ServiceError("DASH_404_NOT_FOUND")
        if deletedRow.keys() != {"dataNo"} or parseDataNo(deletedRow["dataNo"]) != dataNo:
            raise ValueError("Wrong dashboard delete target")
    elif databaseFamily == "sqlite":
        await db.executeQuery("dashboard.delete", deleteBinds)
        affectedRow = await db.fetchOneQuery("dashboard.sqliteAffectedRows")
        if affectedRow is None or parseAffectedRowCount(affectedRow["affectedRows"]) != 1:
            raise ServiceError("DASH_404_NOT_FOUND")
    else:
        raise RuntimeError("unsupported dashboard database backend")
    return {"dataNo": dataNo}


async def dataTemplateStats(userId: str) -> Dict[str, Any]:
    """
    설명: 상태별 count/amount 집계를 합산해 대시보드 통계 payload를 구성하 서비스
    반환값: totalCount/totalAmount/statusSummaryList를 포함한 통계 결과 dict
    갱신일: 2026-02-22
    """
    db = DB.requireManager()
    ownerUserId = normalizeUserId(userId)
    rows = await db.fetchAllQuery("dashboard.statusSummary", {"userId": ownerUserId})
    if any(len(row) != 3 or row["statCd"] not in ALLOWED_STATUS for row in rows):
        raise ValueError("Invalid dashboard summary")
    statusSummaryList = [
        {
            "statCd": row["statCd"],
            "count": row["count"],
            "amountSum": normalizeDashboardJsonValue(row["amountSum"]),
        }
        for row in rows
    ]
    totalCount = sum(row["count"] for row in statusSummaryList)
    totalAmount = float(sum(row["amountSum"] for row in statusSummaryList))
    return {
        "totalCount": totalCount,
        "totalAmount": totalAmount,
        "statusSummaryList": statusSummaryList,
    }
