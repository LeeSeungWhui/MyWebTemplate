"""
파일명: backend/lib/Auth.py
작성자: LSH
갱신일: 2026-12-26
설명: JWT 발급/검증과 인증 공통 설정
"""

import asyncio
import os
import uuid
from configparser import ConfigParser
from datetime import datetime, timezone
from math import isfinite

import jwt
from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordBearer
from jwt import PyJWTError as JWTError
from lib.Logger import logger
from lib import Database as DB
from lib.Config import resolveRuntimeMode
from lib.ServiceError import ServiceError
from pydantic import BaseModel
from pwdlib import PasswordHash
from pwdlib.exceptions import PwdlibError
from pwdlib.hashers.argon2 import Argon2Hasher

_PASSWORD_HASH = PasswordHash((Argon2Hasher(),))
# 새로 저장하는 해시와 비용이 같은 Argon2id 더미. 계정이 없을 때도 같은 시간이 걸리게 한다.
_DUMMY_HASH = "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRmb3J0ZXN0cw$YWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWE"


def isUtf8Password(value: str) -> bool:
    """설명: UTF-8로 바꿀 수 없는 비밀번호를 해시 함수에 넘기기 전에 가려냄. 갱신일: 2026-12-25"""
    try:
        value.encode("utf-8")
    except UnicodeError:
        return False
    return True


async def hashPassword(plain: str) -> str:
    """설명: 이벤트 루프를 막지 않도록 별도 스레드에서 Argon2id 해시를 생성. 갱신일: 2026-12-25"""
    return await asyncio.to_thread(_PASSWORD_HASH.hash, plain.encode("utf-8"))


async def verifyPassword(plain: str, stored: str | None) -> bool:
    """
    설명: 비밀번호를 저장된 Argon2id 해시와 대조
    처리 규칙: 해시가 없어도 같은 비용의 더미를 검사해 응답 시간으로 계정 존재를 드러내지 않는다
    실패 동작: 손상된 해시는 종류만 로그에 남기고 False
    갱신일: 2026-12-25
    """
    if not isUtf8Password(plain):
        return False
    candidate = stored if stored and stored.startswith("$argon2id$") else None
    try:
        matches = await asyncio.to_thread(_PASSWORD_HASH.verify, plain.encode("utf-8"), candidate or _DUMMY_HASH)
    except (ValueError, PwdlibError) as error:
        logger.warning("password hash verification failed: %s", type(error).__name__)
        return False
    return candidate is not None and matches


AUTH_TEST_RUNTIMES = frozenset({"TEST", "CI"})
AUTH_CLOCK_SKEW_SECONDS = 60
ACCESS_TOKEN_EXPIRE_MAX_MINUTES = 24 * 60
REFRESH_TOKEN_EXPIRE_MAX_MINUTES = 90 * 24 * 60


class Token(BaseModel):
    """설명: 발급한 JWT와 남은 수명(초). 갱신일: 2026-12-25"""
    accessToken: str
    tokenType: str = "bearer"
    expiresIn: int


class TokenData(BaseModel):
    """설명: 인증을 통과한 요청의 사용자 식별자. 갱신일: 2026-12-25"""
    username: str | None = None


class AuthConfig:
    """설명: 기동할 때 한 번 정해지는 프로세스 공통 JWT 정책. 검사를 거치는 initConfig로만 바꾼다. 갱신일: 2026-12-26"""
    secretKey: str | None = None
    algorithm: str = "HS256"
    accessTokenExpireMinutes: int = 60
    refreshTokenExpireMinutes: int = 60 * 24 * 7

    # 회전 직후 같은 리프레시 토큰의 재시도(동시 탭, 네트워크 재전송)를 허용하는 시간(ms)
    refreshGraceMs: int = 30_000
    tokenEnable: bool = True
    strictSecretValidation: bool = False
    runtime: str = "DEV"

    @classmethod
    def initConfig(
        cls,
        secretKey: str,
        accessExpireMinutes: int = 60,
        refreshExpireMinutes: int = 60 * 24 * 7,
        refreshGraceMs: int = 30_000,
        tokenEnable: bool = True,
        strictSecretValidation: bool | None = None,
        runtime: str = "DEV",
        allowWeakAuthSecret: bool = False,
    ):
        """
        설명: 인증 토큰 만료/보안 강제 옵션을 전역 설정에 반영
        부작용: AuthConfig 클래스 전역 속성(secret/expire/security 정책)이 모두 갱신
        갱신일: 2026-12-26
        """
        normalizedRuntime, resolvedStrictSecretValidation = resolveAuthRuntimePolicy(
            runtime=runtime,
            tokenEnable=tokenEnable,
            allowWeakAuthSecret=allowWeakAuthSecret,
        )
        if (
            strictSecretValidation is not None
            and bool(strictSecretValidation) != resolvedStrictSecretValidation
        ):
            raise ValueError("AUTH strict secret policy does not match runtime policy")
        if resolvedStrictSecretValidation and not isStrongAuthSecret(secretKey):
            raise ValueError("AUTH secret_key does not meet the required strength policy")

        validatedAccessExpireMinutes = validateAuthExpireMinutes(
            accessExpireMinutes,
            tokenType="access",
        )
        validatedRefreshExpireMinutes = validateAuthExpireMinutes(
            refreshExpireMinutes,
            tokenType="refresh",
        )

        cls.secretKey = secretKey
        cls.accessTokenExpireMinutes = validatedAccessExpireMinutes
        cls.refreshTokenExpireMinutes = validatedRefreshExpireMinutes
        cls.refreshGraceMs = int(refreshGraceMs or 0)
        cls.tokenEnable = tokenEnable
        cls.strictSecretValidation = resolvedStrictSecretValidation
        cls.runtime = normalizedRuntime

