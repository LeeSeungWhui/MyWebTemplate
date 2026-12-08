"""Retain bounded refresh replay metadata, never serialized bearer credentials."""

import uuid
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone

from lib.Auth import AuthConfig
from lib.Database import DatabaseManager

MAX_REFRESH_GRACE_MS = 30_000
MAX_REFRESH_GRACE_ENTRIES = 5_000


@dataclass(frozen=True)
class RefreshReplay:
    """The non-credential fields needed to reproduce an already issued JWT pair."""

    accessJtiId: str
    refreshJtiId: str
    issueDt: datetime
    accessMinCnt: int
    refreshMinCnt: int

    @classmethod
    def create(cls, nowDt: datetime) -> "RefreshReplay":
        """Allocate JWT identity and lifetime once for all concurrent replays."""
        return cls(
            uuid.uuid4().hex, uuid.uuid4().hex, nowDt.astimezone(timezone.utc).replace(microsecond=0),
            AuthConfig.accessTokenExpireMinutes, AuthConfig.refreshTokenExpireMinutes,
        )


@dataclass(frozen=True)
class RefreshGraceStore:
    """Use the caller's PostgreSQL transaction for grace and token-state changes."""

    db: DatabaseManager

    async def read(self, tokenJtiId: str, nowDt: datetime) -> RefreshReplay | None:
        """Read only a live retry descriptor while the original refresh token is valid."""
        row = await self.db.fetchOneQuery("runtimeState.readRefreshGrace", {"tokenJtiId": tokenJtiId, "nowDt": nowDt})
        return RefreshReplay(**row) if row is not None else None

    async def save(self, tokenJtiId: str, replay: RefreshReplay, nowDt: datetime, tokenExpireDt: datetime) -> None:
        """Expire and trim descriptors under a transaction-scoped cross-worker cap lock."""
        grace = timedelta(milliseconds=min(AuthConfig.refreshGraceMs, MAX_REFRESH_GRACE_MS))
        expireDt = min(tokenExpireDt, nowDt + grace)
        if expireDt <= nowDt:
            return
        await self.db.fetchOneQuery("runtimeState.lockRefreshGraceCapacity")
        await self.db.executeQuery("runtimeState.pruneRefreshGrace", {"nowDt": nowDt})
        await self.db.executeQuery(
            "runtimeState.insertRefreshGrace", {"tokenJtiId": tokenJtiId, "expireDt": expireDt, **asdict(replay)},
        )
        await self.db.executeQuery("runtimeState.trimRefreshGrace", {"maxEntryCnt": MAX_REFRESH_GRACE_ENTRIES})

    async def discard(self, tokenJtiId: str) -> None:
        """Remove replay capability when a credential is revoked or retired."""
        await self.db.executeQuery("runtimeState.deleteRefreshGrace", {"tokenJtiId": tokenJtiId})
