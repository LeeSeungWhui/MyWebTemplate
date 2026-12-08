"""
파일명: backend/service/AuthService.py
작성자: LSH
갱신일: 2026-04-08
설명: 인증 도메인 서비스. 비즈니스 로직만 포함(HTTP/세션은 라우터 책임)
"""

import uuid
from typing import Any, Callable
import asyncio

import hashlib
import json
import re
import secrets
from datetime import datetime, timezone
from math import isfinite

from sqlalchemy.exc import SQLAlchemyError

from lib.Auth import (
    AuthConfig,
    JWTError,
    Token,
    createAccessToken,
    createRefreshToken,
    decodeAuthToken,
    hashPassword,
    isUtf8Password,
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
from lib.ServiceError import resolveServiceErrorCode
from lib.Transaction import transaction

# 리프레시 토큰 상태 타입
TOKEN_STATE_REVOKED = "revoked"

PASSWORD_MIN_LENGTH = 8
PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000
PASSWORD_RESET_TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")

def getTokenStateManager() -> DB.DatabaseManager:
    """Require the shared token ledger before serving a refresh or logout."""
    manager = DB.getManager()
    if manager is None:
        raise RuntimeError("token state store unavailable")
    return manager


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


async def login(payload: dict, rememberMe: bool = False) -> dict | None:
    """
    설명: 로그인 자격 증명 검증/토큰 발급/감사로그 오케스트레이션 처리
    반환값: 인증 성공 시 user/token dict, 실패 시 None
    갱신일: 2026-02-22
    """
    candidateUsername: str | None = None
    if isinstance(payload, dict):
        candidateUsername = normalizeLoginUsername(payload.get("username"))

    try:
        authUser, username = await authenticateUser(payload)
    except ServiceError as error:
        if resolveServiceErrorCode(error) == "AUTH_503_DB_NOT_READY":
            auditLog("auth.login", candidateUsername, False, {"reason": "auth_503_db_not_ready"})
        raise
    if not authUser or not username:
        auditLog("auth.login", candidateUsername, False, {"reason": "invalid_credentials"})
        return None
    tokenPayload = issueTokens(
        username,
        rememberMe,
        normalizeAuthVersion(authUser.get("authVersion")),
    )
    auditLog("auth.login", username, True, {"remember": bool(rememberMe)})
    return {"user": authUser, "token": tokenPayload}


def normalizeAuthVersion(value: Any) -> int:
    if isinstance(value, bool):
        return 0
    try:
        parsedAuthVersion = int(value or 0)
    except (TypeError, ValueError):
        return 0
    return max(0, parsedAuthVersion)


def hashPasswordResetToken(rawToken: str) -> str:
    return hashlib.sha256(rawToken.encode("utf-8")).hexdigest()


@transaction("main_db")
async def createPasswordResetTokenInTransaction(
    email: str,
    tokenHash: str,
    createdAtMs: int,
    expiresAtMs: int,
) -> str | None:
    db = DB.getManager()
    if not db:
        raise ServiceError("AUTH_503_DB_NOT_READY")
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
) -> tuple[dict | None, str | None]:
    """
    설명: 비밀번호 재설정 요청 입력을 검증하고 계정 존재 여부를 숨긴 채 성공 응답 반환
    반환값: (성공 결과 dict, None) 또는 (None, 에러코드)
    갱신일: 2026-04-08
    """
    if not isinstance(payload, dict):
        return None, "AUTH_422_INVALID_INPUT"
    rawEmail = payload.get("email")
    if not isinstance(rawEmail, str):
        return None, "AUTH_422_INVALID_INPUT"
    email = rawEmail.strip().lower()
    if not isValidEmail(email):
        return None, "AUTH_422_INVALID_INPUT"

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
    return {"accepted": True}, None


@transaction("main_db")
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
    db = DB.getManager()
    if not db:
        raise ServiceError("AUTH_503_DB_NOT_READY")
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
        raise ServiceError("AUTH_500_PASSWORD_CHANGE_FAILED")
    await db.executeQuery(
        "auth.supersedePasswordResetTokens",
        {"userId": userId, "usedAtMs": usedAtMs},
    )
    await revokeUserSessions(db, userId, "PASSWORD_CHANGE")
    return True