# OpenAPI 문서용 tokenUrl은 Bearer 토큰(JSON 계약) 로그인 엔드포인트와 일치시킨다.
oauth2Scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/app/login", auto_error=False)


def isStrongAuthSecret(secretKey: str | None) -> bool:
    """
    설명: 운영용 JWT 시크릿 강도(길이/금지 키워드/문자 다양성) 평가
    반환값: 보안 기준을 만족하면 True, 아니면 False
    갱신일: 2026-02-24
    """
    raw = str(secretKey or "").strip()
    if len(raw) < 32:
        return False
    forbidden = {
        "replace-with-strong-random-secret",
        "changeme",
        "change-me",
        "secret",
        "default",
        "test-secret-key",
        "password",
    }
    if raw.lower() in forbidden:
        return False

    hasLower = any(ch.islower() for ch in raw)
    hasUpper = any(ch.isupper() for ch in raw)
    hasDigit = any(ch.isdigit() for ch in raw)
    hasPunct = any(not ch.isalnum() for ch in raw)
    score = sum([hasLower, hasUpper, hasDigit, hasPunct])
    return score >= 3


def resolveAuthRuntimePolicy(
    *,
    runtime: str,
    tokenEnable: bool,
    allowWeakAuthSecret: bool = False,
) -> tuple[str, bool]:
    """
    설명: 인증 비활성화와 약한 secret 예외를 TEST/CI로 제한하고 strict 여부를 계산
    반환값: 정규화된 runtime과 strict secret 검증 여부
    갱신일: 2026-07-11
    """
    normalizedRuntime = str(runtime or "").strip().upper() or "DEV"
    isTestRuntime = normalizedRuntime in AUTH_TEST_RUNTIMES
    if not tokenEnable and not isTestRuntime:
        raise ValueError("AUTH token_enable=false is allowed only in TEST or CI")
    if allowWeakAuthSecret and not isTestRuntime:
        raise ValueError("ALLOW_WEAK_AUTH_SECRET is allowed only in TEST or CI")
    return normalizedRuntime, bool(tokenEnable and not isTestRuntime)


def validateAuthExpireMinutes(value: object, *, tokenType: str) -> int:
    """
    설명: access/refresh 토큰 만료 분 값을 양수 정수와 타입별 상한으로 검증
    반환값: 검증된 만료 분 정수
    갱신일: 2026-07-11
    """
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"AUTH {tokenType} expiry must be an integer number of minutes")
    if tokenType == "access":
        maximum = ACCESS_TOKEN_EXPIRE_MAX_MINUTES
    elif tokenType == "refresh":
        maximum = REFRESH_TOKEN_EXPIRE_MAX_MINUTES
    else:
        raise ValueError("AUTH token type must be access or refresh")
    if value <= 0 or value > maximum:
        raise ValueError(
            f"AUTH {tokenType} expiry must be between 1 and {maximum} minutes"
        )
    return value


