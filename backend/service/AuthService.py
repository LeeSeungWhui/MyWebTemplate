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
from datetime import datetime, timedelta, timezone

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
from lib.Idempotency import runIdempotentWrite
from lib.Logger import logger
from lib.Masking import maskUserIdentifierForLog
from lib import PasswordResetMail
from lib.RefreshGraceStore import RefreshGraceStore, RefreshReplay
from lib.RequestContext import getRequestId
from lib.ServiceError import ServiceError
from lib.Transaction import transaction
from service.BffSessionService import BFF_FAMILY_CLAIM, rejectBffRefresh, revokeUserSessions

PASSWORD_MIN_LENGTH = 8
PASSWORD_RESET_TOKEN_TTL = timedelta(minutes=30)
PASSWORD_RESET_TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")


def readCurrentDt() -> datetime:
    """설명: 토큰 만료와 감사 로그가 함께 쓰는 현재 UTC 시각. 갱신일: 2026-12-25"""
    return datetime.now(timezone.utc)


def auditLog(event: str, username: str | None, success: bool, meta: dict[str, Any] | None = None) -> None:
    """
    설명: 로그인·갱신·로그아웃 같은 인증 이벤트를 JSON 감사 로그로 기록
    처리 규칙: 계정 식별자는 마스킹하고, 기록에 실패해도 인증 흐름을 막지 않는다
    갱신일: 2026-12-25
    """
    try:
        maskedUsername = maskUserIdentifierForLog(username)
        auditEntry: dict[str, Any] = {
            "ts": int(readCurrentDt().timestamp() * 1000),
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
        try:
            logger.info("auth_audit_fallback %s %s %s %s", event, maskUserIdentifierForLog(username), success, meta)
        except Exception:
            pass


def readTokenExpireDt(payload: dict[str, Any]) -> datetime:
    """설명: 검증을 마친 JWT payload의 exp를 UTC 시각으로 변환. 갱신일: 2026-12-25"""
    return datetime.fromtimestamp(payload["exp"], timezone.utc)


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
    """설명: 인증된 사용자의 식별자만 담은 공개 결과. 갱신일: 2026-12-25"""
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
    """설명: 원문 대신 저장할 재설정 토큰의 SHA-256. 갱신일: 2026-12-25"""
    return hashlib.sha256(rawToken.encode("utf-8")).hexdigest()


@transaction()
async def createPasswordResetTokenInTransaction(
    email: str,
    tokenHashId: str,
    insertDt: datetime,
    expireDt: datetime,
) -> str | None:
    """
    설명: 사용자 행을 잠그고 남은 토큰을 무효로 바꾼 뒤 새 토큰의 해시를 저장
    반환값: 메일을 받을 주소. 계정이 없으면 아무것도 쓰지 않고 None
    갱신일: 2026-12-25
    """
    db = DB.requireManager()
    user = await db.fetchOneQuery("auth.userForPasswordReset", {"email": email})
    if not user:
        return None
    userId = user["userId"]
    await db.executeQuery(
        "auth.supersedePasswordResetTokens",
        {"userId": userId, "useDt": insertDt},
    )
    await db.executeQuery(
        "auth.insertPasswordResetToken",
        {
            "tokenHashId": tokenHashId,
            "userId": userId,
            "insertDt": insertDt,
            "expireDt": expireDt,
        },
    )
    return user["emailTxt"].strip().lower()


def deliverPasswordResetMail(recipient: str, rawToken: str) -> bool:
    """설명: 재설정 메일을 발송. 메일이 꺼져 있으면 보내지 않고 False. 갱신일: 2026-12-25"""
    return PasswordResetMail.sendPasswordReset(recipient, rawToken)


async def processPasswordResetRequest(email: str) -> None:
    """
    설명: 응답을 보낸 뒤 토큰을 저장하고, 커밋이 끝나면 별도 스레드에서 메일을 발송
    실패 동작: 모든 예외를 로그로만 남긴다. 계정 존재와 발송 결과는 요청자에게 드러나지 않는다
    갱신일: 2026-12-25
    """
    rawToken = secrets.token_urlsafe(32)
    tokenHashId = hashPasswordResetToken(rawToken)
    nowDt = readCurrentDt()
    try:
        recipient = await createPasswordResetTokenInTransaction(
            email,
            tokenHashId,
            nowDt,
            nowDt + PASSWORD_RESET_TOKEN_TTL,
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
    useDt: datetime,
) -> bool:
    """
    설명: 사용자 행을 잠그고 현재 비밀번호를 확인한 뒤 해시와 인증 버전을 갱신
    부작용: 남은 재설정 토큰을 무효로 바꾸고 Web 세션을 모두 폐기
    반환값: 계정이 없거나 현재 비밀번호가 다르면 아무것도 쓰지 않고 False
    갱신일: 2026-12-25
    """
    db = DB.requireManager()
    lockedUser = await db.fetchOneQuery(
        "auth.userForPasswordChange",
        {"userId": userId},
    )
    if not lockedUser or not await verifyPassword(currentPassword, lockedUser["passwordHashTxt"]):
        return False
    updated = await db.fetchOneQuery(
        "auth.updatePasswordAndAuthVersion",
        {"userId": userId, "passwordHashTxt": await hashPassword(newPassword)},
    )
    if not updated:
        raise RuntimeError("locked user row was not updated")
    await db.executeQuery(
        "auth.supersedePasswordResetTokens",
        {"userId": userId, "useDt": useDt},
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
    changed = await changePasswordInTransaction(canonicalUserId, currentPassword, newPassword, readCurrentDt())
    if not changed:
        auditLog("auth.password_change", canonicalUserId, False, {"reason": "current_password_invalid"})
        raise ServiceError("AUTH_400_CURRENT_PASSWORD_INVALID")
    auditLog("auth.password_change", canonicalUserId, True, {"changed": True})
    return {"changed": True}


@transaction()
async def completePasswordResetInTransaction(tokenHashId: str, newPassword: str, nowDt: datetime) -> bool:
    """
    설명: 사용자 행을 잠근 뒤 토큰을 한 번만 소비하고 해시와 인증 버전을 갱신
    부작용: 이 계정의 Web 세션을 모두 폐기
    반환값: 만료됐거나 이미 쓴 토큰이면 아무것도 쓰지 않고 False
    갱신일: 2026-12-25
    """
    db = DB.requireManager()
    owner = await db.fetchOneQuery(
        "auth.passwordResetTokenOwner",
        {"tokenHashId": tokenHashId, "nowDt": nowDt},
    )
    if not owner:
        return False
    userId = owner["userId"]
    lockedUser = await db.fetchOneQuery(
        "auth.userForPasswordResetById",
        {"userId": userId},
    )
    if not lockedUser:
        return False
    consumed = await db.fetchOneQuery(
        "auth.consumePasswordResetToken",
        {"tokenHashId": tokenHashId, "useDt": nowDt},
    )
    if not consumed:
        return False
    if consumed["userId"] != userId:
        raise ServiceError("AUTH_400_RESET_INVALID_OR_EXPIRED")
    updated = await db.fetchOneQuery(
        "auth.updatePasswordAndAuthVersion",
        {"userId": userId, "passwordHashTxt": await hashPassword(newPassword)},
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

    if not await completePasswordResetInTransaction(hashPasswordResetToken(rawToken), newPassword, readCurrentDt()):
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
    """설명: 저장 실패가 이미 있는 계정과의 UNIQUE 충돌인지 판별. 갱신일: 2026-12-25"""
    return DB.isUniqueViolationError(error)


async def signup(payload: dict, idempotencyKey: str | None = None) -> dict:
    """
    설명: 회원가입 입력을 검증하고 멱등 처리로 계정을 한 번만 생성
    실패 동작: 입력 오류는 AUTH_422_INVALID_INPUT, 이미 있는 계정은 AUTH_409_USER_EXISTS. 원인은 감사 로그에 남기고 그대로 전파
    갱신일: 2026-12-25
    """
    rawName = payload.get("userNm")
    rawEmail = payload.get("emailTxt")
    rawPassword = payload.get("password")
    if not isinstance(rawName, str) or not isinstance(rawEmail, str) or not isinstance(rawPassword, str):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    userNm = rawName.strip()
    emailTxt = rawEmail.strip().lower()
    password = rawPassword
    if len(userNm) < 2 or len(password) < PASSWORD_MIN_LENGTH or not isUtf8Password(password) or not isValidEmail(emailTxt):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    try:
        result = await runIdempotentWrite(
            "auth.signup", idempotencyKey, {"userNm": userNm, "emailTxt": emailTxt, "password": password},
            lambda: signupInTransaction(userNm, emailTxt, password), accept=checkSignupResult, sensitive=True,
        )
    except Exception as error:
        reason = error.code.lower() if isinstance(error, ServiceError) else "exception"
        auditLog("auth.signup", emailTxt, False, {"reason": reason})
        raise
    auditLog("auth.signup", emailTxt, True, {})
    return result


def checkSignupResult(result: dict) -> None:
    """설명: 새 가입 결과와 재생 결과가 공개 계약과 같은지 커밋 전에 검사. 실패는 값 없는 ValueError. 갱신일: 2026-12-25"""
    if result.keys() != {"userId", "userNm"} or not all(isinstance(value, str) and value for value in result.values()):
        raise ValueError("Invalid signup result")


async def signupInTransaction(userNm: str, emailTxt: str, password: str) -> dict:
    """
    설명: 중복을 확인하고 계정 한 행을 저장. runIdempotentWrite가 연 트랜잭션 안에서만 사용
    반환값: 가입 결과 dict
    갱신일: 2026-12-25
    """
    db = DB.requireManager()

    exists = await db.fetchOneQuery("auth.userByUsername", {"userId": emailTxt})
    if exists:
        raise ServiceError("AUTH_409_USER_EXISTS")

    passwordHash = await hashPassword(password)
    try:
        await db.executeQuery(
            "auth.insertUser",
            {
                "userId": emailTxt,
                "passwordHashTxt": passwordHash,
                "userNm": userNm,
                "emailTxt": emailTxt,
                "roleCd": "user",
            },
        )
    except Exception as insertError:
        if isDuplicateUserConstraintError(insertError):
            raise ServiceError("AUTH_409_USER_EXISTS") from insertError
        raise
    created = await db.fetchOneQuery("auth.userByUsername", {"userId": emailTxt})
    if not created:
        raise RuntimeError("inserted user row was not found")
    return {"userId": created["userId"], "userNm": created["userNm"]}


@transaction()
async def ensureSeedUser(payload: dict) -> dict:
    """
    설명: 시드 스크립트가 직접 실행할 때만 데모 계정을 추가하거나 갱신
    실패 동작: 입력 오류는 AUTH_422_INVALID_INPUT, DB 미준비는 DB_503_NOT_READY
    반환값: 추가·갱신 여부를 알리는 action과 계정 정보. 비밀번호 해시는 담지 않는다
    갱신일: 2026-12-25
    """
    rawName = payload.get("userNm")
    rawEmail = payload.get("emailTxt")
    rawPassword = payload.get("password")
    rawRole = payload.get("roleCd")

    if not isinstance(rawName, str) or not isinstance(rawEmail, str) or not isinstance(rawPassword, str):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    userNm = rawName.strip()
    emailTxt = rawEmail.strip().lower()
    password = rawPassword
    roleCd = rawRole.strip() if isinstance(rawRole, str) and rawRole.strip() else "user"

    if len(userNm) < 2 or len(password) < PASSWORD_MIN_LENGTH or not isUtf8Password(password) or not isValidEmail(emailTxt):
        raise ServiceError("AUTH_422_INVALID_INPUT")

    db = DB.requireManager()

    userParams = {
        "userId": emailTxt,
        "passwordHashTxt": await hashPassword(password),
        "userNm": userNm,
        "emailTxt": emailTxt,
        "roleCd": roleCd,
    }
    existing = await db.fetchOneQuery("auth.userByUsername", {"userId": emailTxt})
    if existing:
        await db.executeQuery("auth.updateUserSeed", userParams)
        action = "updated"
    else:
        await db.executeQuery("auth.insertUser", userParams)
        action = "inserted"

    return {
        "action": action,
        "userId": emailTxt,
        "userNm": userNm,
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
        await rejectBffRefresh(payload)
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
    nowDt = readCurrentDt()
    expireDt = readTokenExpireDt(payload)
    if expireDt <= nowDt:
        raise ServiceError("AUTH_401_REFRESH_INVALID")
    await manager.executeQuery("auth.deleteExpiredTokenRevocations", {"nowDt": nowDt})
    claimed = await manager.fetchOneQuery("auth.claimRefresh", {"tokenJtiId": jti, "expireDt": expireDt})
    if claimed is None:
        replay = None
        if AuthConfig.refreshGraceMs > 0:
            replay = await graceStore.read(jti, readCurrentDt())
        if replay is None:
            auditLog("auth.refresh", username, False, {"reason": "reused_token"})
            raise ServiceError("AUTH_401_REFRESH_INVALID")
    else:
        replay = RefreshReplay.create(nowDt)
        await graceStore.save(jti, replay, nowDt, expireDt)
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
        "tokenJtiId": payload["jti"],
        "expireDt": readTokenExpireDt(payload),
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
        user = await DB.requireManager().fetchOneQuery("auth.userByUsername", {"userId": username})
    except ServiceError as error:
        auditLog("auth.login", username, False, {"reason": error.code.lower()})
        raise
    if not await verifyPassword(credentials["password"], user["passwordHashTxt"] if user else None) or user is None:
        auditLog("auth.login", username, False, {"reason": "invalid_credentials"})
        raise ServiceError("AUTH_401_INVALID")
    return user["userId"], user["authVersionCnt"]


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
    설명: 계정에 묶인 액세스·리프레시 토큰 쌍을 발급
    처리 규칙: replay를 주면 처음 발급한 시각·수명·jti를 써서 같은 토큰을 다시 만든다
    갱신일: 2026-12-25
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
