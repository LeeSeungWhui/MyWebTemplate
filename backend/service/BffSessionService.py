"""
파일명: backend/service/BffSessionService.py
작성자: LSH
갱신일: 2026-12-25
설명: Web 세션의 발급·회전·폐기. DB에는 SID 태그와 암호화한 JWT 쌍만 저장
"""

import base64
import hashlib
import hmac
import json
import os
import secrets
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from lib import Database as DB
from lib.Auth import AuthConfig, JWTError, createAccessToken, decodeAuthToken
from lib.Database import DatabaseManager
from lib.RefreshGraceStore import RefreshGraceStore
from lib.RequestTrust import KID_PATTERN, decodeHopKey
from lib.RuntimeState import RuntimeStateConfigurationError, requireRuntimeStateConfiguration
from lib.ServiceError import ServiceError
from lib.Transaction import transaction

REMEMBER_LIFETIME = timedelta(days=7)
SESSION_LIFETIME = timedelta(hours=8)
ACCESS_ROTATE_WINDOW_SEC = 30
BFF_FAMILY_CLAIM = "bffFamilyId"


@dataclass(frozen=True)
class SessionKeys:
    """설명: 프로세스 안에만 두는 세션 키. JWT 서명 키와 달라야 한다. 갱신일: 2026-12-25"""

    tagKey: bytes = field(repr=False)
    keyId: str
    cipher: AESGCM = field(repr=False)

    @classmethod
    def fromEnvironment(cls, jwtSecret: str) -> "SessionKeys":
        """설명: DB에 연결하기 전에 태그 키와 AES-256-GCM 키를 검사. 잘못된 설정은 이름만 담아 거부. 갱신일: 2026-12-25"""
        tagKey = requireRuntimeStateConfiguration()
        keyId = os.getenv("MYWEB_SESSION_AEAD_KID", "")
        if not KID_PATTERN.fullmatch(keyId):
            raise RuntimeStateConfigurationError("invalid MYWEB_SESSION_AEAD_KID")
        encodedKey = os.getenv("MYWEB_SESSION_AEAD_KEY", "")
        key = decodeHopKey(encodedKey)
        if key is None or len(key) != 32:
            raise RuntimeStateConfigurationError("MYWEB_SESSION_AEAD_KEY requires 32 unpadded base64url bytes")
        if key == jwtSecret.encode() or encodedKey == jwtSecret:
            raise RuntimeStateConfigurationError("MYWEB_SESSION_AEAD_KEY must differ from the JWT signing key")
        return cls(tagKey, keyId, AESGCM(key))

    def sessionId(self, sid: str) -> str:
        """설명: SID 원문을 저장하지 않고 조회할 수 있는 HMAC 태그. 갱신일: 2026-12-25"""
        return hmac.digest(self.tagKey, b"bff-session\0" + sid.encode("ascii"), "sha256").hex()


def sessionAad(sessionId: str, userId: str, familyId: str, generationCnt: int) -> bytes:
    """설명: 암호문을 행·계정·계열·세대에 묶는 AAD. 형식을 바꾸면 기존 세션을 열 수 없다. 갱신일: 2026-12-25"""
    return json.dumps(("bff-session-v1", sessionId, userId, familyId, generationCnt), separators=(",", ":")).encode()


@dataclass(frozen=True)
class SessionTokens:
    """설명: 복호화한 토큰 쌍. 현재 요청 안에서만 쓰고 로그에 남기지 않는다. 갱신일: 2026-12-25"""

    accessToken: str = field(repr=False)
    refreshToken: str = field(repr=False)

    @classmethod
    def issue(
        cls, userId: str, familyId: str, authVersion: int, remember: bool, nowSec: int, absoluteExpireSec: int,
    ) -> "SessionTokens":
        """설명: 짧은 액세스 토큰과, 세션 절대 만료를 넘지 않는 계열 리프레시 토큰을 발급. 갱신일: 2026-12-25"""
        claims = {"sub": userId, "authVersion": authVersion, "remember": remember}
        access = createAccessToken(claims, expireMinutes=min(5, AuthConfig.accessTokenExpireMinutes), issuedAtSec=nowSec)
        lifetime = REMEMBER_LIFETIME if remember else SESSION_LIFETIME
        refresh = createAccessToken(
            {**claims, BFF_FAMILY_CLAIM: familyId}, tokenType="refresh",
            expireMinutes=int(lifetime.total_seconds()) // 60, issuedAtSec=nowSec, notAfterSec=absoluteExpireSec,
        )
        return cls(access.accessToken, refresh.accessToken)


