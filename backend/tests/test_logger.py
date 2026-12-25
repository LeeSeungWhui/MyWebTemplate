"""
파일명: backend/tests/test_logger.py
설명: JSON 로거 초기화/파일 로그 best-effort 동작 회귀 테스트
"""

import logging
import os
import subprocess
import sys
from pathlib import Path


def testConfigureLoggerDoesNotDuplicateManagedHandlers(monkeypatch):
    from lib import Logger

    testLogger = logging.getLogger("myweb.test.logger.configure")
    testLogger.handlers.clear()

    attachedFileHandlers = []

    def fakeAttachFileHandler(targetLogger, logLevel, formatter):
        for handler in targetLogger.handlers:
            if getattr(handler, "_myweb_file_handler", False):
                handler.setLevel(logLevel)
                handler.setFormatter(formatter)
                return
        fileHandler = logging.NullHandler()
        setattr(fileHandler, "_myweb_file_handler", True)
        fileHandler.setLevel(logLevel)
        fileHandler.setFormatter(formatter)
        targetLogger.addHandler(fileHandler)
        attachedFileHandlers.append(fileHandler)

    monkeypatch.setattr(Logger, "logger", testLogger)
    monkeypatch.setattr(Logger, "_attachFileHandler", fakeAttachFileHandler)

    Logger.configureLogger()
    Logger.configureLogger()

    managedConsoleHandlers = [
        handler for handler in testLogger.handlers if getattr(handler, "_myweb_console_handler", False)
    ]
    managedFileHandlers = [
        handler for handler in testLogger.handlers if getattr(handler, "_myweb_file_handler", False)
    ]
    assert len(managedConsoleHandlers) == 1
    assert len(managedFileHandlers) == 1
    assert len(attachedFileHandlers) == 1


def testAttachFileHandlerSkipsWhenLogDirectoryIsUnavailable(monkeypatch):
    from lib import Logger

    testLogger = logging.getLogger("myweb.test.logger.file")
    testLogger.handlers.clear()

    def raisePermissionError(*args, **kwargs):
        raise PermissionError("logs directory is not writable")

    monkeypatch.setattr(Logger.os, "makedirs", raisePermissionError)

    Logger._attachFileHandler(testLogger, logging.INFO, Logger.JsonLineFormatter())

    assert not [handler for handler in testLogger.handlers if getattr(handler, "_myweb_file_handler", False)]


def testImportingEitherServerCreatesNoLogFileOrHandler(tmp_path):
    """설정 파일을 읽고 앱을 만드는 import만으로는 로그 폴더와 핸들러가 생기지 않아야 한다."""
    script = "import logging, server, internal.BffSessionServer\nassert not logging.getLogger().handlers"
    result = subprocess.run(
        [sys.executable, "-c", script], cwd=Path(__file__).resolve().parents[1], capture_output=True, text=True, timeout=30,
        env={**os.environ, "BACKEND_CONFIG": "config.test.ini", "LOG_DIR": str(tmp_path / "logs")},
    )
    assert result.returncode == 0, result.stderr
    assert not (tmp_path / "logs").exists()