async def changePassword(
    userId: str | None,
    payload: dict,
) -> tuple[dict | None, str | None]:
    """
    설명: 인증 사용자 비밀번호 변경 입력을 방어 검증하고 transaction 결과를 안전한 코드로 변환
    반환값: (changed 결과, None) 또는 (None, 공개 가능한 auth 에러 코드)
    """
    if not isinstance(userId, str) or not userId.strip():
        return None, "AUTH_422_INVALID_INPUT"
    if not isinstance(payload, dict) or set(payload) != {"currentPassword", "newPassword"}:
        return None, "AUTH_422_INVALID_INPUT"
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
        return None, "AUTH_422_INVALID_INPUT"

    canonicalUserId = userId.strip()
    try:
        changed = await changePasswordInTransaction(
            canonicalUserId,
            currentPassword,
            newPassword,
            readCurrentEpochMs(),
        )
    except ServiceError as error:
        errorCode = resolveServiceErrorCode(error)
        if errorCode in {"AUTH_503_DB_NOT_READY", "DB_NOT_READY"}:
            return None, "AUTH_503_DB_NOT_READY"
        logger.error("password change failed: error=%s", type(error).__name__)
        return None, "AUTH_500_PASSWORD_CHANGE_FAILED"
    except Exception as error:
        logger.error("password change failed: error=%s", type(error).__name__)
        return None, "AUTH_500_PASSWORD_CHANGE_FAILED"
    if not changed:
        auditLog(
            "auth.password_change",
            canonicalUserId,
            False,
            {"reason": "current_password_invalid"},
        )
        return None, "AUTH_400_CURRENT_PASSWORD_INVALID"
    auditLog("auth.password_change", canonicalUserId, True, {"changed": True})
    return {"changed": True}, None


@transaction("main_db")
async def completePasswordResetInTransaction(tokenHash: str, newPassword: str, nowMs: int) -> bool:
    db = DB.getManager()
    if not db:
        raise ServiceError("AUTH_503_DB_NOT_READY")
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


async def completePasswordReset(payload: dict) -> tuple[dict | None, str | None]:
    if not isinstance(payload, dict):
        return None, "AUTH_422_INVALID_INPUT"
    rawToken = payload.get("token")
    newPassword = payload.get("newPassword")
    if (
        not isinstance(rawToken, str)
        or not PASSWORD_RESET_TOKEN_PATTERN.fullmatch(rawToken)
        or not isinstance(newPassword, str)
        or len(newPassword) < PASSWORD_MIN_LENGTH
        or not isUtf8Password(newPassword)
    ):
        return None, "AUTH_422_INVALID_INPUT"

    tokenHash = hashPasswordResetToken(rawToken)
    try:
        completed = await completePasswordResetInTransaction(
            tokenHash,
            newPassword,
            readCurrentEpochMs(),
        )
    except ServiceError as error:
        errorCode = resolveServiceErrorCode(error)
        if errorCode == "AUTH_400_RESET_INVALID_OR_EXPIRED":
            return None, errorCode
        if errorCode in {"AUTH_503_DB_NOT_READY", "DB_NOT_READY"}:
            return None, "AUTH_503_DB_NOT_READY"
        return None, "AUTH_500_PASSWORD_RESET_FAILED"
    except Exception as error:
        logger.error("password reset completion failed: error=%s", type(error).__name__)
        return None, "AUTH_500_PASSWORD_RESET_FAILED"
    if not completed:
        return None, "AUTH_400_RESET_INVALID_OR_EXPIRED"
    auditLog("auth.password_reset.complete", None, True, {"completed": True})
    return {"completed": True}, None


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


