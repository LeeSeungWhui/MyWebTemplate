"""
파일명: backend/router/SampleRouter.py
작성자: LSH
갱신일: 2026-12-22
설명: 공개 sample 페이지용 DB 연동 API 라우터
"""

from fastapi import APIRouter, Depends, Header, Request, Response
from fastapi.responses import JSONResponse

from lib.I18n import detectLocale
from lib.JsonPayloadRoute import (
    JsonPayloadRoute,
    checkKeys,
    readFlag,
    readInteger,
    readJsonObject,
    readNumber,
    readOptional,
    readText,
    readTextList,
    requireEmptyRequest,
)
from lib.Response import apiResponses, successResponse
from lib.ServiceError import buildMappedErrorResponse
from router.AuthRouter import ensureWebRequestOrigin
from service import SampleService


class SamplePayloadRoute(JsonPayloadRoute):
    bodyErrorCode = "SAMPLE_422_INVALID_INPUT"


router = APIRouter(prefix="/api/v1/sample", tags=["sample"], route_class=SamplePayloadRoute)
formsRouter = APIRouter(prefix="/forms", tags=["sample"], route_class=SamplePayloadRoute)
adminRouter = APIRouter(prefix="/admin", tags=["sample"], route_class=SamplePayloadRoute)
taskActionRouter = APIRouter(prefix="/tasks", tags=["sample"], route_class=SamplePayloadRoute)
adminUserActionRouter = APIRouter(prefix="/users", tags=["sample"], route_class=SamplePayloadRoute)
adminSettingsActionRouter = APIRouter(prefix="/settings", tags=["sample"], route_class=SamplePayloadRoute)


def handleSampleError(exc: Exception) -> JSONResponse:
    """
    설명: 공개 sample 서비스 예외를 표준 에러 응답으로 매핑
    처리 규칙: 등록된 sample 코드만 상태코드/code/message로 고정 변환
    반환값: 매핑된 JSONResponse
    갱신일: 2026-03-06
    """
    mappedResponse = buildMappedErrorResponse(exc, includeNoStore=True)
    if mappedResponse is not None:
        return mappedResponse
    raise exc


@router.get("/overview", responses=apiResponses(503))
async def getSampleOverview(response: Response):
    """
    설명: 공개 sample 허브/포트폴리오용 전체 요약 카운트 조회
    반환값: taskCount/adminUserCount/formSubmissionCount를 담은 successResponse
    갱신일: 2026-03-06
    """
    try:
        result = await SampleService.getSampleOverview()
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleSampleError(exc)


@router.get("/dashboard", responses=apiResponses(503))
async def getSampleDashboard(response: Response):
    """
    설명: 공개 sample 대시보드용 KPI/차트/최근 업무 묶음 조회
    반환값: dashboard result dict를 담은 successResponse
    갱신일: 2026-03-06
    """
    try:
        result = await SampleService.getSampleDashboard()
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleSampleError(exc)


@router.get("/tasks", responses=apiResponses(422, 503))
async def listSampleTasks(
    response: Response,
    q: str | None = None,
    status: str | None = None,
    fromDate: str | None = None,
    toDate: str | None = None,
    page: int | None = None,
    size: int | None = None,
):
    """
    설명: 공개 sample CRUD 목록을 검색/필터 조건으로 조회
    반환값: sampleTaskList/total/page/size meta를 담은 successResponse
    갱신일: 2026-03-06
    """
    try:
        result = await SampleService.listSampleTasks(
            q=q,
            status=status,
            fromDate=fromDate,
            toDate=toDate,
            page=page,
            size=size,
        )
        response.headers["Cache-Control"] = "no-store"
        return successResponse(
            result={
                "sampleTaskList": result["sampleTaskList"],
                "listMetaObj": {
                    "page": result["page"],
                    "size": result["size"],
                    "q": result["q"],
                    "status": result["status"],
                    "fromDate": result["fromDate"],
                    "toDate": result["toDate"],
                    "totalCount": result["total"],
                },
            },
            count=result["total"],
        )
    except Exception as exc:
        return handleSampleError(exc)


@router.get("/tasks/{taskId}", responses=apiResponses(404, 422, 503))
async def getSampleTaskDetail(taskId: int, response: Response):
    """
    설명: 공개 sample 업무 단건 상세 조회
    반환값: 업무 상세 dict를 담은 successResponse
    갱신일: 2026-03-06
    """
    try:
        result = await SampleService.getSampleTaskDetail(taskId)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleSampleError(exc)


