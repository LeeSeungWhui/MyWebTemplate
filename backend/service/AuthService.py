"""
파일명: backend/service/AuthService.py
작성자: LSH
갱신일: 2026-12-25
설명: 인증 도메인 서비스. 비즈니스 로직만 포함(HTTP/세션은 라우터 책임)
"""

from typing import Any, Callable
import asyncio

import hashlib
import json
import re
import secrets
from datetime import datetime, timezone
from math import isfinite

from lib.Auth import (
    AuthConfig,
    JWTError,
    Token,
    createAccessToken,
    createRefreshToken,
    decodeAuthToken,
    hashPassword,
    isUtf8Password,
    readCurrentAuthVersion,
    verifyPassword,
)
from lib import Database as DB
from lib.BffSessionStore import BFF_FAMILY_CLAIM, rejectBffRefresh, revokeUserSessions
from lib.Casing import convertKeysToCamelCase
from lib.Idempotency import runIdempotentWrite
from lib.Logger import logger
from lib.Masking import maskUserIdentifierForLog
from lib import PasswordResetMail
from lib.RefreshGraceCache import RefreshGraceStore, RefreshReplay
from lib.RequestContext import getRequestId
from lib.ServiceError import ServiceError
from lib.Transaction import transaction

# 리프레시 토큰 상태 타입
TOKEN_STATE_REVOKED = "revoked"

PASSWORD_MIN_LENGTH = 8
PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000
PASSWORD_RESET_TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")


def readCurrentEpochMs() -> int:
    """
    설명: 인증 감사/토큰 TTL 계산에 공통으로 쓰는 UTC epoch(ms) 생성 헬퍼
    처리 규칙: 시스템 현재 시각을 timezone.utc 기준으로 계산
    반환값: 밀리초 단위 Unix epoch 정수
    갱신일: 2026-02-24
    """
    return int(datetime.now(timezone.utc).timestamp() * 1000)


def auditLog(event: str, username: str | None, success: bool, meta: dict[str, Any] | None = None) -> None:
    """
    설명: 로그인/리프레시/로그아웃 등 인증 이벤트 감사 로그 기록
    부작용: 구조화된 JSON 로그를 남기며, 로깅 실패는 인증 흐름을 차단하지 않는
    갱신일: 2025-12-03
    """
    try:
        maskedUsername = maskUserIdentifierForLog(username)
        auditEntry: dict[str, Any] = {
            "ts": readCurrentEpochMs(),
            "event": event,
            "success": bool(success),
            "requestId": getRequestId(),
        }
        if maskedUsername:
            auditEntry["usernameMasked"] = maskedUsername
        if meta and isinstance(meta, dict):
            auditEntry.update(meta)
        logger.info(json.dumps(auditEntry, ensure_ascii=False))
    except Exception:

        # 로깅 실패가 인증 흐름을 막지 않도록 방어
        try:
            logger.info("auth_audit_fallback %s %s %s %s", event, maskUserIdentifierForLog(username), success, meta)
        except Exception:
            pass


def extractExpiryMs(payload: dict[str, Any], nowMs: int) -> int:
    """
    설명: JWT payload의 exp를 ms로 변환. 없으면 refreshExpire 설정으로 추정
    반환값: 밀리초 단위 만료 시각(expMs)
    갱신일: 2026-01-18
    """
    exp = payload.get("exp")
    if isinstance(exp, (int, float)) and not isinstance(exp, bool):
        if not isinstance(exp, float) or isfinite(exp * 1000):
            return int(exp * 1000)
    return nowMs + AuthConfig.refreshTokenExpireMinutes * 60 * 1000


def normalizeLoginUsername(rawValue: Any) -> str | None:
    """
    설명: 로그인 식별자(username/email)를 공백 제거 및 이메일 소문자 기준으로 정규화
    처리 규칙: 문자열이 아니거나 공백 문자열이면 None, 이메일 형식(@ 포함)은 lower 처리
    반환값: 정규화된 로그인 식별자 문자열 또는 None
    갱신일: 2026-03-02
    """
    if not isinstance(rawValue, str):
        return None
    loginUsername = rawValue.strip()
    if not loginUsername:
        return None
    if "@" in loginUsername:
        return loginUsername.lower()
    return loginUsername


