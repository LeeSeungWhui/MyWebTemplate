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
    """설명: DB와 무관한 프로세스 생존과 버전 정보. 캐시하지 않는다. 갱신일: 2026-12-25"""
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