@router.post("/tasks", status_code=201, responses=apiResponses(400, 409, 413, 422, 500, 503, status=201))
async def createSampleTask(request: Request, response: Response,
                           idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key")):
    """
    설명: 공개 sample 업무 신규 생성
    반환값: 생성된 업무 dict를 담은 201 successResponse
    갱신일: 2026-03-06
    """
    payload = await readJsonObject(request)
    checkKeys(payload, required=("title", "status"), optional=("description", "owner", "amount", "attachmentName"))
    fields = {
        "title": readText(payload["title"]),
        "status": readText(payload["status"]),
        "description": readOptional(payload, "description", readText),
        "owner": readOptional(payload, "owner", readText),
        "amount": readOptional(payload, "amount", readNumber),
        "attachmentName": readOptional(payload, "attachmentName", readText),
    }
    try:
        result = await SampleService.createSampleTask(fields, idempotencyKey=idempotencyKey)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="created")
    except Exception as exc:
        return handleSampleError(exc)


@taskActionRouter.post("/{taskId}/update", responses=apiResponses(400, 404, 413, 422, 503),
                       operation_id="updateSampleTask_api_v1_sample_tasks__taskId__update_post")
async def updateSampleTask(taskId: int, request: Request, response: Response):
    """
    설명: 공개 sample 업무 단건 수정
    반환값: 수정된 업무 dict를 담은 successResponse(message=updated)
    갱신일: 2026-03-06
    """
    payload = await readJsonObject(request)
    checkKeys(
        payload, required=(), optional=("title", "status", "description", "owner", "amount", "attachmentName"),
    )
    fields = {
        "title": readOptional(payload, "title", readText),
        "status": readOptional(payload, "status", readText),
        "description": readOptional(payload, "description", readText),
        "owner": readOptional(payload, "owner", readText),
        "amount": readOptional(payload, "amount", readNumber),
        "attachmentName": readOptional(payload, "attachmentName", readText),
    }
    changes = {key: value for key, value in fields.items() if value is not None}
    try:
        result = await SampleService.updateSampleTask(taskId, changes)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="updated")
    except Exception as exc:
        return handleSampleError(exc)


@taskActionRouter.post("/{taskId}/delete", responses=apiResponses(403, 404, 415, 422, 503),
                       dependencies=[Depends(requireEmptyRequest)],
                       operation_id="deleteSampleTask_api_v1_sample_tasks__taskId__delete_post")
async def deleteSampleTask(taskId: int, request: Request, response: Response):
    """
    설명: 공개 sample 업무 단건 삭제
    반환값: 삭제된 ID 메타를 담은 successResponse(message=deleted)
    갱신일: 2026-12-13
    """
    originError = ensureWebRequestOrigin(request, detectLocale(request), required=False)
    if originError is not None:
        return originError
    try:
        result = await SampleService.deleteSampleTask(taskId)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="deleted")
    except Exception as exc:
        return handleSampleError(exc)


@formsRouter.get("/meta", responses=apiResponses(503))
async def getSampleFormMeta(response: Response):
    """
    설명: 공개 sample 복합 폼의 옵션/제출 현황 메타 조회
    반환값: categoryCodeList/featureCodeList/submissionCount/latestSubmission dict
    갱신일: 2026-03-06
    """
    try:
        result = await SampleService.getSampleFormMeta()
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleSampleError(exc)


@formsRouter.post("", status_code=201, responses=apiResponses(400, 409, 413, 422, 500, 503, status=201))
async def submitSampleForm(request: Request, response: Response,
                           idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key")):
    """
    설명: 공개 sample 복합 폼 제출 저장
    반환값: 최신 제출 결과 dict를 담은 201 successResponse
    갱신일: 2026-03-06
    """
    payload = await readJsonObject(request)
    checkKeys(
        payload,
        required=("name", "email", "phone", "category", "startDate", "endDate", "budgetRange"),
        optional=("requirement", "selectedFeatures", "referenceUrl", "attachmentName"),
    )
    fields = {
        "name": readText(payload["name"]),
        "email": readText(payload["email"]),
        "phone": readText(payload["phone"]),
        "category": readText(payload["category"]),
        "startDate": readText(payload["startDate"]),
        "endDate": readText(payload["endDate"]),
        "budgetRange": readText(payload["budgetRange"]),
        "requirement": readOptional(payload, "requirement", readText),
        "selectedFeatures": readOptional(payload, "selectedFeatures", readTextList),
        "referenceUrl": readOptional(payload, "referenceUrl", readText),
        "attachmentName": readOptional(payload, "attachmentName", readText),
    }
    try:
        result = await SampleService.submitSampleForm(
            fields,
            idempotencyKey=idempotencyKey,
        )
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="created")
    except Exception as exc:
        return handleSampleError(exc)


@adminRouter.get("/users", responses=apiResponses(422, 503))
async def listSampleAdminUsers(
    response: Response,
    page: int | None = None,
    size: int | None = None,
):
    """
    설명: 공개 sample 관리자 사용자 목록 조회
    반환값: 사용자 리스트를 담은 successResponse
    갱신일: 2026-03-06
    """
    try:
        result = await SampleService.listSampleAdminUsers(page=page, size=size)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(
            result={
                "sampleAdminUserList": result["sampleAdminUserList"],
                "listMetaObj": {
                    "page": result["page"],
                    "size": result["size"],
                    "totalCount": result["total"],
                },
            },
            count=result["total"],
        )
    except Exception as exc:
        return handleSampleError(exc)


