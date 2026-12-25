"""
파일명: backend/lib/RefreshGraceStore.py
작성자: LSH
갱신일: 2026-12-25
설명: App 리프레시 재시도 유예. 토큰 원문이 아니라 같은 토큰 쌍을 다시 만들 정보만 저장
"""

import uuid
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone

from lib.Auth import AuthConfig
from lib.Database import DatabaseManager

MAX_REFRESH_GRACE_MS = 30_000
MAX_REFRESH_GRACE_ENTRIES = 5_000


@dataclass(frozen=True)
class RefreshReplay:
    """설명: 이미 발급한 토큰 쌍을 다시 만드는 데 필요한 비밀이 아닌 값. 갱신일: 2026-12-25"""

    accessJtiId: str
    refreshJtiId: str
    issueDt: datetime
    accessMinCnt: int
    refreshMinCnt: int

    @classmethod
    def create(cls, nowDt: datetime) -> "RefreshReplay":
        """설명: 동시에 온 재시도가 함께 쓸 토큰 식별자와 수명을 한 번 정함. 갱신일: 2026-12-25"""
        return cls(
            uuid.uuid4().hex, uuid.uuid4().hex, nowDt.astimezone(timezone.utc).replace(microsecond=0),
            AuthConfig.accessTokenExpireMinutes, AuthConfig.refreshTokenExpireMinutes,
        )


@dataclass(frozen=True)
class RefreshGraceStore:
    """설명: 유예 기록과 토큰 상태를 호출자의 트랜잭션 하나에서 변경. 갱신일: 2026-12-25"""

    db: DatabaseManager

    async def read(self, tokenJtiId: str, nowDt: datetime) -> RefreshReplay | None:
        """설명: 유예 시간 안에 있는 재발급 정보. 없으면 None. 갱신일: 2026-12-25"""
        row = await self.db.fetchOneQuery("runtimeState.readRefreshGrace", {"tokenJtiId": tokenJtiId, "nowDt": nowDt})
        return RefreshReplay(**row) if row is not None else None

    async def save(self, tokenJtiId: str, replay: RefreshReplay, nowDt: datetime, tokenExpireDt: datetime) -> None:
        """설명: 워커 전체의 개수 상한을 잠근 상태로 만료분을 정리하고 저장. 갱신일: 2026-12-25"""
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
        """설명: 폐기하거나 교체한 토큰의 재시도를 막음. 갱신일: 2026-12-25"""
        await self.db.executeQuery("runtimeState.deleteRefreshGrace", {"tokenJtiId": tokenJtiId})