async def signup(payload: dict, idempotencyKey: str | None = None) -> tuple[dict | None, str | None]:
    """
    설명: 회원가입 입력 검증, 중복 확인, 계정 생성, 결과 코드 매핑까지 처리하 흐름
    반환값: (성공 결과 dict, None) 또는 (None, 에러코드)
    갱신일: 2026-02-22
    """
    if not isinstance(payload, dict):
        return None, "AUTH_422_INVALID_INPUT"

    rawName = payload.get("name")
    rawEmail = payload.get("email")
    rawPassword = payload.get("password")
    if not isinstance(rawName, str) or not isinstance(rawEmail, str) or not isinstance(rawPassword, str):
        return None, "AUTH_422_INVALID_INPUT"

    name = rawName.strip()
    email = rawEmail.strip().lower()
    password = rawPassword
    if len(name) < 2 or len(password) < PASSWORD_MIN_LENGTH or not isUtf8Password(password) or not isValidEmail(email):
        return None, "AUTH_422_INVALID_INPUT"

    try:
        result = await runIdempotentWrite(
            "auth.signup", idempotencyKey, {"name": name, "email": email, "password": password},
            lambda: signupInTransaction(name, email, password), sensitive=True,
        )
        auditLog("auth.signup", email, True, {})
        return result, None
    except Exception as e:
        serviceErrorCode = resolveServiceErrorCode(e)
        if serviceErrorCode == "DB_NOT_READY":
            serviceErrorCode = "AUTH_503_DB_NOT_READY"
        if serviceErrorCode:
            auditLog("auth.signup", email, False, {"reason": serviceErrorCode.lower()})
            return None, serviceErrorCode
        auditLog("auth.signup", email, False, {"reason": "exception"})
        logger.error(f"signup failed: error={type(e).__name__}")
        return None, "AUTH_500_SIGNUP_FAILED"


@transaction("main_db")
async def signupInTransaction(name: str, email: str, password: str) -> dict:
    """
    설명: 회원가입 DB 생성 트랜잭션 내부 단계
    반환값: 성공 결과 dict
    갱신일: 2026-06-24
    """
    db = DB.getManager()
    if not db:
        raise ServiceError("AUTH_503_DB_NOT_READY")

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
        raise ServiceError("AUTH_500_SIGNUP_FAILED")
    createdUser = convertKeysToCamelCase(created)
    return {
        "userId": createdUser.get("userId") or email,
        "userNm": createdUser.get("userNm") or name,
    }


@transaction("main_db")
async def ensureSeedUser(payload: dict) -> dict:
    """
    설명: 명시적으로 실행되는 데모/샘플 사용자 시드 upsert 수행
    반환값: action/userId/userNm/roleCd를 포함한 시드 결과 dict
    실패 동작: 입력 오류와 DB 미준비를 ServiceError로 반환
    갱신일: 2026-04-08
    """
    if not isinstance(payload, dict):
        raise ServiceError("AUTH_422_INVALID_INPUT")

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

    db = DB.getManager()
    if not db:
        raise ServiceError("AUTH_503_DB_NOT_READY")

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


def session(payload: dict) -> dict:
    """
    설명: 세션 조회 원본 payload를 authenticated 중심 표준 결과 형태로 정규화하 매퍼
    반환값: authenticated/userId/name 필드를 갖는 세션 결과 dict
    갱신일: 2026-02-22
    """
    userId = (payload or {}).get("userId")
    name = (payload or {}).get("name")
    authed = bool(userId)
    result: dict[str, object] = {"authenticated": authed}
    if authed:
        result.update({"userId": userId, "name": name})
    return result


def csrf(_: dict | None = None) -> dict:
    """
    설명: 프런트 초기 연동용 임시 CSRF 응답 payload 생성 유틸
    반환값: uuid 기반 csrf 토큰 dict
    갱신일: 2026-02-22
    """
    return {"csrf": uuid.uuid4().hex}


