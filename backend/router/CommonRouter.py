"""
파일명: backend/router/CommonRouter.py
작성자: LSH
갱신일: 2026-12-25
설명: 공통(헬스/레디니스) 라우터. 서비스에는 필요한 데이터만 전달
"""

from fastapi import APIRouter, Response

from lib.Response import apiResponses, successResponse
from service import CommonService

router = APIRouter(tags=["common"])


@router.get("/healthz", responses=apiResponses())
async def healthz(response: Response):
    """
    설명: 프로세스 헬스 체크 응답을 반환. 호출 맥락의 제약을 기준으로 동작 기준 확정
    처리 규칙: service 결과를 표준 successResponse로 감싼 뒤 no-store 헤더를 강제
    반환값: status=200 JSONResponse를 반환
    갱신일: 2026-02-24
    """
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=await CommonService.healthz())


@router.get("/readyz", responses=apiResponses(503))
async def readyz(response: Response):
    """
    설명: 런타임 상태 설정과 기본 PostgreSQL 풀의 가용성을 확인
    실패 동작: 준비되지 않으면 상태 payload를 담은 OBS_503_NOT_READY
    갱신일: 2026-12-25
    """
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=await CommonService.readyz())