def parseAuthExpireSeconds(value: object, *, tokenType: str) -> int:
    """
    설명: 설정 파일의 초 단위 만료 값을 분 정렬과 타입별 상한까지 검증해 분으로 변환
    반환값: 검증된 만료 분 정수
    갱신일: 2026-07-11
    """
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"AUTH {tokenType} expiry must be an integer number of seconds")
    if value < 60 or value % 60 != 0:
        raise ValueError(
            f"AUTH {tokenType} expiry must be at least 60 seconds and minute-aligned"
        )
    return validateAuthExpireMinutes(value // 60, tokenType=tokenType)


def configureAuth(config: ConfigParser) -> None:
    """설명: [AUTH] 설정을 검사해 공개 API와 비공개 세션 서버에 같은 JWT 정책을 적용. 잘못된 설정은 기동 거부. 갱신일: 2026-12-26"""
    authConfig = config["AUTH"]
    runtime = resolveRuntimeMode(config)

    try:
        refreshGraceMs = authConfig.getint("refresh_grace_ms", 30_000)
    except ValueError:
        raise ValueError("Invalid AUTH refresh_grace_ms setting.") from None
    secretKey = authConfig.get("secret_key", "")
    tokenEnable = authConfig.getboolean("token_enable", True)
    allowWeakAuthSecretRequested = str(os.getenv("ALLOW_WEAK_AUTH_SECRET", "")).strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }
    try:
        runtime, strictSecretValidation = resolveAuthRuntimePolicy(
            runtime=runtime,
            tokenEnable=tokenEnable,
            allowWeakAuthSecret=allowWeakAuthSecretRequested,
        )
        accessExpireMinutes = parseAuthExpireSeconds(
            authConfig.getint("token_expire", 3600),
            tokenType="access",
        )
        refreshExpireMinutes = parseAuthExpireSeconds(
            authConfig.getint("refresh_expire", 3600 * 24 * 7),
            tokenType="refresh",
        )
    except (TypeError, ValueError) as error:
        raise RuntimeError(f"invalid AUTH configuration: {error}") from error

    if strictSecretValidation and not isStrongAuthSecret(secretKey):
        raise RuntimeError(
            "AUTH secret_key is too weak. Use 32+ chars strong random secret and restart."
        )
    if tokenEnable and not strictSecretValidation and not isStrongAuthSecret(secretKey):
        logger.warning(
            "weak AUTH secret_key allowed for TEST/CI runtime only."
        )
    AuthConfig.initConfig(
        secretKey=secretKey,
        accessExpireMinutes=accessExpireMinutes,
        refreshExpireMinutes=refreshExpireMinutes,
        refreshGraceMs=refreshGraceMs,
        tokenEnable=tokenEnable,
        strictSecretValidation=strictSecretValidation,
        runtime=runtime,
        allowWeakAuthSecret=allowWeakAuthSecretRequested,
    )


def decodeAuthToken(token: str, *, expectedTokenType: str) -> dict:
    """
    설명: access/refresh 공통 JWT 필수 claim, 타입, 미래 iat 경계를 검증
    반환값: 검증되고 subject/jti 공백이 정규화된 JWT payload
    갱신일: 2026-07-11
    """
    secret = AuthConfig.secretKey
    if not secret:
        raise JWTError("auth secret is not configured")
    if expectedTokenType not in {"access", "refresh"}:
        raise JWTError("unsupported token type")

    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=[AuthConfig.algorithm],
            leeway=0,
            options={
                "require": ["exp", "iat", "jti", "sub"],
                # 시계 오차는 iat에만 허용하고 만료 시각은 늘리지 않는다.
                "verify_iat": False,
            },
        )
    except (TypeError, OverflowError) as exc:
        raise JWTError("invalid token claims") from exc
    if payload.get("typ") != expectedTokenType:
        raise JWTError("unexpected token type")

    subject = payload.get("sub")
    tokenJti = payload.get("jti")
    issuedAt = payload.get("iat")
    if not isinstance(subject, str) or not subject.strip():
        raise JWTError("invalid token subject")
    if not isinstance(tokenJti, str) or not tokenJti.strip():
        raise JWTError("invalid token jti")
    if isinstance(issuedAt, bool) or not isinstance(issuedAt, (int, float)):
        raise JWTError("invalid token iat")
    if isinstance(issuedAt, float) and not isfinite(issuedAt):
        raise JWTError("invalid token iat")
    nowTimestamp = datetime.now(timezone.utc).timestamp()
    if issuedAt > nowTimestamp + AUTH_CLOCK_SKEW_SECONDS:
        raise JWTError("token iat is in the future")

    payload["sub"] = subject.strip()
    payload["jti"] = tokenJti.strip()
    authVersion = payload.get("authVersion", 0)
    if isinstance(authVersion, bool) or not isinstance(authVersion, int) or authVersion < 0:
        raise JWTError("invalid auth version")
    payload["authVersion"] = authVersion
    return payload


async def readCurrentAuthVersion(username: str) -> int | None:
    """
    설명: 계정의 현재 인증 버전 조회
    실패 동작: DB 미준비는 인증 실패로 바꾸지 않고 DB_503_NOT_READY로 전파
    반환값: 계정이 없으면 None
    갱신일: 2026-12-25
    """
    row = await DB.requireManager().fetchOneQuery("auth.userAuthVersion", {"userId": username})
    return row["authVersionCnt"] if row else None


