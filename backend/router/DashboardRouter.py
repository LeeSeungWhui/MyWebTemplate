"""
파일명: backend/router/DashboardRouter.py
작성자: LSH
갱신일: 2026-12-16
설명: 대시보드용 T_DATA 목록/상세/CRUD/집계 API. 토큰 인증 후 서비스 계층을 통해 처리
"""

from contextlib import AsyncExitStack
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Header, Query, Request, Response
from fastapi.responses import JSONResponse

from dto.Common import apiResponses
from dto.Dashboard import (
    DashboardDeleteResponse,
    DashboardItemResponse,
    DashboardListQuery,
    DashboardListResponse,
    DashboardPatchRequest,
    DashboardStatsResponse,
    DashboardWriteRequest,
)

from lib.Auth import getCurrentUser
from lib.JsonPayloadRoute import JsonPayloadRoute, requireEmptyRequest
from lib.RequestContext import getRequestId
from lib.Response import successResponse
from lib.ServiceError import ServiceError, buildMappedErrorResponse
from service import DashboardService


WriteScope = Annotated[AsyncExitStack, Depends(DashboardService.dashboardWriteScope, scope="function")]


class DashboardPayloadRoute(JsonPayloadRoute):
    bodyErrorCode = "DASH_422_INVALID_INPUT"


router = APIRouter(prefix="/api/v1/dashboard", tags=["dashboard"], route_class=DashboardPayloadRoute)


def handleDashboardError(exc: Exception) -> JSONResponse:
    """
    설명: 대시보드 서비스 코드(DB_NOT_READY/422/404/500)를 HTTP 에러 응답으로 매핑하 변환기
    처리 규칙: 정의된 코드만 고정 매핑하고, 미정의 예외는 상위 핸들러로 재전파
    반환값: 매핑된 JSONResponse
    갱신일: 2026-02-22
    """
    mappedResponse = buildMappedErrorResponse(exc, includeNoStore=True)
    if mappedResponse is not None:
        return mappedResponse
    raise exc


def requireDataNo(dataNo: int) -> None:
    """설명: 양의 안전 정수 범위 밖의 업무 번호는 조회·변경 전에 미존재로 처리. 갱신일: 2026-12-16"""
    if not 1 <= dataNo <= DashboardService.MAX_DATA_NO:
        raise ServiceError("DASH_404_NOT_FOUND")


def checkWriteResponse(
    body: dict[str, Any], result: dict[str, Any], message: str, dataNo: int,
) -> None:
    """
    설명: 쓰기 및 완료 재생의 봉투와 대상 번호를 직렬화 전에 대조
    처리 규칙: 결과 구조와 타입은 이어지는 FastAPI 응답 모델이 검증하며 실패 시 함께 롤백
    갱신일: 2026-12-16
    """
    returnedDataNo = DashboardService.parseDataNo(result["dataNo"])
    if (
        body.keys() != {"status", "message", "result", "requestId"}
        or body["status"] is not True
        or body["message"] != message
        or body["requestId"] != getRequestId()
        or not body["requestId"]
        or body["result"] is not result
        or returnedDataNo is None
        or returnedDataNo != dataNo
    ):
        raise ValueError("Invalid dashboard write response")


@router.get("", response_model=DashboardListResponse, response_model_exclude_unset=True,
            responses=apiResponses(401, 422, 503))
async def listDataTemplates(
    request: Request,
    response: Response,
    query: Annotated[DashboardListQuery, Query()],
    user=Depends(getCurrentUser),
):
    """
    설명: 목록 쿼리 파라미터를 서비스로 위임하고 응답 본문(meta 포함)으로 직렬화하 라우터
    실패 동작: 서비스 예외는 handleDashboardError에서 코드별 HTTP 응답으로 변환
    갱신일: 2026-02-22
    """
    try:
        if "status" in request.query_params:
            raise ServiceError("DASH_422_INVALID_INPUT")
        # 단일 필드로 파싱하면 마지막 값만 남으므로 앞에 숨은 폐기 정렬도 검사한다.
        for rawSort in request.query_params.getlist("sort"):
            DashboardService.normalizeSort(rawSort)
        result = await DashboardService.listDataTemplates(
            userId=user.username,
            q=query.q,
            statCd=query.statCd,
            page=query.page,
            size=query.size,
            sort=query.sort,
        )
        response.headers["Cache-Control"] = "no-store"
        return successResponse(
            result={
                "dataTemplateList": result["dataTemplateList"],
                "listMetaObj": {
                    "page": result["page"],
                    "size": result["size"],
                    "sort": result["sort"],
                    "q": result["q"],
                    "statCd": result["statCd"],
                    "totalCount": result["total"],
                },
            },
            count=result["total"],
        )
    except Exception as exc:
        return handleDashboardError(exc)


