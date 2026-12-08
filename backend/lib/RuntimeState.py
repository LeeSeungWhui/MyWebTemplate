"""Shared configuration policy for the PostgreSQL runtime-state stores."""

import os

from lib.Logger import logger


class RuntimeStateConfigurationError(RuntimeError):
    """An invalid runtime store setting; diagnostics name only the setting."""


def requireRuntimeStateConfiguration(dialectName: str | None = None) -> bytes:
    """Require a state tag key and, when a primary target is known, PostgreSQL."""
    keyName = "MYWEB_STATE_TAG_SECRET"
    try:
        key = os.getenv(keyName, "").encode("utf-8")
    except UnicodeError:
        key = b""
    if len(key) < 32:
        logger.error("invalid runtime state configuration: %s", keyName)
        raise RuntimeStateConfigurationError(f"{keyName} requires at least 32 UTF-8 bytes")
    if dialectName is not None and dialectName != "postgresql":
        logger.error("invalid runtime state configuration: primary database dialect")
        raise RuntimeStateConfigurationError("primary database dialect must be postgresql")
    return key
