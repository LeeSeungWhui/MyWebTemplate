"""Health, readiness and transaction demonstration results."""

from typing import Literal

from pydantic import BaseModel

from dto.Common import ErrorEnvelope, SuccessResponse


class HealthzResult(BaseModel):
    ok: Literal[True]
    version: str
    gitSha: str
    startedAt: str
    uptimeSeconds: int


class ReadyzResult(BaseModel):
    ok: bool
    db: Literal["up", "down", "skipped"] | None = None
    dbTimeoutMs: int | None = None
    dbTargets: list[str] | None = None
    dbLatencyMs: int | None = None


class HealthzResponse(SuccessResponse[HealthzResult]):
    pass


class ReadyzResponse(SuccessResponse[ReadyzResult]):
    pass


class ReadyzErrorResponse(ErrorEnvelope):
    result: ReadyzResult


class TransactionInsertResult(BaseModel):
    inserted: str


class TransactionUniqueResult(BaseModel):
    ok: Literal[True]
