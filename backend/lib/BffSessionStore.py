"""Persist only an opaque SID tag and an authenticated, encrypted JWT pair."""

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

from lib.Auth import AuthConfig, JWTError, createAccessToken, decodeAuthToken
from lib.Database import DatabaseManager
from lib.RefreshGraceCache import RefreshGraceStore
from lib.RequestTrust import KID_PATTERN, decodeHopKey
from lib.RuntimeState import RuntimeStateConfigurationError, requireRuntimeStateConfiguration
from lib.ServiceError import ServiceError

REMEMBER_LIFETIME = timedelta(days=7)
SESSION_LIFETIME = timedelta(hours=8)
ACCESS_ROTATE_WINDOW_SEC = 30
BFF_FAMILY_CLAIM = "bffFamilyId"


@dataclass(frozen=True)
class SessionKeys:
    """Process-local key material, separate from the JWT signing key."""

    tagKey: bytes = field(repr=False)
    keyId: str
    cipher: AESGCM = field(repr=False)

    @classmethod
    def fromEnvironment(cls, dialect: str, jwtSecret: str) -> "SessionKeys":
        """Validate canonical AES-256-GCM configuration before connecting to PostgreSQL."""
        tagKey = requireRuntimeStateConfiguration(dialect)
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
        """Compute the storage lookup tag without persisting the credential."""
        return hmac.digest(self.tagKey, b"bff-session\0" + sid.encode("ascii"), "sha256").hex()


def sessionAad(sessionId: str, userId: str, familyId: str, generationCnt: int) -> bytes:
    """Bind ciphertext to a row, account, family and generation without ambiguity."""
    return json.dumps(("bff-session-v1", sessionId, userId, familyId, generationCnt), separators=(",", ":")).encode()


@dataclass(frozen=True)
class SessionTokens:
    """Decrypted tokens are confined to the current request and never logged."""

    accessToken: str = field(repr=False)
    refreshToken: str = field(repr=False)

    @classmethod
    def issue(
        cls, userId: str, familyId: str, authVersion: int, remember: bool, nowSec: int, absoluteExpireSec: int,
    ) -> "SessionTokens":
        """Issue a short access token and a family refresh bounded by the session deadline."""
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
    """Write or extend an existing revocation inside the owning transaction."""
    await db.executeQuery("bffSession.recordRevocation", {
        "scopeCd": scopeCd, "targetId": targetId, "userId": userId, "reasonCd": reasonCd, "expireDt": expireDt,
    })


async def revokeUserSessions(db: DatabaseManager, userId: str, reasonCd: str) -> None:
    """With the user row locked and auth version incremented, invalidate all Web sessions."""
    await db.executeQuery("bffSession.deleteUserSessions", {"userId": userId})
    targetId = hashlib.sha256(userId.encode()).hexdigest()
    await recordRevocation(db, "USER", targetId, userId, reasonCd, datetime.now(timezone.utc) + REMEMBER_LIFETIME)


async def databaseNow(db: DatabaseManager) -> datetime:
    """Use the database clock, including after a contended row lock."""
    row = await db.fetchOneQuery("runtimeState.now")
    if row is None:
        raise ServiceError("AUTH_503_DB_NOT_READY")
    return row["nowDt"]


async def refreshWasRevoked(db: DatabaseManager, tokenJti: str, nowDt: datetime) -> bool:
    """Read the durable consumption ledger, not the App retry cache."""
    return await db.fetchOneQuery("bffSession.readRevocation", {
        "scopeCd": "REFRESH_JTI", "targetId": tokenJti, "nowDt": nowDt,
    }) is not None


async def revokeFamily(db: DatabaseManager, userId: str, familyId: str, nowDt: datetime) -> None:
    """Invalidate precisely the compromised family under its owning user lock."""
    await db.executeQuery("bffSession.deleteFamilySessions", {"familyId": familyId, "userId": userId})
    await recordRevocation(db, "FAMILY", familyId, userId, "REFRESH_REUSED", nowDt + REMEMBER_LIFETIME)


