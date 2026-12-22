"""Dashboard write inputs, normalized task values and list metadata."""

from typing import Literal

from dto.Common import CountedResponse, JsonPayload, PageQuery, SuccessResponse


WorkStatus = Literal["ready", "pending", "running", "done", "failed"]
DashboardSort = Literal["reg_dt_desc", "reg_dt_asc", "amt_desc", "amt_asc", "data_nm_desc", "data_nm_asc"]


class DashboardListQuery(PageQuery):
    q: str | None = None
    statCd: str | None = None
    sort: str | None = None


class DashboardWriteFields(JsonPayload):
    dataDesc: str | None = None
    amt: int | float | None = None
    tagJson: str | list[str] | None = None


class DashboardPatchRequest(DashboardWriteFields):
    dataNm: str | None = None
    statCd: str | None = None


class DashboardWriteRequest(DashboardWriteFields):
    dataNm: str
    statCd: str


class DashboardItem(JsonPayload):
    dataNo: int
    dataNm: str
    dataDesc: str
    statCd: WorkStatus
    amt: int | float
    tagJson: str | list[str]
    regDt: str | None


class DashboardListMeta(JsonPayload):
    page: int
    size: int
    sort: DashboardSort
    q: str
    statCd: str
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


class DashboardStatusSummaryItem(JsonPayload):
    statCd: WorkStatus
    count: int
    amountSum: int | float


class DashboardStatsResult(JsonPayload):
    totalCount: int
    totalAmount: int | float
    statusSummaryList: list[DashboardStatusSummaryItem]


class DashboardDeleteResult(JsonPayload):
    dataNo: int


class DashboardItemResponse(SuccessResponse[DashboardItem]):
    pass


class DashboardStatsResponse(SuccessResponse[DashboardStatsResult]):
    pass


class DashboardDeleteResponse(SuccessResponse[DashboardDeleteResult]):
    pass