@router.get("/stats", response_model=DashboardStatsResponse, response_model_exclude_unset=True,
            responses=apiResponses(401, 503))
async def dataTemplateStats(response: Response, user=Depends(getCurrentUser)):
    """
    설명: 상태별 집계 서비스 결과를 successResponse로 노출하는 통계 조회 엔드포인트
    반환값: 상태별 count/amount 집계 리스트를 담은 successResponse
    갱신일: 2026-02-22
    """
    try:
        result = await DashboardService.dataTemplateStats(userId=user.username)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleDashboardError(exc)


@router.get("/{dataNo}", response_model=DashboardItemResponse, response_model_exclude_unset=True,
            responses=apiResponses(401, 404, 422, 503))
async def getDataTemplateDetail(dataNo: int, response: Response, user=Depends(getCurrentUser)):
    """
    설명: 단건 상세 서비스 결과를 successResponse로 감싸 반환하는 조회 엔드포인트
    반환값: dataNo에 해당하는 단건 상세를 담은 successResponse
    갱신일: 2026-12-16
    """
    try:
        requireDataNo(dataNo)
        result = await DashboardService.getDataTemplateDetail(dataNo, userId=user.username)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleDashboardError(exc)


@router.post("", status_code=201, response_model=DashboardItemResponse, response_model_exclude_unset=True,
             responses=apiResponses(400, 401, 409, 422, 500, 503, status=201))
async def createDataTemplate(
    payload: DashboardWriteRequest, response: Response, scope: WriteScope,
    idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key"),
    user=Depends(getCurrentUser),
):
    """
    설명: 생성 payload를 서비스 입력으로 변환해 신규 등록 결과를 반환하는 생성 엔드포인트
    반환값: 생성된 엔티티를 포함한 201(successResponse, message=created)
    갱신일: 2026-02-22
    """
    result = await DashboardService.createDataTemplate(
        payload.model_dump(), userId=user.username, idempotencyKey=idempotencyKey, scope=scope,
    )
    dataNo = result["dataNo"]
    body = successResponse(result=result, message="created")
    checkWriteResponse(body, result, "created", dataNo)
    response.headers["Cache-Control"] = "no-store"
    return body


@router.post("/{dataNo}/update", response_model=DashboardItemResponse, response_model_exclude_unset=True,
             responses=apiResponses(400, 401, 404, 422, 503),
             operation_id="updateDataTemplate_api_v1_dashboard__dataNo__update_post")
async def updateDataTemplate(
    dataNo: int, payload: DashboardPatchRequest, response: Response, scope: WriteScope,
    user=Depends(getCurrentUser),
):
    """
    설명: 부분 수정 payload(excludeNone)를 서비스에 위임해 수정 결과를 반환하 엔드포인트
    반환값: 수정 완료 엔티티를 포함한 successResponse(message=updated)
    갱신일: 2026-12-12
    """
    requireDataNo(dataNo)
    changes = payload.model_dump(exclude_none=True)
    if not changes:
        raise ServiceError("DASH_422_INVALID_INPUT")
    result = await DashboardService.updateDataTemplate(dataNo, changes, userId=user.username, scope=scope)
    body = successResponse(result=result, message="updated")
    checkWriteResponse(body, result, "updated", dataNo)
    response.headers["Cache-Control"] = "no-store"
    return body


@router.post("/{dataNo}/delete", response_model=DashboardDeleteResponse, response_model_exclude_unset=True,
             responses=apiResponses(401, 404, 415, 422, 503),
             operation_id="deleteDataTemplate_api_v1_dashboard__dataNo__delete_post")
async def deleteDataTemplate(
    dataNo: int, response: Response, scope: WriteScope, user=Depends(getCurrentUser),
    emptyBody: None = Depends(requireEmptyRequest),
):
    """
    설명: 삭제 서비스 호출 결과를 successResponse(message=deleted)로 직렬화하 엔드포인트
    반환값: 삭제 결과 정보를 담은 successResponse(message=deleted)
    갱신일: 2026-12-12
    """
    requireDataNo(dataNo)
    result = await DashboardService.deleteDataTemplate(dataNo, userId=user.username, scope=scope)
    body = successResponse(result=result, message="deleted")
    checkWriteResponse(body, result, "deleted", dataNo)
    response.headers["Cache-Control"] = "no-store"
    return body
