"""
파일명: backend/router/DashboardRouter.py
작성자: LSH
갱신일: 2026-03-12
설명: 대시보드용 T_DATA 목록/상세/CRUD/집계 API. 토큰 인증 후 서비스 계층을 통해 처리
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Response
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
from lib.JsonPayloadRoute import JsonPayloadRoute
from lib.Response import successResponse
from lib.ServiceError import buildMappedErrorResponse
from service import DashboardService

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


@router.get("", response_model=DashboardListResponse, response_model_exclude_unset=True,
            responses=apiResponses(401, 422, 503))
async def listDataTemplates(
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
        result = await DashboardService.listDataTemplates(
            userId=user.username,
            q=query.q,
            status=query.status,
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
                    "status": result["status"],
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


@router.get("/{dataId}", response_model=DashboardItemResponse, response_model_exclude_unset=True,
            responses=apiResponses(401, 404, 422, 503))
async def getDataTemplateDetail(dataId: int, response: Response, user=Depends(getCurrentUser)):
    """
    설명: 단건 상세 서비스 결과를 successResponse로 감싸 반환하는 조회 엔드포인트
    반환값: dataId에 해당하는 단건 상세를 담은 successResponse
    갱신일: 2026-02-22
    """
    try:
        result = await DashboardService.getDataTemplateDetail(dataId, userId=user.username)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleDashboardError(exc)


@router.post("", status_code=201, response_model=DashboardItemResponse, response_model_exclude_unset=True,
             responses=apiResponses(400, 401, 409, 422, 500, 503, status=201))
async def createDataTemplate(
    payload: DashboardWriteRequest, response: Response,
    idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key"),
    user=Depends(getCurrentUser),
):
    """
    설명: 생성 payload를 서비스 입력으로 변환해 신규 등록 결과를 반환하는 생성 엔드포인트
    반환값: 생성된 엔티티를 포함한 201(successResponse, message=created)
    갱신일: 2026-02-22
    """
    try:
        result = await DashboardService.createDataTemplate(
            payload.model_dump(),
            userId=user.username,
            idempotencyKey=idempotencyKey,
        )
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="created")
    except Exception as exc:
        return handleDashboardError(exc)


@router.post("/{dataId}/update", response_model=DashboardItemResponse, response_model_exclude_unset=True,
             responses=apiResponses(400, 401, 404, 422, 503),
             operation_id="updateDataTemplate_api_v1_dashboard__dataId__update_post")
async def updateDataTemplate(dataId: int, payload: DashboardPatchRequest, response: Response,
                             user=Depends(getCurrentUser)):
    """
    설명: 부분 수정 payload(excludeNone)를 서비스에 위임해 수정 결과를 반환하 엔드포인트
    반환값: 수정 완료 엔티티를 포함한 successResponse(message=updated)
    갱신일: 2026-12-12
    """
    try:
        result = await DashboardService.updateDataTemplate(
            dataId, payload.model_dump(exclude_none=True), userId=user.username,
        )
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="updated")
    except Exception as exc:
        return handleDashboardError(exc)


@router.post("/{dataId}/delete", response_model=DashboardDeleteResponse, response_model_exclude_unset=True,
             responses=apiResponses(401, 404, 422, 503),
             operation_id="deleteDataTemplate_api_v1_dashboard__dataId__delete_post")
async def deleteDataTemplate(dataId: int, response: Response, user=Depends(getCurrentUser)):
    """
    설명: 삭제 서비스 호출 결과를 successResponse(message=deleted)로 직렬화하 엔드포인트
    반환값: 삭제 결과 정보를 담은 successResponse(message=deleted)
    갱신일: 2026-12-12
    """
    try:
        result = await DashboardService.deleteDataTemplate(dataId, userId=user.username)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="deleted")
    except Exception as exc:
        return handleDashboardError(exc)
