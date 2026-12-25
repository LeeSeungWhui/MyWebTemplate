"""
파일명: backend/router/TaskRouter.py
작성자: LSH
갱신일: 2026-12-25
설명: 업무(T_TASK) 목록/상세/CRUD/집계 API. 토큰 인증 후 서비스 계층을 통해 처리
"""

from fastapi import APIRouter, Depends, Header, Request, Response

from lib.Auth import getCurrentUser
from lib.JsonPayloadRoute import (
    JsonPayloadRoute,
    checkKeys,
    readJsonObject,
    readNumber,
    readOptional,
    readText,
    readTextList,
    requireEmptyRequest,
)
from lib.Response import apiResponses, successResponse
from lib.ServiceError import ServiceError
from service import TaskService


class TaskPayloadRoute(JsonPayloadRoute):
    """설명: 업무 본문 오류를 TASK_422_INVALID_INPUT으로 응답. 갱신일: 2026-12-25"""
    bodyErrorCode = "TASK_422_INVALID_INPUT"


router = APIRouter(prefix="/api/v1/task", tags=["task"], route_class=TaskPayloadRoute)


def requireTaskId(taskId: int) -> None:
    """설명: 양의 안전 정수 범위 밖의 업무 번호는 조회·변경 전에 미존재로 처리. 갱신일: 2026-12-16"""
    if not 1 <= taskId <= TaskService.MAX_TASK_ID:
        raise ServiceError("TASK_404_NOT_FOUND")


@router.get("", responses=apiResponses(401, 422, 503))
async def listTasks(
    response: Response,
    q: str | None = None,
    taskSt: str | None = None,
    page: int | None = None,
    size: int | None = None,
    sort: str | None = None,
    user=Depends(getCurrentUser),
):
    """
    설명: 검색·상태·정렬·쪽 조건에 맞는 자기 업무 목록 조회
    실패 동작: 지원하지 않는 상태·정렬은 TASK_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    result = await TaskService.listTasks(
        userId=user.username,
        q=q,
        taskSt=taskSt,
        page=page,
        size=size,
        sort=sort,
    )
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.get("/stats", responses=apiResponses(401, 503))
async def getTaskStats(response: Response, user=Depends(getCurrentUser)):
    """
    설명: 자기 업무의 상태별 건수·금액 집계 조회
    반환값: totalCount·totalTaskAmt·taskStSummaryList를 담은 successResponse
    갱신일: 2026-12-25
    """
    result = await TaskService.getTaskStats(userId=user.username)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.get("/{taskId}", responses=apiResponses(401, 404, 422, 503))
async def getTask(taskId: int, response: Response, user=Depends(getCurrentUser)):
    """설명: 자기 업무 한 건 조회. 없거나 다른 사용자의 업무면 TASK_404_NOT_FOUND. 갱신일: 2026-12-25"""
    requireTaskId(taskId)
    result = await TaskService.getTask(taskId, userId=user.username)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result)


@router.post("", status_code=201, responses=apiResponses(400, 401, 409, 413, 422, 500, 503, status=201))
async def createTask(
    request: Request, response: Response,
    idempotencyKey: str | None = Header(default=None, alias="Idempotency-Key"),
    user=Depends(getCurrentUser),
):
    """
    설명: 업무 등록
    처리 규칙: 같은 Idempotency-Key와 본문으로 다시 보내면 처음 결과를 응답
    반환값: message=created인 201 응답
    갱신일: 2026-12-25
    """
    payload = await readJsonObject(request)
    checkKeys(payload, required=("taskNm", "taskSt"), optional=("taskDesc", "taskAmt", "tagJson"))
    fields = {
        "taskNm": readText(payload["taskNm"]),
        "taskSt": readText(payload["taskSt"]),
        "taskDesc": readOptional(payload, "taskDesc", readText),
        "taskAmt": readOptional(payload, "taskAmt", readNumber),
        "tagJson": readOptional(payload, "tagJson", readTextList),
    }
    result = await TaskService.createTask(fields, userId=user.username, idempotencyKey=idempotencyKey)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result, message="created")


@router.post("/{taskId}/update", responses=apiResponses(400, 401, 404, 413, 422, 503))
async def updateTask(taskId: int, request: Request, response: Response, user=Depends(getCurrentUser)):
    """
    설명: 전달한 항목만 업무에 반영. null과 생략은 기존 값을 유지
    실패 동작: 바꿀 항목이 없으면 TASK_422_INVALID_INPUT, 자기 업무가 아니면 TASK_404_NOT_FOUND
    갱신일: 2026-12-25
    """
    payload = await readJsonObject(request)
    checkKeys(payload, required=(), optional=("taskNm", "taskSt", "taskDesc", "taskAmt", "tagJson"))
    fields = {
        "taskNm": readOptional(payload, "taskNm", readText),
        "taskSt": readOptional(payload, "taskSt", readText),
        "taskDesc": readOptional(payload, "taskDesc", readText),
        "taskAmt": readOptional(payload, "taskAmt", readNumber),
        "tagJson": readOptional(payload, "tagJson", readTextList),
    }
    requireTaskId(taskId)
    changes = {key: value for key, value in fields.items() if value is not None}
    if not changes:
        raise ServiceError("TASK_422_INVALID_INPUT")
    result = await TaskService.updateTask(taskId, changes, userId=user.username)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result, message="updated")


@router.post("/{taskId}/delete", responses=apiResponses(401, 404, 415, 422, 503))
async def deleteTask(
    taskId: int, response: Response, user=Depends(getCurrentUser),
    emptyBody: None = Depends(requireEmptyRequest),
):
    """설명: 자기 업무 삭제. 본문이 있으면 415, 자기 업무가 아니면 TASK_404_NOT_FOUND. 갱신일: 2026-12-25"""
    requireTaskId(taskId)
    result = await TaskService.deleteTask(taskId, userId=user.username)
    response.headers["Cache-Control"] = "no-store"
    return successResponse(result=result, message="deleted")