async def refresh(refreshToken: str) -> dict | None:
    """
    설명: refresh 토큰 회전 정책으로 새 Access/Refresh 토큰 발급
    반환값: 재발급 토큰 payload dict 또는 실패 시 None
    갱신일: 2026-02-22
    """
    payload = decodeRefreshTokenPayload(refreshToken)
    if not payload:
        auditLog("auth.refresh", None, False, {"reason": "invalid_refresh"})
        return None
    username, jti, authVersion = payload["sub"], payload["jti"], payload["authVersion"]
    remember = bool(payload.get("remember"))
    manager = getTokenStateManager()
    graceStore = RefreshGraceStore(manager)
    try:
        if BFF_FAMILY_CLAIM in payload:
            await rejectBffRefresh(manager, payload)
            return None
        async with manager.transaction():
            if await readUserAuthVersion(username) != authVersion:
                auditLog("auth.refresh", username, False, {"reason": "auth_version_mismatch"})
                return None
            nowMs = readCurrentEpochMs()
            expiry = extractExpiryMs(payload, nowMs)
            if expiry <= nowMs:
                return None
            await manager.executeQuery("auth.deleteExpiredTokenState", {"nowMs": nowMs})
            claimed = await manager.fetchOneQuery(
                "auth.claimRefresh", {"stateType": TOKEN_STATE_REVOKED, "tokenJti": jti, "expiresAtMs": expiry},
            )
            if claimed is None:
                if AuthConfig.refreshGraceMs <= 0:
                    return None
                replay = await graceStore.read(jti, datetime.fromtimestamp(readCurrentEpochMs() / 1000, timezone.utc))
                if replay is None:
                    auditLog("auth.refresh", username, False, {"reason": "reused_token"})
                    return None
            else:
                nowDt = datetime.fromtimestamp(nowMs / 1000, timezone.utc)
                replay = RefreshReplay.create(nowDt)
                await graceStore.save(jti, replay, nowDt, datetime.fromtimestamp(expiry / 1000, timezone.utc))
            result = issueTokens(username, remember, authVersion, replay=replay)
    except (ServiceError, SQLAlchemyError) as error:
        raise RuntimeError("token state store unavailable") from error
    auditLog("auth.refresh", username, True, {"grace": claimed is None})
    return result


async def revokeRefreshToken(refreshToken: str | None) -> None:
    """Idempotently revoke the refresh token and remove its replay descriptor."""
    if not refreshToken:
        return
    payload = decodeRefreshTokenPayload(refreshToken)
    if not payload or BFF_FAMILY_CLAIM in payload:
        return
    manager = getTokenStateManager()
    try:
        async with manager.transaction():
            await manager.executeQuery("auth.revokeRefresh", {
                "stateType": TOKEN_STATE_REVOKED,
                "tokenJti": payload["jti"],
                "expiresAtMs": extractExpiryMs(payload, readCurrentEpochMs()),
            })
            await RefreshGraceStore(manager).discard(payload["jti"])
    except (ServiceError, SQLAlchemyError) as error:
        raise RuntimeError("token state store unavailable") from error
    auditLog("auth.logout", payload["sub"], True)


async def authenticateUser(payload: dict) -> tuple[dict | None, str | None]:
    """
    설명: 로그인 payload에서 자격 증명 확인 후 사용자 도메인 객체를 조회하는 인증 단계
    반환값: (인증 사용자 dict, username) 또는 (None, None)
    갱신일: 2026-02-22
    """
    if not isinstance(payload, dict):
        return None, None
    username = normalizeLoginUsername(payload.get("username"))
    password = payload.get("password")
    if not isinstance(username, str) or not isinstance(password, str):
        return None, None
    db = DB.getManager()
    if not db:
        raise ServiceError("AUTH_503_DB_NOT_READY")
    try:
        user = await db.fetchOneQuery("auth.userByUsername", {"u": username})
    except Exception as error:
        if resolveServiceErrorCode(error) == "DB_NOT_READY":
            raise ServiceError("AUTH_503_DB_NOT_READY") from error
        raise
    authUser = convertKeysToCamelCase(user) if user else {}
    passwordHash = authUser.get("passwordHash") or authUser.get("userPw")
    if not await verifyPassword(password, passwordHash if isinstance(passwordHash, str) else None):
        return None, None
    authUser.pop("userPw", None)
    authUser.pop("passwordHash", None)
    canonicalUserId = authUser.get("userId")
    if isinstance(canonicalUserId, str) and canonicalUserId.strip():
        return authUser, canonicalUserId.strip()
    return authUser, username


async def readUserAuthVersion(username: str) -> int | None:
    db = DB.getManager()
    if not db:
        return None
    row = await db.fetchOneQuery("auth.userAuthVersion", {"userId": username})
    if not row:
        return None
    user = convertKeysToCamelCase(row)
    return normalizeAuthVersion(user.get("authVersion"))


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
        "authVersion": normalizeAuthVersion(authVersion),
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