async def recordRevocation(
    db: DatabaseManager, scopeCd: str, targetId: str, userId: str, reasonCd: str, expireDt: datetime,
) -> None:
    """설명: 폐기 기록을 추가하거나 만료를 연장. 호출자가 연 트랜잭션 안에서만 사용. 갱신일: 2026-12-25"""
    await db.executeQuery("bffSession.recordRevocation", {
        "scopeCd": scopeCd, "targetId": targetId, "userId": userId, "reasonCd": reasonCd, "expireDt": expireDt,
    })


async def revokeUserSessions(db: DatabaseManager, userId: str, reasonCd: str) -> None:
    """설명: 계정의 Web 세션을 모두 폐기. 사용자 행을 잠그고 인증 버전을 올린 트랜잭션 안에서만 사용. 갱신일: 2026-12-25"""
    await db.executeQuery("bffSession.deleteUserSessions", {"userId": userId})
    targetId = hashlib.sha256(userId.encode()).hexdigest()
    await recordRevocation(db, "USER", targetId, userId, reasonCd, datetime.now(timezone.utc) + REMEMBER_LIFETIME)


async def databaseNow(db: DatabaseManager) -> datetime:
    """설명: DB 시각. 잠금을 기다린 뒤의 만료 판정도 이 시각을 쓴다. 갱신일: 2026-12-25"""
    row = await db.fetchOneQuery("runtimeState.now")
    if row is None:
        raise ServiceError("DB_503_NOT_READY")
    return row["nowDt"]


async def refreshWasRevoked(db: DatabaseManager, tokenJti: str, nowDt: datetime) -> bool:
    """설명: 이미 소비한 리프레시 토큰인지 폐기 원장에서 확인. App 재시도 유예와는 별개. 갱신일: 2026-12-25"""
    return await db.fetchOneQuery("bffSession.readRevocation", {
        "scopeCd": "REFRESH_JTI", "targetId": tokenJti, "nowDt": nowDt,
    }) is not None


async def revokeFamily(db: DatabaseManager, userId: str, familyId: str, nowDt: datetime) -> None:
    """설명: 재사용이 드러난 계열만 폐기. 사용자 행을 잠근 트랜잭션 안에서만 사용. 갱신일: 2026-12-25"""
    await db.executeQuery("bffSession.deleteFamilySessions", {"familyId": familyId, "userId": userId})
    await recordRevocation(db, "FAMILY", familyId, userId, "REFRESH_REUSED", nowDt + REMEMBER_LIFETIME)


@transaction()
async def rejectBffRefresh(claims: dict[str, Any]) -> None:
    """
    설명: App 경로로 들어온 Web 토큰의 재사용을 확인해 계열을 폐기
    처리 규칙: 거절 오류는 던지지 않는다. 폐기를 커밋한 뒤 호출자가 401로 응답
    갱신일: 2026-12-25
    """
    db = DB.requireManager()
    userId, familyId = claims["sub"], claims[BFF_FAMILY_CLAIM]
    user = await db.fetchOneQuery("bffSession.lockUser", {"userId": userId})
    if user is None or user["authVersionCnt"] != claims["authVersion"]:
        return
    nowDt = await databaseNow(db)
    if await refreshWasRevoked(db, claims["jti"], nowDt):
        await revokeFamily(db, userId, familyId, nowDt)


def idleExpiry(nowDt: datetime, expireDt: datetime, remember: bool) -> datetime:
    """설명: 유휴 만료를 늘리되 절대 만료는 넘지 않음. 갱신일: 2026-12-25"""
    return min(expireDt, nowDt + (timedelta(days=1) if remember else timedelta(minutes=30)))