async def me(user):
    """
    설명: 인증 컨텍스트 사용자 객체를 API 응답용 최소 payload로 매핑하 로직
    반환값: username 필드를 포함한 사용자 식별 payload dict
    갱신일: 2026-02-25
    """
    return {"username": user.username}


async def login(credentials: dict) -> dict:
    """
    설명: 자격 증명을 확인하고 App 토큰 쌍을 발급
    실패 동작: 계정·비밀번호 불일치는 AUTH_401_INVALID, DB 미준비는 DB_503_NOT_READY
    갱신일: 2026-12-25
    """
    userId, authVersion = await authenticateUser(credentials)
    tokenPayload = issueTokens(userId, credentials["rememberMe"], authVersion)
    auditLog("auth.login", userId, True, {"remember": credentials["rememberMe"]})
    return tokenPayload


def hashPasswordResetToken(rawToken: str) -> str:
    return hashlib.sha256(rawToken.encode("utf-8")).hexdigest()


@transaction()
async def createPasswordResetTokenInTransaction(
    email: str,
    tokenHash: str,
    createdAtMs: int,
    expiresAtMs: int,
) -> str | None:
    db = DB.requireManager()
    userRow = await db.fetchOneQuery("auth.userForPasswordReset", {"email": email})
    if not userRow:
        return None
    user = convertKeysToCamelCase(userRow)
    userId = user.get("userId")
    recipient = user.get("userEml") or userId
    if not isinstance(userId, str) or not userId.strip():
        return None
    if not isinstance(recipient, str) or not recipient.strip():
        return None
    await db.executeQuery(
        "auth.supersedePasswordResetTokens",
        {"userId": userId, "usedAtMs": createdAtMs},
    )
    await db.executeQuery(
        "auth.insertPasswordResetToken",
        {
            "tokenHash": tokenHash,
            "userId": userId,
            "createdAtMs": createdAtMs,
            "expiresAtMs": expiresAtMs,
        },
    )
    return recipient.strip().lower()


def deliverPasswordResetMail(recipient: str, rawToken: str) -> bool:
    return PasswordResetMail.sendPasswordReset(recipient, rawToken)


async def processPasswordResetRequest(email: str) -> None:
    rawToken = secrets.token_urlsafe(32)
    tokenHash = hashPasswordResetToken(rawToken)
    nowMs = readCurrentEpochMs()
    try:
        recipient = await createPasswordResetTokenInTransaction(
            email,
            tokenHash,
            nowMs,
            nowMs + PASSWORD_RESET_TOKEN_TTL_MS,
        )
        if not recipient:
            auditLog(
                "auth.password_reset.delivery",
                email,
                True,
                {"delivery": "not_applicable"},
            )
            return
        sent = await asyncio.to_thread(deliverPasswordResetMail, recipient, rawToken)
        auditLog(
            "auth.password_reset.delivery",
            recipient,
            True,
            {"delivery": "sent" if sent else "disabled"},
        )
    except Exception as error:
        auditLog(
            "auth.password_reset.delivery",
            email,
            False,
            {"delivery": "failed", "reason": type(error).__name__},
        )
        logger.error(
            "password reset background processing failed: error=%s",
            type(error).__name__,
        )


async def requestPasswordReset(
    payload: dict,
    processingScheduler: Callable[[str], None] | None = None,
) -> dict:
    """
    설명: 비밀번호 재설정 요청 입력을 검증하고 계정 존재 여부를 숨긴 채 성공 결과 반환
    실패 동작: 이메일 형식 오류는 AUTH_422_INVALID_INPUT
    갱신일: 2026-12-25
    """
    rawEmail = payload.get("email")
    if not isinstance(rawEmail, str):
        raise ServiceError("AUTH_422_INVALID_INPUT")
    email = rawEmail.strip().lower()
    if not isValidEmail(email):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    if processingScheduler:
        try:
            processingScheduler(email)
        except Exception as error:
            auditLog(
                "auth.password_reset.schedule",
                email,
                False,
                {"scheduled": False, "reason": type(error).__name__},
            )
            logger.error(
                "password reset background scheduling failed: error=%s",
                type(error).__name__,
            )

    auditLog("auth.password_reset.request", email, True, {"accepted": True})
    return {"accepted": True}


