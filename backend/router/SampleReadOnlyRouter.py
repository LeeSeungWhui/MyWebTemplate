"""Opt-in production sample endpoints backed only by static public data."""

from fastapi import APIRouter, Response

from lib.Response import apiResponses, successResponse
from service import SampleService

router = APIRouter(prefix="/api/v1/sample", tags=["sample"])
adminRouter = APIRouter(prefix="/admin", tags=["sample"])


@router.get("/overview", responses=apiResponses())
async def getReadOnlySampleOverview(response: Response):
    """Return only the static production demo overview."""
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=SampleService.readOnlySampleOverview())


@adminRouter.get("/settings", responses=apiResponses())
async def getReadOnlySampleSettings(response: Response):
    """Return only the public production fixture settings."""
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=SampleService.readOnlySampleSettings())


router.include_router(adminRouter)
