"""
파일명: backend/lib/Logger.py
작성자: LSH
갱신일: 2026-12-25
설명: 콘솔·파일 로거 설정. 시각·레벨·요청 ID를 담은 JSON 한 줄 형식
"""

import json
import logging
import os
from typing import Any
from datetime import datetime

from .RequestContext import getRequestId

logger: logging.Logger = logging.getLogger()


def resolveLogLevel() -> int:
    """설명: LOG_LEVEL을 logging 레벨로 변환. 모르는 값은 INFO. 갱신일: 2026-12-25"""
    raw = str(os.getenv("LOG_LEVEL", "INFO")).strip().upper()
    return getattr(logging, raw, logging.INFO)


class JsonLineFormatter(logging.Formatter):
    """설명: 로그를 JSON 한 줄로 출력하는 포맷터. 갱신일: 2026-12-25"""

    def format(self, record: logging.LogRecord) -> str:
        """
        설명: 레코드에 시각·레벨·요청 ID·예외를 붙여 JSON 한 줄로 직렬화
        처리 규칙: 메시지가 이미 JSON 객체면 병합하고, 아니면 msg에 문자열로 담는다
        갱신일: 2026-12-25
        """
        payload: dict[str, Any] = {}
        msg = record.getMessage()

        if isinstance(msg, str):
            raw = msg.strip()
            if raw.startswith("{") and raw.endswith("}"):
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, dict):
                        payload.update(parsed)
                    else:
                        payload["msg"] = msg
                except Exception:
                    payload["msg"] = msg
            else:
                payload["msg"] = msg
        else:
            payload["msg"] = str(msg)

        payload.setdefault("ts", int(record.created * 1000))
        payload.setdefault("level", record.levelname)
        payload.setdefault("logger", record.name)

        rid = None
        try:
            rid = getRequestId()
        except Exception:
            rid = None
        if rid and "requestId" not in payload:
            payload["requestId"] = rid

        if record.exc_info:
            try:
                payload["exc"] = self.formatException(record.exc_info)
            except Exception:
                payload["exc"] = "exception"

        return json.dumps(payload, ensure_ascii=False)


def _attachFileHandler(targetLogger: logging.Logger, logLevel: int, formatter: logging.Formatter) -> None:
    """
    설명: 파일 핸들러를 best-effort로 연결. 디렉터리/파일 권한이 없으면 콘솔만 사용한다.
    갱신일: 2026-06-22
    """
    for handler in targetLogger.handlers:
        if getattr(handler, "_myweb_file_handler", False):
            handler.setLevel(logLevel)
            handler.setFormatter(formatter)
            return

    logDir = os.getenv("LOG_DIR", "logs")
    try:
        os.makedirs(logDir, exist_ok=True)
        logFilename = os.path.join(logDir, f"{datetime.now().strftime('%Y%m%d_%H%M%S')}.log")
        fileHandler = logging.FileHandler(logFilename, encoding="utf-8")
        setattr(fileHandler, "_myweb_file_handler", True)
        fileHandler.setLevel(logLevel)
        fileHandler.setFormatter(formatter)
        targetLogger.addHandler(fileHandler)
    except OSError:
        return


def configureLogger() -> None:
    """
    설명: 콘솔 핸들러를 연결하고, 쓰기 가능하면 LOG_DIR에 로그 파일을 추가. 다시 불러도 핸들러는 늘지 않는다
    처리 규칙: import에는 부작용이 없다. 앱 lifespan과 CLI 진입점이 직접 호출
    갱신일: 2026-12-25
    """
    logLevel = resolveLogLevel()
    logger.setLevel(logLevel)
    jsonFormatter = JsonLineFormatter()

    consoleHandler = next(
        (handler for handler in logger.handlers if getattr(handler, "_myweb_console_handler", False)), None,
    )
    if consoleHandler is None:
        consoleHandler = logging.StreamHandler()
        setattr(consoleHandler, "_myweb_console_handler", True)
        logger.addHandler(consoleHandler)
    consoleHandler.setLevel(logLevel)
    consoleHandler.setFormatter(jsonFormatter)

    _attachFileHandler(logger, logLevel, jsonFormatter)