class BffSessionService:
    """설명: 로그인·회전·폐기가 모두 사용자 행을 먼저, 세션 행을 나중에 잠가 교착을 피함. 갱신일: 2026-12-25"""

    def __init__(self, keys: SessionKeys) -> None:
        self.keys = keys

    def sealTokens(self, tokens: SessionTokens, sessionId: str, userId: str, familyId: str, generationCnt: int) -> str:
        """설명: 토큰 쌍을 새 nonce와 행 고유 AAD로 암호화. 갱신일: 2026-12-25"""
        nonce = secrets.token_bytes(12)
        ciphertext = self.keys.cipher.encrypt(
            nonce, json.dumps(asdict(tokens), separators=(",", ":")).encode(),
            sessionAad(sessionId, userId, familyId, generationCnt),
        )
        return base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")

    def openTokens(self, row: dict[str, Any]) -> SessionTokens | None:
        """설명: 저장된 토큰 쌍을 복호화. 키가 다르거나 손상됐으면 None. 갱신일: 2026-12-25"""
        if row["aeadKeyId"] != self.keys.keyId:
            return None
        try:
            combined = base64.b64decode(row["ciphertextTxt"], altchars=b"-_", validate=True)
            cleartext = self.keys.cipher.decrypt(
                combined[:12], combined[12:],
                sessionAad(row["sessionId"], row["userId"], row["familyId"], row["generationCnt"]),
            )
            return SessionTokens(**json.loads(cleartext))
        except (InvalidTag, TypeError, ValueError):
            return None

    async def pruneExpired(self, db: DatabaseManager, nowDt: datetime) -> None:
        """설명: 잠기지 않은 만료 세션과 폐기 기록을 정해진 양만큼 정리. 갱신일: 2026-12-25"""
        await db.executeQuery("bffSession.pruneSessions", {"nowDt": nowDt})
        await db.executeQuery("bffSession.pruneRevocations", {"nowDt": nowDt})

    async def revokeSession(self, db: DatabaseManager, row: dict[str, Any], reasonCd: str) -> None:
        """설명: 암호문을 열 수 없어도 세션 하나를 폐기. 갱신일: 2026-12-25"""
        await recordRevocation(db, "SESSION", row["sessionId"], row["userId"], reasonCd, row["expireDt"])
        await db.executeQuery("bffSession.deleteSession", {"sessionId": row["sessionId"]})

    async def create(self, userId: str, authVersion: int, remember: bool) -> tuple[str, int] | None:
        """설명: 만료 행을 먼저 따로 정리한 뒤 새 세션을 발급. 갱신일: 2026-12-25"""
        db = DB.requireManager()
        await self.pruneExpired(db, await databaseNow(db))
        return await self.insertSession(userId, authVersion, remember)

    @transaction()
    async def insertSession(self, userId: str, authVersion: int, remember: bool) -> tuple[str, int] | None:
        """설명: 잠근 계정의 인증 버전이 로그인 때와 같을 때만 세션 행을 저장. 다르면 None. 갱신일: 2026-12-25"""
        db = DB.requireManager()
        user = await db.fetchOneQuery("bffSession.lockUser", {"userId": userId})
        if user is None or user["authVersionCnt"] != authVersion:
            return None
        nowDt = await databaseNow(db)
        lifetime = REMEMBER_LIFETIME if remember else SESSION_LIFETIME
        expireDt = nowDt + lifetime
        sid, familyId = secrets.token_urlsafe(32), secrets.token_hex(32)
        sessionId = self.keys.sessionId(sid)
        tokens = SessionTokens.issue(userId, familyId, authVersion, remember, int(nowDt.timestamp()), int(expireDt.timestamp()))
        await db.executeQuery("bffSession.insertSession", {
            "sessionId": sessionId, "userId": userId, "familyId": familyId, "generationCnt": 0,
            "ciphertextTxt": self.sealTokens(tokens, sessionId, userId, familyId, 0), "aeadKeyId": self.keys.keyId,
            "idleExpireDt": idleExpiry(nowDt, expireDt, remember), "expireDt": expireDt,
        })
        return sid, int(lifetime.total_seconds())

    async def lockSession(self, db: DatabaseManager, sid: str) -> tuple[dict[str, Any], int] | None:
        """설명: 사용자 행을 잠근 뒤 세션 행을 잠금. 순서를 바꾸면 전체 폐기와 교착한다. 갱신일: 2026-12-25"""
        params = {"sessionId": self.keys.sessionId(sid)}
        user = await db.fetchOneQuery("bffSession.lockSessionUser", params)
        if user is None:
            return None
        row = await db.fetchOneQuery("bffSession.lockSession", params)
        if row is None or row["userId"] != user["userId"]:
            return None
        return row, user["authVersionCnt"]

    def readRefreshClaims(self, row: dict[str, Any], tokens: SessionTokens | None) -> dict[str, Any] | None:
        """설명: 리프레시 토큰을 검사하고 세션 행의 계정·계열과 맞는지 확인. 맞지 않으면 None. 갱신일: 2026-12-25"""
        if tokens is None:
            return None
        try:
            claims = decodeAuthToken(tokens.refreshToken, expectedTokenType="refresh")
        except JWTError:
            return None
        if claims["sub"] != row["userId"] or claims.get(BFF_FAMILY_CLAIM) != row["familyId"]:
            return None
        return claims

    async def retireRefresh(self, db: DatabaseManager, claims: dict[str, Any], reasonCd: str) -> None:
        """설명: 리프레시 토큰의 소비를 폐기 원장에 남김. 갱신일: 2026-12-25"""
        await recordRevocation(
            db, "REFRESH_JTI", claims["jti"], claims["sub"], reasonCd,
            datetime.fromtimestamp(claims["exp"], timezone.utc),
        )
        # Web 회전에는 재시도 유예가 없다. 동시에 온 요청은 새 행을 그대로 쓴다.
        await RefreshGraceStore(db).discard(claims["jti"])

    @transaction()
    async def authorize(self, sid: str) -> tuple[str, int] | None:
        """
        설명: 현재 액세스 토큰을 반환. 곧 만료되면 행 잠금 아래에서 한 번만 회전
        처리 규칙: 거절은 None으로 반환해 폐기 기록과 만료 삭제를 커밋한다. 예외로 던지면 함께 롤백된다
        갱신일: 2026-12-25
        """
        db = DB.requireManager()
        locked = await self.lockSession(db, sid)
        if locked is None:
            return None
        row, authVersion = locked
        nowDt = await databaseNow(db)
        nowSec = int(nowDt.timestamp())
        absoluteExpireSec = int(row["expireDt"].timestamp())
        sessionId, userId, familyId = row["sessionId"], row["userId"], row["familyId"]
        if row["idleExpireDt"] <= nowDt or absoluteExpireSec <= nowSec:
            await db.executeQuery("bffSession.deleteSession", {"sessionId": sessionId})
            return None
        tokens = self.openTokens(row)
        if tokens is None:
            await self.revokeSession(db, row, "SESSION_UNREADABLE")
            return None
        claims = self.readRefreshClaims(row, tokens)
        if claims is None or claims["authVersion"] != authVersion:
            return None
        if await refreshWasRevoked(db, claims["jti"], nowDt):
            await revokeFamily(db, userId, familyId, nowDt)
            return None
        remember = claims["remember"]
        params = {
            "sessionId": sessionId, "updateDt": nowDt,
            "idleExpireDt": idleExpiry(nowDt, row["expireDt"], remember),
        }
        try:
            accessExpireSec = decodeAuthToken(tokens.accessToken, expectedTokenType="access")["exp"]
        except JWTError:
            accessExpireSec = nowSec
        if accessExpireSec - nowSec <= ACCESS_ROTATE_WINDOW_SEC:
            await self.retireRefresh(db, claims, "ROTATED")
            tokens = SessionTokens.issue(userId, familyId, authVersion, remember, nowSec, absoluteExpireSec)
            generationCnt = row["generationCnt"] + 1
            updated = await db.fetchOneQuery("bffSession.rotateSession", {
                **params, "expectedGenerationCnt": row["generationCnt"], "generationCnt": generationCnt,
                "ciphertextTxt": self.sealTokens(tokens, sessionId, userId, familyId, generationCnt),
                "aeadKeyId": self.keys.keyId,
            })
            if updated is None:
                raise ServiceError("DB_503_NOT_READY")
            accessExpireSec = decodeAuthToken(tokens.accessToken, expectedTokenType="access")["exp"]
            await self.pruneExpired(db, nowDt)
        else:
            await db.executeQuery("bffSession.touchSession", params)
        return tokens.accessToken, accessExpireSec - nowSec

    @transaction()
    async def logout(self, sid: str) -> None:
        """설명: 세션을 지우고 폐기 기록을 같은 트랜잭션에 남김. 이미 끝난 세션이면 아무 일도 하지 않는다. 갱신일: 2026-12-25"""
        db = DB.requireManager()
        locked = await self.lockSession(db, sid)
        if locked is None:
            return
        row, _ = locked
        claims = self.readRefreshClaims(row, self.openTokens(row))
        if claims is not None:
            await self.retireRefresh(db, claims, "LOGOUT")
        await self.revokeSession(db, row, "LOGOUT")
        await self.pruneExpired(db, await databaseNow(db))

    @transaction()
    async def revokeAll(self, sid: str) -> bool:
        """설명: 살아 있는 세션을 근거로 계정의 모든 세션과 발급된 토큰을 폐기. 근거가 없으면 False. 갱신일: 2026-12-25"""
        db = DB.requireManager()
        locked = await self.lockSession(db, sid)
        if locked is None:
            return False
        row, authVersion = locked
        nowDt = await databaseNow(db)
        if min(row["idleExpireDt"], row["expireDt"]) <= nowDt:
            return False
        tokens = self.openTokens(row)
        if tokens is not None:
            claims = self.readRefreshClaims(row, tokens)
            if claims is None or claims["authVersion"] != authVersion:
                return False
            if await refreshWasRevoked(db, claims["jti"], nowDt):
                await revokeFamily(db, row["userId"], row["familyId"], nowDt)
                return False
        await db.executeQuery("bffSession.incrementUserAuthVersion", {"userId": row["userId"]})
        await revokeUserSessions(db, row["userId"], "REVOKE_ALL")
        await self.pruneExpired(db, nowDt)
        return True
