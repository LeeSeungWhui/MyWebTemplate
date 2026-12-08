"""
파일명: backend/router/CommonRouter.py
작성자: LSH
갱신일: 2025-11-11
설명: 공통(헬스/레디니스) 라우터. 서비스에는 필요한 데이터만 전달
"""

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse

from dto.Common import NO_STORE_HEADERS, apiResponses
from dto.Platform import HealthzResponse, ReadyzErrorResponse, ReadyzResponse, ReadyzResult

from lib.I18n import detectLocale, translate as i18nTranslate
from lib.Response import errorResponse, successResponse
from service import CommonService

router = APIRouter(tags=["common"])


@router.get("/healthz", response_model=HealthzResponse, response_model_exclude_unset=True, responses=apiResponses())
async def healthz(response: Response):
    """
    설명: 프로세스 헬스 체크 응답을 반환. 호출 맥락의 제약을 기준으로 동작 기준 확정
    처리 규칙: service 결과를 표준 successResponse로 감싼 뒤 no-store 헤더를 강제
    반환값: status=200 JSONResponse를 반환
    갱신일: 2026-02-24
    """
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=await CommonService.healthz())


@router.get("/readyz", response_model=ReadyzResponse, response_model_exclude_unset=True, responses={
    **apiResponses(),
    503: {"model": ReadyzErrorResponse, "headers": NO_STORE_HEADERS},
})
async def readyz(request: Request, response: Response):
    """
    설명: 런타임 상태 설정과 기본 PostgreSQL 풀의 가용성을 확인하여 상태코드와 함께 반환
    처리 규칙: isReady=true면 200 success, false면 로케일 메시지와 code(OBS_503_NOT_READY)로 503 반환
    반환값: Cache-Control=no-store가 적용된 표준 JSONResponse
    갱신일: 2026-02-28
    """
    result, isReady = await CommonService.readyz()
    if isReady:
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)

    return JSONResponse(
        status_code=503,
        content=errorResponse(
            message=i18nTranslate("obs.not_ready", "not ready", detectLocale(request)),
            result=ReadyzResult.model_validate(result),
            code="OBS_503_NOT_READY",
        ),
        headers={"Cache-Control": "no-store"},
    )