async def rejectBffRefresh(db: DatabaseManager, claims: dict[str, Any]) -> None:
    """Never issue App credentials from a Web token; invalidate its family on known reuse."""
    userId, familyId = claims["sub"], claims[BFF_FAMILY_CLAIM]
    async with db.transaction():
        user = await db.fetchOneQuery("bffSession.lockUser", {"userId": userId})
        if user is None or user["authVersion"] != claims["authVersion"]:
            return
        nowDt = await databaseNow(db)
        if await refreshWasRevoked(db, claims["jti"], nowDt):
            await revokeFamily(db, userId, familyId, nowDt)


def idleExpiry(nowDt: datetime, expireDt: datetime, remember: bool) -> datetime:
    """Extend idle validity without extending the absolute deadline."""
    return min(expireDt, nowDt + (timedelta(days=1) if remember else timedelta(minutes=30)))


class BffSessionStore:
    """Use the same user-before-session lock order for login, rotation and revocation."""

    def __init__(self, db: DatabaseManager, keys: SessionKeys, *, graceStore: RefreshGraceStore):
        self.db = db
        self.keys = keys
        self.graceStore = graceStore

    def _seal(self, tokens: SessionTokens, sessionId: str, userId: str, familyId: str, generationCnt: int) -> str:
        nonce = secrets.token_bytes(12)
        ciphertext = self.keys.cipher.encrypt(
            nonce, json.dumps(asdict(tokens), separators=(",", ":")).encode(),
            sessionAad(sessionId, userId, familyId, generationCnt),
        )
        return base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")

    def _open(self, row: dict[str, Any]) -> SessionTokens | None:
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

    async def _pruneExpired(self, nowDt: datetime) -> None:
        """Drain bounded, unlocked batches of expired sessions and ledger rows."""
        await self.db.executeQuery("bffSession.pruneSessions", {"nowDt": nowDt})
        await self.db.executeQuery("bffSession.pruneRevocations", {"nowDt": nowDt})

    async def _revokeSession(self, row: dict[str, Any], reasonCd: str) -> None:
        """Revoke a SID without depending on its ciphertext."""
        await recordRevocation(self.db, "SESSION", row["sessionId"], row["userId"], reasonCd, row["expireDt"])
        await self.db.executeQuery("bffSession.deleteSession", {"sessionId": row["sessionId"]})

    async def create(self, userId: str, authVersion: int, remember: bool) -> tuple[str, int] | None:
        """Issue a fresh session only if credentials still match the locked account version."""
        await self._pruneExpired(await databaseNow(self.db))
        async with self.db.transaction():
            user = await self.db.fetchOneQuery("bffSession.lockUser", {"userId": userId})
            if user is None or user["authVersion"] != authVersion:
                return None
            nowDt = await databaseNow(self.db)
            lifetime = REMEMBER_LIFETIME if remember else SESSION_LIFETIME
            expireDt = nowDt + lifetime
            sid, familyId = secrets.token_urlsafe(32), secrets.token_hex(32)
            sessionId = self.keys.sessionId(sid)
            tokens = SessionTokens.issue(userId, familyId, authVersion, remember, int(nowDt.timestamp()), int(expireDt.timestamp()))
            await self.db.executeQuery("bffSession.insertSession", {
                "sessionId": sessionId, "userId": userId, "familyId": familyId, "generationCnt": 0,
                "ciphertextTxt": self._seal(tokens, sessionId, userId, familyId, 0), "aeadKeyId": self.keys.keyId,
                "idleExpireDt": idleExpiry(nowDt, expireDt, remember), "expireDt": expireDt,
            })
        return sid, int(lifetime.total_seconds())

    async def _lockSession(self, sid: str) -> tuple[dict[str, Any], int] | None:
        params = {"sessionId": self.keys.sessionId(sid)}
        user = await self.db.fetchOneQuery("bffSession.lockSessionUser", params)
        if user is None:
            return None
        row = await self.db.fetchOneQuery("bffSession.lockSession", params)
        if row is None or row["userId"] != user["userId"]:
            return None
        return row, user["authVersion"]

    def _refreshClaims(self, row: dict[str, Any], tokens: SessionTokens | None) -> dict[str, Any] | None:
        if tokens is None:
            return None
        try:
            claims = decodeAuthToken(tokens.refreshToken, expectedTokenType="refresh")
        except JWTError:
            return None
        if claims["sub"] != row["userId"] or claims.get(BFF_FAMILY_CLAIM) != row["familyId"]:
            return None
        return claims

    async def _retireRefresh(self, claims: dict[str, Any], reasonCd: str) -> None:
        await recordRevocation(
            self.db, "REFRESH_JTI", claims["jti"], claims["sub"], reasonCd,
            datetime.fromtimestamp(claims["exp"], timezone.utc),
        )
        # No replay grace is allowed for a Web refresh; concurrent callers reuse the new row instead.
        await self.graceStore.discard(claims["jti"])

    async def authorize(self, sid: str) -> tuple[str, int] | None:
        """Refresh exactly once under a row lock; return only the current access JWT."""
        async with self.db.transaction():
            locked = await self._lockSession(sid)
            if locked is None:
                return None
            row, authVersion = locked
            nowDt = await databaseNow(self.db)
            nowSec = int(nowDt.timestamp())
            absoluteExpireSec = int(row["expireDt"].timestamp())
            sessionId, userId, familyId = row["sessionId"], row["userId"], row["familyId"]
            if row["idleExpireDt"] <= nowDt or absoluteExpireSec <= nowSec:
                await self.db.executeQuery("bffSession.deleteSession", {"sessionId": sessionId})
                return None
            tokens = self._open(row)
            if tokens is None:
                await self._revokeSession(row, "SESSION_UNREADABLE")
                return None
            claims = self._refreshClaims(row, tokens)
            if claims is None or claims["authVersion"] != authVersion:
                return None
            if await refreshWasRevoked(self.db, claims["jti"], nowDt):
                await revokeFamily(self.db, userId, familyId, nowDt)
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
                await self._retireRefresh(claims, "ROTATED")
                tokens = SessionTokens.issue(userId, familyId, authVersion, remember, nowSec, absoluteExpireSec)
                generationCnt = row["generationCnt"] + 1
                updated = await self.db.fetchOneQuery("bffSession.rotateSession", {
                    **params, "expectedGenerationCnt": row["generationCnt"], "generationCnt": generationCnt,
                    "ciphertextTxt": self._seal(tokens, sessionId, userId, familyId, generationCnt),
                    "aeadKeyId": self.keys.keyId,
                })
                if updated is None:
                    raise ServiceError("AUTH_503_DB_NOT_READY")
                accessExpireSec = decodeAuthToken(tokens.accessToken, expectedTokenType="access")["exp"]
                await self._pruneExpired(nowDt)
            else:
                await self.db.executeQuery("bffSession.touchSession", params)
            return tokens.accessToken, accessExpireSec - nowSec

    async def logout(self, sid: str) -> None:
        """Delete the SID and record its revocation in the same transaction."""
        async with self.db.transaction():
            locked = await self._lockSession(sid)
            if locked is None:
                return
            row, _ = locked
            claims = self._refreshClaims(row, self._open(row))
            if claims is not None:
                await self._retireRefresh(claims, "LOGOUT")
            await self._revokeSession(row, "LOGOUT")
            await self._pruneExpired(await databaseNow(self.db))

    async def revokeAll(self, sid: str) -> bool:
        """Use a live SID to authorize account-wide, atomic invalidation."""
        async with self.db.transaction():
            locked = await self._lockSession(sid)
            if locked is None:
                return False
            row, authVersion = locked
            nowDt = await databaseNow(self.db)
            if min(row["idleExpireDt"], row["expireDt"]) <= nowDt:
                return False
            tokens = self._open(row)
            if tokens is not None:
                claims = self._refreshClaims(row, tokens)
                if claims is None or claims["authVersion"] != authVersion:
                    return False
                if await refreshWasRevoked(self.db, claims["jti"], nowDt):
                    await revokeFamily(self.db, row["userId"], row["familyId"], nowDt)
                    return False
            await self.db.executeQuery("bffSession.incrementUserAuthVersion", {"userId": row["userId"]})
            await revokeUserSessions(self.db, row["userId"], "REVOKE_ALL")
            await self._pruneExpired(nowDt)
        return True