def bindAuthUsernameToRequestState(request: Request, username: str | None) -> None:
    """설명: 인증된 사용자 식별자를 request.state.authUsername에 기록. 접근 로그 미들웨어가 읽는다. 갱신일: 2026-12-25"""
    request.state.authUsername = username


def createAccessToken(
    data: dict, *, tokenType: str = "access", expireMinutes: int | None = None,
    issuedAtSec: int | None = None, tokenJti: str | None = None,
    notAfterSec: int | None = None,
) -> Token:
    """
    설명: 서명한 JWT를 발급. tokenType에 따라 액세스·리프레시 수명을 적용
    처리 규칙: notAfterSec을 주면 JWT 만료와 응답 수명을 그 절대 시각으로 제한
    실패 동작: 비밀 키가 없거나 약하면 예외, 절대 시각이 이미 지났으면 ValueError
    갱신일: 2026-12-25
    """
    if not AuthConfig.secretKey:
        raise Exception("SECRET_KEY가 설정되지 않았습니다.")
    if AuthConfig.strictSecretValidation and not isStrongAuthSecret(AuthConfig.secretKey):
        raise Exception("SECRET_KEY가 보안 기준을 충족하지 않습니다.")

    toEncode = data.copy()
    nowSec = int(datetime.now(timezone.utc).timestamp()) if issuedAtSec is None else issuedAtSec
    configuredExpireMinutes = (
        expireMinutes
        if expireMinutes is not None
        else (
            AuthConfig.refreshTokenExpireMinutes
            if tokenType == "refresh"
            else AuthConfig.accessTokenExpireMinutes
        )
    )
    expireMinutes = validateAuthExpireMinutes(
        configuredExpireMinutes,
        tokenType=tokenType,
    )
    expireSec = nowSec + expireMinutes * 60
    if notAfterSec is not None:
        expireSec = min(expireSec, notAfterSec)
        if expireSec <= nowSec:
            raise ValueError("token deadline must follow issuance")

    toEncode.update(
        {
            "exp": expireSec,
            "iat": nowSec,
            "jti": tokenJti or uuid.uuid4().hex,
            "typ": tokenType,
        }
    )

    encodedJwt = jwt.encode(toEncode, AuthConfig.secretKey, algorithm=AuthConfig.algorithm)

    return Token(accessToken=encodedJwt, expiresIn=expireSec - nowSec)


def createRefreshToken(data: dict) -> Token:
    """설명: 설정한 리프레시 수명과 typ=refresh를 적용한 토큰을 발급. 갱신일: 2026-12-25"""
    return createAccessToken(
        data,
        tokenType="refresh",
        expireMinutes=AuthConfig.refreshTokenExpireMinutes,
    )


async def getCurrentUser(request: Request, token: str | None = Depends(oauth2Scheme)) -> TokenData:
    """
    설명: Bearer 토큰을 검증하고 인증된 사용자 식별자 반환
    실패 동작: 토큰 없음·무효·버전 불일치는 AUTH_401_UNAUTHORIZED, 서버 설정 오류와 DB 미준비는 503
    갱신일: 2026-12-25
    """
    if not AuthConfig.tokenEnable:
        if AuthConfig.runtime not in AUTH_TEST_RUNTIMES:
            logger.error("AuthConfig token authentication disabled outside TEST/CI")
            raise ServiceError("AUTH_503_RUNTIME_CONFIG")
        tokenData = TokenData(username="anonymous")
        bindAuthUsernameToRequestState(request, tokenData.username)
        return tokenData

    if not token:
        raise ServiceError("AUTH_401_UNAUTHORIZED")

    secret = AuthConfig.secretKey
    if not secret or (AuthConfig.strictSecretValidation and not isStrongAuthSecret(secret)):
        logger.error("AuthConfig.secretKey is missing or too weak")
        raise ServiceError("AUTH_503_RUNTIME_CONFIG")
    try:
        payload = decodeAuthToken(token, expectedTokenType="access")
    except JWTError as error:
        logger.debug("JWT verification rejected: %s", type(error).__name__)
        raise ServiceError("AUTH_401_UNAUTHORIZED") from error
    if await readCurrentAuthVersion(payload["sub"]) != payload["authVersion"]:
        logger.debug("JWT auth version rejected")
        raise ServiceError("AUTH_401_UNAUTHORIZED")

    tokenData = TokenData(username=payload["sub"])
    bindAuthUsernameToRequestState(request, tokenData.username)
    return tokenData
