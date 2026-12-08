"""Sample CRUD, form and administration contracts."""

from typing import Literal

from dto.Common import CountedResponse, JsonPayload, PageQuery
from dto.Dashboard import DashboardStatsItem, WorkStatus


SampleAdminRole = Literal["admin", "editor", "user"]
SampleAdminStatus = Literal["active", "inactive"]


class SampleTaskListQuery(PageQuery):
    q: str | None = None
    status: str | None = None
    fromDate: str | None = None
    toDate: str | None = None


class SampleTaskWriteFields(JsonPayload):
    description: str | None = None
    owner: str | None = None
    amount: int | float | None = None
    attachmentName: str | None = None


class SampleTaskPatchRequest(SampleTaskWriteFields):
    title: str | None = None
    status: str | None = None


class SampleTaskWriteRequest(SampleTaskWriteFields):
    title: str
    status: str


class SampleTaskItem(JsonPayload):
    id: int
    title: str
    status: WorkStatus
    description: str
    owner: str
    amount: int | float
    attachmentName: str
    createdAt: str | None


class SampleOverviewResult(JsonPayload):
    taskCount: int
    adminUserCount: int
    formSubmissionCount: int


class SampleDashboardTrendItem(JsonPayload):
    label: str
    count: int
    amount: int | float


class SampleDashboardResult(JsonPayload):
    statusSummaryList: list[DashboardStatsItem]
    trendList: list[SampleDashboardTrendItem]
    recentList: list[SampleTaskItem]


class SampleAdminUserListMeta(JsonPayload):
    page: int
    size: int
    totalCount: int


class SampleTaskListMeta(SampleAdminUserListMeta):
    q: str
    status: str
    fromDate: str
    toDate: str


class SampleTaskListResult(JsonPayload):
    sampleTaskList: list[SampleTaskItem]
    listMetaObj: SampleTaskListMeta


class SampleTaskListResponse(CountedResponse[SampleTaskListResult]):
    pass


class SampleTaskDeleteResult(JsonPayload):
    id: int


class SampleFormSubmitRequest(JsonPayload):
    name: str
    email: str
    phone: str
    category: str
    startDate: str
    endDate: str
    budgetRange: str
    requirement: str | None = None
    selectedFeatures: list[str] | None = None
    referenceUrl: str | None = None
    attachmentName: str | None = None


class SampleFormSubmissionSummary(JsonPayload):
    id: int
    category: str
    selectedFeatures: list[str]
    createdAt: str | None


class SampleFormSubmissionItem(SampleFormSubmissionSummary):
    name: str
    email: str
    phone: str
    startDate: str
    endDate: str
    budgetRange: str
    requirement: str
    referenceUrl: str
    attachmentName: str


class SampleFormMetaResult(JsonPayload):
    categoryCodeList: list[str]
    featureCodeList: list[str]
    submissionCount: int
    latestSubmission: SampleFormSubmissionSummary | None


class SampleAdminUserWriteFields(JsonPayload):
    notifyEmail: bool | None = None
    notifySms: bool | None = None
    notifyPush: bool | None = None
    profileImageUrl: str | None = None


class SampleAdminUserPatchRequest(SampleAdminUserWriteFields):
    name: str | None = None
    role: str | None = None
    status: str | None = None


class SampleAdminUserWriteRequest(SampleAdminUserWriteFields):
    name: str
    email: str
    role: str
    status: str


class SampleAdminUserItem(JsonPayload):
    id: int
    name: str
    email: str
    role: SampleAdminRole
    status: SampleAdminStatus
    notifyEmail: bool
    notifySms: bool
    notifyPush: bool
    profileImageUrl: str
    createdAt: str | None


class SampleAdminUserListResult(JsonPayload):
    sampleAdminUserList: list[SampleAdminUserItem]
    listMetaObj: SampleAdminUserListMeta


class SampleAdminUserListResponse(CountedResponse[SampleAdminUserListResult]):
    pass


class SampleAdminSettingsUpdateRequest(JsonPayload):
    siteName: str
    adminEmail: str
    sessionTimeout: int
    maxUploadMb: int
    maintenanceMode: bool | None = None


class SamplePublicSystemSetting(JsonPayload):
    siteName: str
    maintenanceMode: bool
    sessionTimeout: int
    maxUploadMb: int


class SampleAdminSystemSetting(SamplePublicSystemSetting):
    adminEmail: str


class SampleAdminRolePermissions(JsonPayload):
    manageUser: bool
    editContent: bool
    changeSetting: bool
    viewLog: bool
    deleteData: bool


class SampleSettingsResult[T](JsonPayload):
    systemSetting: T
    rolePermissionMap: dict[str, SampleAdminRolePermissions]


class SamplePublicSettingsResult(SampleSettingsResult[SamplePublicSystemSetting]):
    pass


class SampleAdminSettingsResult(SampleSettingsResult[SampleAdminSystemSetting]):
    pass