@transaction()
async def changePasswordInTransaction(
    userId: str,
    currentPassword: str,
    newPassword: str,
    usedAtMs: int,
) -> bool:
    """
    설명: 현재 사용자 row를 잠근 뒤 비밀번호 검증, hash/auth-version 갱신, reset token 대체를 원자 처리
    반환값: 현재 비밀번호가 일치해 변경되면 True, 사용자/비밀번호 불일치면 False
    """
    db = DB.requireManager()
    lockedUserRow = await db.fetchOneQuery(
        "auth.userForPasswordChange",
        {"userId": userId},
    )
    if not lockedUserRow:
        return False
    lockedUser = convertKeysToCamelCase(lockedUserRow)
    storedPassword = lockedUser.get("passwordHash") or lockedUser.get("userPw") or ""
    if not await verifyPassword(currentPassword, storedPassword if isinstance(storedPassword, str) else None):
        return False
    updated = await db.fetchOneQuery(
        "auth.updatePasswordAndAuthVersion",
        {"userId": userId, "userPw": await hashPassword(newPassword)},
    )
    if not updated:
        raise RuntimeError("locked user row was not updated")
    await db.executeQuery(
        "auth.supersedePasswordResetTokens",
        {"userId": userId, "usedAtMs": usedAtMs},
    )
    await revokeUserSessions(db, userId, "PASSWORD_CHANGE")
    return True


async def changePassword(userId: str | None, payload: dict) -> dict:
    """
    설명: 인증 사용자의 비밀번호 변경 입력을 검증하고 변경 결과를 반환
    실패 동작: 입력 오류는 AUTH_422_INVALID_INPUT, 현재 비밀번호 불일치는 AUTH_400_CURRENT_PASSWORD_INVALID
    갱신일: 2026-12-25
    """
    if not isinstance(userId, str) or not userId.strip():
        raise ServiceError("AUTH_422_INVALID_INPUT")
    if set(payload) != {"currentPassword", "newPassword"}:
        raise ServiceError("AUTH_422_INVALID_INPUT")
    currentPassword = payload.get("currentPassword")
    newPassword = payload.get("newPassword")
    if (
        not isinstance(currentPassword, str)
        or not currentPassword
        or not isinstance(newPassword, str)
        or len(newPassword) < PASSWORD_MIN_LENGTH
        or newPassword == currentPassword
        or not isUtf8Password(currentPassword)
        or not isUtf8Password(newPassword)
    ):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    canonicalUserId = userId.strip()
    changed = await changePasswordInTransaction(canonicalUserId, currentPassword, newPassword, readCurrentEpochMs())
    if not changed:
        auditLog("auth.password_change", canonicalUserId, False, {"reason": "current_password_invalid"})
        raise ServiceError("AUTH_400_CURRENT_PASSWORD_INVALID")
    auditLog("auth.password_change", canonicalUserId, True, {"changed": True})
    return {"changed": True}


@transaction()
async def completePasswordResetInTransaction(tokenHash: str, newPassword: str, nowMs: int) -> bool:
    db = DB.requireManager()
    ownerRow = await db.fetchOneQuery(
        "auth.passwordResetTokenOwner",
        {"tokenHash": tokenHash, "nowMs": nowMs},
    )
    if not ownerRow:
        return False
    owner = convertKeysToCamelCase(ownerRow)
    userId = owner.get("userId")
    if not isinstance(userId, str) or not userId.strip():
        return False
    lockedUser = await db.fetchOneQuery(
        "auth.userForPasswordResetById",
        {"userId": userId},
    )
    if not lockedUser:
        return False
    consumed = await db.fetchOneQuery(
        "auth.consumePasswordResetToken",
        {"tokenHash": tokenHash, "usedAtMs": nowMs},
    )
    if not consumed:
        return False
    consumedToken = convertKeysToCamelCase(consumed)
    consumedUserId = consumedToken.get("userId")
    if not isinstance(consumedUserId, str) or consumedUserId.strip() != userId.strip():
        raise ServiceError("AUTH_400_RESET_INVALID_OR_EXPIRED")
    updated = await db.fetchOneQuery(
        "auth.updatePasswordAndAuthVersion",
        {"userId": userId, "userPw": await hashPassword(newPassword)},
    )
    if not updated:
        raise ServiceError("AUTH_400_RESET_INVALID_OR_EXPIRED")
    await revokeUserSessions(db, userId, "PASSWORD_RESET")
    return True


