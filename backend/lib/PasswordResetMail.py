"""
파일명: backend/lib/PasswordResetMail.py
작성자: LSH
갱신일: 2026-12-25
설명: 비밀번호 재설정 링크 생성과 SMTP 발송
"""

from __future__ import annotations

from configparser import ConfigParser, SectionProxy
from dataclasses import dataclass
from email.message import EmailMessage
import smtplib
import ssl
from urllib.parse import urlencode, urlparse


@dataclass(frozen=True)
class PasswordResetMailConfig:
    """설명: 검사를 마친 재설정 메일 설정. 기본값은 발송하지 않음. 갱신일: 2026-12-25"""
    enabled: bool = False
    publicOrigin: str = ""
    smtpHost: str = ""
    smtpPort: int = 587
    smtpUsername: str = ""
    smtpPassword: str = ""
    fromAddress: str = ""
    useTls: bool = True
    useSsl: bool = False


class SmtpPasswordResetSender:
    """설명: SMTP로 재설정 안내 메일을 보내는 발송기. 갱신일: 2026-12-25"""
    def __init__(self, config: PasswordResetMailConfig):
        self.config = config

    def send(self, recipient: str, resetLink: str) -> None:
        """설명: 설정에 따라 SMTPS·STARTTLS·평문으로 접속해 링크를 발송. 접속과 발송 실패는 그대로 전파. 갱신일: 2026-12-25"""
        message = EmailMessage()
        message["Subject"] = "비밀번호 재설정 안내"
        message["From"] = self.config.fromAddress
        message["To"] = recipient
        message.set_content(
            "아래 링크에서 30분 이내에 비밀번호를 재설정해 주세요.\n\n"
            f"{resetLink}\n\n"
            "본인이 요청하지 않았다면 이 메일을 무시하세요."
        )

        tlsContext = ssl.create_default_context()
        host, port = self.config.smtpHost, self.config.smtpPort
        smtpClient = (
            smtplib.SMTP_SSL(host=host, port=port, timeout=10, context=tlsContext)
            if self.config.useSsl
            else smtplib.SMTP(host=host, port=port, timeout=10)
        )
        with smtpClient as smtp:
            if self.config.useTls and not self.config.useSsl:
                smtp.starttls(context=tlsContext)
            if self.config.smtpUsername:
                smtp.login(self.config.smtpUsername, self.config.smtpPassword)
            smtp.send_message(message)


mailConfig = PasswordResetMailConfig()
mailSender: SmtpPasswordResetSender | None = None


def _readBoolean(section: SectionProxy, key: str, fallback: bool) -> bool:
    """설명: 설정을 참·거짓으로 해석. 알 수 없는 표기는 오류 없이 거짓으로 본다. 갱신일: 2026-12-25"""
    try:
        return bool(section.getboolean(key, fallback=fallback))
    except Exception:
        raw = str(section.get(key, str(fallback)) if section else fallback).strip().lower()
        return raw in {"1", "true", "yes", "on"}


def _normalizePublicOrigin(value: str, *, requireHttps: bool) -> str:
    """
    설명: 메일 링크의 기준이 될 공개 주소를 검사하고 끝의 빗금을 제거
    실패 동작: 경로나 계정 정보가 붙었거나 운영에서 HTTPS가 아니면 ValueError
    갱신일: 2026-12-25
    """
    raw = str(value or "").strip().rstrip("/")
    parsed = urlparse(raw)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.path not in {"", "/"}
        or parsed.params
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("PASSWORD_RESET public_origin must be one explicit HTTP(S) origin")
    if requireHttps and parsed.scheme != "https":
        raise ValueError("PASSWORD_RESET public_origin must use HTTPS in production")
    return raw


def configurePasswordResetMail(config: ConfigParser, *, runtime: str) -> PasswordResetMailConfig:
    """
    설명: [PASSWORD_RESET] 설정을 검사해 발송기를 준비. 꺼져 있으면 발송기를 비운다
    실패 동작: 필수값 누락, 잘못된 주소와 포트, 운영의 평문 SMTP는 ValueError로 기동을 거부
    갱신일: 2026-12-25
    """
    global mailConfig, mailSender
    section = config["PASSWORD_RESET"] if "PASSWORD_RESET" in config else None
    if section is None or not _readBoolean(section, "enabled", False):
        mailConfig = PasswordResetMailConfig()
        mailSender = None
        return mailConfig

    publicOrigin = str(section.get("public_origin", "") or "").strip()
    smtpHost = str(section.get("smtp_host", "") or "").strip()
    fromAddress = str(section.get("from_address", "") or "").strip()
    if not publicOrigin or not smtpHost or not fromAddress:
        raise ValueError(
            "PASSWORD_RESET enabled requires public_origin, smtp_host, and from_address"
        )
    normalizedRuntime = str(runtime or "").strip().upper()
    publicOrigin = _normalizePublicOrigin(
        publicOrigin,
        requireHttps=normalizedRuntime in {"PROD", "PRODUCTION"},
    )
    try:
        smtpPort = int(section.get("smtp_port", "587"))
    except (TypeError, ValueError) as error:
        raise ValueError("PASSWORD_RESET smtp_port must be an integer") from error
    if smtpPort <= 0 or smtpPort > 65535:
        raise ValueError("PASSWORD_RESET smtp_port is out of range")

    mailConfig = PasswordResetMailConfig(
        enabled=True,
        publicOrigin=publicOrigin,
        smtpHost=smtpHost,
        smtpPort=smtpPort,
        smtpUsername=str(section.get("smtp_username", "") or "").strip(),
        smtpPassword=str(section.get("smtp_password", "") or ""),
        fromAddress=fromAddress,
        useTls=_readBoolean(section, "use_tls", True),
        useSsl=_readBoolean(section, "use_ssl", False),
    )
    if mailConfig.useTls and mailConfig.useSsl:
        raise ValueError("PASSWORD_RESET use_tls and use_ssl cannot both be true")
    if normalizedRuntime in {"PROD", "PRODUCTION"} and not (
        mailConfig.useTls or mailConfig.useSsl
    ):
        raise ValueError("PASSWORD_RESET production SMTP requires TLS or SSL")
    mailSender = SmtpPasswordResetSender(mailConfig)
    return mailConfig


def buildPasswordResetLink(rawToken: str) -> str:
    """설명: 토큰을 서버 로그에 남지 않는 URL fragment에 담은 재설정 링크. 메일이 꺼져 있으면 RuntimeError. 갱신일: 2026-12-25"""
    if not mailConfig.enabled or not mailConfig.publicOrigin:
        raise RuntimeError("password reset mail is not configured")
    return f"{mailConfig.publicOrigin}/reset-password#{urlencode({'token': rawToken})}"


def sendPasswordReset(recipient: str, rawToken: str) -> bool:
    """설명: 재설정 링크를 발송. 메일이 꺼져 있으면 보내지 않고 False. 갱신일: 2026-12-25"""
    if not mailConfig.enabled or mailSender is None:
        return False
    mailSender.send(recipient, buildPasswordResetLink(rawToken))
    return True
