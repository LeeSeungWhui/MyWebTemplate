"""Dashboard write inputs, normalized task values and list metadata."""

from typing import Literal

from dto.Common import CountedResponse, JsonPayload, PageQuery, SuccessResponse


WorkStatus = Literal["ready", "pending", "running", "done", "failed"]
DashboardSort = Literal["reg_dt_desc", "reg_dt_asc", "amt_desc", "amt_asc", "title_desc", "title_asc"]


class DashboardListQuery(PageQuery):
    q: str | None = None
    status: str | None = None
    sort: str | None = None


class DashboardWriteFields(JsonPayload):
    description: str | None = None
    amount: int | float | None = None
    tags: str | list[str] | None = None


class DashboardPatchRequest(DashboardWriteFields):
    title: str | None = None
    status: str | None = None


class DashboardWriteRequest(DashboardWriteFields):
    title: str
    status: str


class DashboardItem(JsonPayload):
    id: int
    title: str
    description: str
    status: WorkStatus
    amount: int | float
    tags: str | list[str]
    createdAt: str | None


class DashboardListMeta(JsonPayload):
    page: int
    size: int
    sort: DashboardSort
    q: str
    status: str
    totalCount: int


class DashboardListResult(JsonPayload):
    dataTemplateList: list[DashboardItem]
    listMetaObj: DashboardListMeta


class DashboardListResponse(CountedResponse[DashboardListResult]):
    pass


class DashboardStatsItem(JsonPayload):
    status: WorkStatus
    count: int
    amountSum: int | float


class DashboardStatsResult(JsonPayload):
    totalCount: int
    totalAmount: int | float
    statusSummaryList: list[DashboardStatsItem]


class DashboardDeleteResult(JsonPayload):
    id: int


class DashboardItemResponse(SuccessResponse[DashboardItem]):
    pass


class DashboardStatsResponse(SuccessResponse[DashboardStatsResult]):
    pass


class DashboardDeleteResponse(SuccessResponse[DashboardDeleteResult]):
    pass