@adminRouter.post("/users", status_code=201, responses=apiResponses(400, 409, 413, 422, 500, 503, status=201))
async def createSampleAdminUser(request: Request, response: Response,
                                idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key")):
    """
    설명: 공개 sample 관리자 사용자 신규 생성
    반환값: 생성된 사용자 dict를 담은 201 successResponse
    갱신일: 2026-03-06
    """
    payload = await readJsonObject(request)
    checkKeys(
        payload,
        required=("name", "email", "role", "status"),
        optional=("notifyEmail", "notifySms", "notifyPush", "profileImageUrl"),
    )
    fields = {
        "name": readText(payload["name"]),
        "email": readText(payload["email"]),
        "role": readText(payload["role"]),
        "status": readText(payload["status"]),
        "notifyEmail": readOptional(payload, "notifyEmail", readFlag),
        "notifySms": readOptional(payload, "notifySms", readFlag),
        "notifyPush": readOptional(payload, "notifyPush", readFlag),
        "profileImageUrl": readOptional(payload, "profileImageUrl", readText),
    }
    given = {key: value for key, value in fields.items() if value is not None}
    try:
        result = await SampleService.createSampleAdminUser(
            given, idempotencyKey=idempotencyKey,
        )
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="created")
    except Exception as exc:
        return handleSampleError(exc)


@adminUserActionRouter.post("/{userId}/update", responses=apiResponses(400, 404, 413, 422, 503),
                            operation_id="updateSampleAdminUser_api_v1_sample_admin_users__userId__update_post")
async def updateSampleAdminUser(userId: int, request: Request, response: Response):
    """
    설명: 공개 sample 관리자 사용자 단건 수정
    반환값: 수정된 사용자 dict를 담은 successResponse(message=updated)
    갱신일: 2026-03-06
    """
    payload = await readJsonObject(request)
    checkKeys(
        payload,
        required=(),
        optional=("name", "role", "status", "notifyEmail", "notifySms", "notifyPush", "profileImageUrl"),
    )
    fields = {
        "name": readOptional(payload, "name", readText),
        "role": readOptional(payload, "role", readText),
        "status": readOptional(payload, "status", readText),
        "notifyEmail": readOptional(payload, "notifyEmail", readFlag),
        "notifySms": readOptional(payload, "notifySms", readFlag),
        "notifyPush": readOptional(payload, "notifyPush", readFlag),
        "profileImageUrl": readOptional(payload, "profileImageUrl", readText),
    }
    changes = {key: value for key, value in fields.items() if value is not None}
    try:
        result = await SampleService.updateSampleAdminUser(userId, changes)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="updated")
    except Exception as exc:
        return handleSampleError(exc)


@adminRouter.get("/settings", responses=apiResponses(503))
async def getSampleAdminSettings(response: Response):
    """
    설명: 공개 sample 관리자 시스템 설정/권한 맵 조회
    반환값: systemSetting/rolePermissionMap dict를 담은 successResponse
    갱신일: 2026-03-06
    """
    try:
        result = await SampleService.getSampleAdminSettings()
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result)
    except Exception as exc:
        return handleSampleError(exc)


@adminSettingsActionRouter.post("/update", responses=apiResponses(400, 413, 422, 503),
                                operation_id="updateSampleAdminSettings_api_v1_sample_admin_settings_update_post")
async def updateSampleAdminSettings(request: Request, response: Response):
    """
    설명: 공개 sample 관리자 시스템 설정 저장
    반환값: 저장된 설정 dict를 담은 successResponse(message=updated)
    갱신일: 2026-03-06
    """
    payload = await readJsonObject(request)
    checkKeys(
        payload,
        required=("siteName", "adminEmail", "sessionTimeout", "maxUploadMb"),
        optional=("maintenanceMode",),
    )
    fields = {
        "siteName": readText(payload["siteName"]),
        "adminEmail": readText(payload["adminEmail"]),
        "sessionTimeout": readInteger(payload["sessionTimeout"]),
        "maxUploadMb": readInteger(payload["maxUploadMb"]),
        "maintenanceMode": readOptional(payload, "maintenanceMode", readFlag),
    }
    given = {key: value for key, value in fields.items() if value is not None}
    try:
        result = await SampleService.updateSampleAdminSettings(given)
        response.headers["Cache-Control"] = "no-store"
        return successResponse(result=result, message="updated")
    except Exception as exc:
        return handleSampleError(exc)


router.include_router(taskActionRouter)
router.include_router(formsRouter)
adminRouter.include_router(adminUserActionRouter)
adminRouter.include_router(adminSettingsActionRouter)
router.include_router(adminRouter)