async def completePasswordReset(payload: dict) -> dict:
    """
    설명: 일회용 토큰을 소비해 새 비밀번호로 변경
    실패 동작: 입력 오류는 AUTH_422_INVALID_INPUT, 없음·만료·사용·대체 토큰은 모두 AUTH_400_RESET_INVALID_OR_EXPIRED
    갱신일: 2026-12-25
    """
    rawToken = payload.get("token")
    newPassword = payload.get("newPassword")
    if (
        not isinstance(rawToken, str)
        or not PASSWORD_RESET_TOKEN_PATTERN.fullmatch(rawToken)
        or not isinstance(newPassword, str)
        or len(newPassword) < PASSWORD_MIN_LENGTH
        or not isUtf8Password(newPassword)
    ):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    if not await completePasswordResetInTransaction(hashPasswordResetToken(rawToken), newPassword, readCurrentEpochMs()):
        raise ServiceError("AUTH_400_RESET_INVALID_OR_EXPIRED")
    auditLog("auth.password_reset.complete", None, True, {"completed": True})
    return {"completed": True}


def isValidEmail(value: str) -> bool:
    """
    설명: 기본 이메일 형식 검사
    반환값: 이메일 정규식 일치 여부(boolean)
    갱신일: 2026-02-22
    """
    return bool(re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", value or ""))


def isDuplicateUserConstraintError(error: Exception) -> bool:
    """Recognize an insert conflict without depending on the database locale."""
    return DB.isUniqueViolationError(error)


async def signup(payload: dict, idempotencyKey: str | None = None) -> dict:
    """
    설명: 회원가입 입력을 검증하고 멱등 처리로 계정을 한 번만 생성
    실패 동작: 입력 오류는 AUTH_422_INVALID_INPUT, 이미 있는 계정은 AUTH_409_USER_EXISTS. 원인은 감사 로그에 남기고 그대로 전파
    갱신일: 2026-12-25
    """
    rawName = payload.get("name")
    rawEmail = payload.get("email")
    rawPassword = payload.get("password")
    if not isinstance(rawName, str) or not isinstance(rawEmail, str) or not isinstance(rawPassword, str):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    name = rawName.strip()
    email = rawEmail.strip().lower()
    password = rawPassword
    if len(name) < 2 or len(password) < PASSWORD_MIN_LENGTH or not isUtf8Password(password) or not isValidEmail(email):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    try:
        result = await runIdempotentWrite(
            "auth.signup", idempotencyKey, {"name": name, "email": email, "password": password},
            lambda: signupInTransaction(name, email, password), accept=checkSignupResult, sensitive=True,
        )
    except Exception as error:
        reason = error.code.lower() if isinstance(error, ServiceError) else "exception"
        auditLog("auth.signup", email, False, {"reason": reason})
        raise
    auditLog("auth.signup", email, True, {})
    return result


def checkSignupResult(result: dict) -> None:
    """설명: 새 가입 결과와 재생 결과가 공개 계약과 같은지 커밋 전에 검사. 실패는 값 없는 ValueError. 갱신일: 2026-12-25"""
    if result.keys() != {"userId", "userNm"} or not all(isinstance(value, str) and value for value in result.values()):
        raise ValueError("Invalid signup result")


async def signupInTransaction(name: str, email: str, password: str) -> dict:
    """
    설명: 중복을 확인하고 계정 한 행을 저장. runIdempotentWrite가 연 트랜잭션 안에서만 사용
    반환값: 가입 결과 dict
    갱신일: 2026-12-25
    """
    db = DB.requireManager()

    exists = await db.fetchOneQuery("auth.userByUsername", {"u": email})
    if exists:
        raise ServiceError("AUTH_409_USER_EXISTS")

    passwordHash = await hashPassword(password)
    try:
        await db.executeQuery(
            "auth.insertUser",
            {
                "userId": email,
                "userPw": passwordHash,
                "userNm": name,
                "userEml": email,
                "roleCd": "user",
            },
        )
    except Exception as insertError:
        if isDuplicateUserConstraintError(insertError):
            raise ServiceError("AUTH_409_USER_EXISTS") from insertError
        raise
    created = await db.fetchOneQuery("auth.userByUsername", {"u": email})
    if not created:
        raise RuntimeError("inserted user row was not found")
    createdUser = convertKeysToCamelCase(created)
    return {
        "userId": createdUser.get("userId") or email,
        "userNm": createdUser.get("userNm") or name,
    }


@transaction()
async def ensureSeedUser(payload: dict) -> dict:
    """
    설명: 명시적으로 실행되는 데모/샘플 사용자 시드 upsert 수행
    반환값: action/userId/userNm/roleCd를 포함한 시드 결과 dict
    실패 동작: 입력 오류와 DB 미준비를 ServiceError로 반환
    갱신일: 2026-04-08
    """
    rawName = payload.get("name")
    rawEmail = payload.get("email")
    rawPassword = payload.get("password")
    rawRole = payload.get("roleCd")

    if not isinstance(rawName, str) or not isinstance(rawEmail, str) or not isinstance(rawPassword, str):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    name = rawName.strip()
    email = rawEmail.strip().lower()
    password = rawPassword
    roleCd = rawRole.strip() if isinstance(rawRole, str) and rawRole.strip() else "user"

    if len(name) < 2 or len(password) < PASSWORD_MIN_LENGTH or not isUtf8Password(password) or not isValidEmail(email):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    db = DB.requireManager()

    userParams = {
        "userId": email,
        "userPw": await hashPassword(password),
        "userNm": name,
        "userEml": email,
        "roleCd": roleCd,
    }
    existing = await db.fetchOneQuery("auth.userByUsername", {"u": email})
    if existing:
        await db.executeQuery("auth.updateUserSeed", userParams)
        action = "updated"
    else:
        await db.executeQuery("auth.insertUser", userParams)
        action = "inserted"

    return {
        "action": action,
        "userId": email,
        "userNm": name,
        "roleCd": roleCd,
    }


async def refresh(refreshToken: str) -> dict:
    """
    설명: 리프레시 토큰을 한 번 소비하고 새 토큰 쌍을 발급. 유예 시간 안의 재시도는 같은 쌍을 반환
    처리 규칙: Web 세션 토큰은 rejectBffRefresh가 계열 폐기를 커밋한 뒤에 거절한다
    실패 동작: 무효·재사용·버전 불일치는 AUTH_401_REFRESH_INVALID, DB 미준비는 DB_503_NOT_READY
    갱신일: 2026-12-25
    """
    payload = decodeRefreshTokenPayload(refreshToken)
    if not payload:
        auditLog("auth.refresh", None, False, {"reason": "invalid_refresh"})
        raise ServiceError("AUTH_401_REFRESH_INVALID")
    if BFF_FAMILY_CLAIM in payload:
        await rejectBffRefresh(DB.requireManager(), payload)
        raise ServiceError("AUTH_401_REFRESH_INVALID")
    tokenPayload, isReplay = await rotateRefreshInTransaction(payload)
    auditLog("auth.refresh", payload["sub"], True, {"grace": isReplay})
    return tokenPayload


@transaction()
async def rotateRefreshInTransaction(payload: dict[str, Any]) -> tuple[dict, bool]:
    """
    설명: 리프레시 토큰의 소비 기록과 재시도용 발급 정보를 함께 저장하고 토큰 쌍을 발급
    처리 규칙: 거절 전에 쓰는 것은 만료 행 정리뿐이라 트랜잭션 안에서 던져도 폐기 기록이 사라지지 않는다
    반환값: (토큰 쌍, 유예 시간 안의 재발급 여부)
    갱신일: 2026-12-25
    """
    username, jti, authVersion = payload["sub"], payload["jti"], payload["authVersion"]
    manager = DB.requireManager()
    graceStore = RefreshGraceStore(manager)
    if await readCurrentAuthVersion(username) != authVersion:
        auditLog("auth.refresh", username, False, {"reason": "auth_version_mismatch"})
        raise ServiceError("AUTH_401_REFRESH_INVALID")
    nowMs = readCurrentEpochMs()
    expiry = extractExpiryMs(payload, nowMs)
    if expiry <= nowMs:
        raise ServiceError("AUTH_401_REFRESH_INVALID")
    await manager.executeQuery("auth.deleteExpiredTokenState", {"nowMs": nowMs})
    claimed = await manager.fetchOneQuery(
        "auth.claimRefresh", {"stateType": TOKEN_STATE_REVOKED, "tokenJti": jti, "expiresAtMs": expiry},
    )
    if claimed is None:
        replay = None
        if AuthConfig.refreshGraceMs > 0:
            replay = await graceStore.read(jti, datetime.fromtimestamp(readCurrentEpochMs() / 1000, timezone.utc))
        if replay is None:
            auditLog("auth.refresh", username, False, {"reason": "reused_token"})
            raise ServiceError("AUTH_401_REFRESH_INVALID")
    else:
        nowDt = datetime.fromtimestamp(nowMs / 1000, timezone.utc)
        replay = RefreshReplay.create(nowDt)
        await graceStore.save(jti, replay, nowDt, datetime.fromtimestamp(expiry / 1000, timezone.utc))
    return issueTokens(username, bool(payload.get("remember")), authVersion, replay=replay), claimed is None


async def revokeRefreshToken(refreshToken: str | None) -> None:
    """설명: App 리프레시 토큰을 폐기. 토큰이 없거나 이미 무효면 아무 일도 하지 않는다. 갱신일: 2026-12-25"""
    if not refreshToken:
        return
    payload = decodeRefreshTokenPayload(refreshToken)
    if not payload or BFF_FAMILY_CLAIM in payload:
        return
    await revokeRefreshInTransaction(payload)
    auditLog("auth.logout", payload["sub"], True)


@transaction()
async def revokeRefreshInTransaction(payload: dict[str, Any]) -> None:
    """설명: 폐기 기록을 남기고 재시도용 발급 정보를 함께 제거. 갱신일: 2026-12-25"""
    manager = DB.requireManager()
    await manager.executeQuery("auth.revokeRefresh", {
        "stateType": TOKEN_STATE_REVOKED,
        "tokenJti": payload["jti"],
        "expiresAtMs": extractExpiryMs(payload, readCurrentEpochMs()),
    })
    await RefreshGraceStore(manager).discard(payload["jti"])


async def authenticateUser(credentials: dict) -> tuple[str, int]:
    """
    설명: 계정과 비밀번호를 확인해 토큰 발급에 쓸 사용자 식별자와 인증 버전을 반환
    처리 규칙: 계정이 없어도 같은 비용으로 비밀번호를 검사하고, 실패 원인은 감사 로그에만 남긴다
    실패 동작: 불일치는 AUTH_401_INVALID, DB 미준비는 DB_503_NOT_READY
    갱신일: 2026-12-25
    """
    username = normalizeLoginUsername(credentials["username"])
    try:
        user = await DB.requireManager().fetchOneQuery("auth.userByUsername", {"u": username})
    except ServiceError as error:
        auditLog("auth.login", username, False, {"reason": error.code.lower()})
        raise
    if not await verifyPassword(credentials["password"], user["userPw"] if user else None) or user is None:
        auditLog("auth.login", username, False, {"reason": "invalid_credentials"})
        raise ServiceError("AUTH_401_INVALID")
    return user["userId"], user["authVersion"]


def decodeRefreshTokenPayload(refreshToken: str) -> dict[str, Any] | None:
    """
    설명: 리프레시 토큰을 디코드해 페이로드를 반환. typ이 refresh가 아니면 None
    반환값: 유효한 refresh 토큰 payload dict 또는 None
    갱신일: 2025-12-03
    """
    try:
        return decodeAuthToken(refreshToken, expectedTokenType="refresh")
    except JWTError:
        return None


def issueTokens(
    username: str, remember: bool = False, authVersion: int = 0, *, replay: RefreshReplay | None = None,
) -> dict:
    """
    설명: 사용자/remember 조건을 반영한 Access/Refresh 토큰 페이로드 구성 로직
    반환값: access/refresh 토큰 문자열과 만료 정보를 포함한 dict
    갱신일: 2026-02-22
    """
    claims = {
        "sub": username,
        "remember": remember,
        "authVersion": authVersion,
    }
    if replay is None:
        accessToken: Token = createAccessToken(claims, tokenType="access")
        refreshToken: Token = createRefreshToken(claims)
    else:
        accessToken = createAccessToken(
            claims, tokenType="access", expireMinutes=replay.accessMinCnt,
            issuedAtSec=int(replay.issueDt.timestamp()), tokenJti=replay.accessJtiId,
        )
        refreshToken = createAccessToken(
            claims, tokenType="refresh", expireMinutes=replay.refreshMinCnt,
            issuedAtSec=int(replay.issueDt.timestamp()), tokenJti=replay.refreshJtiId,
        )
    return {
        "accessToken": accessToken.accessToken,
        "refreshToken": refreshToken.accessToken,
        "tokenType": accessToken.tokenType,
        "expiresIn": accessToken.expiresIn,
        "refreshExpiresIn": refreshToken.expiresIn,
        "remember": remember,
    }
