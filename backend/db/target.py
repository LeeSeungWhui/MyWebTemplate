"""Resolve and guard migration and seed database targets before connecting."""

import re
from configparser import RawConfigParser, SectionProxy
from pathlib import Path

from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

from lib.Config import backendDir, ensureAllowedDatabaseTarget


def guardedDatabaseUrl(
    dbType: str, database: str | None, url: URL, config: RawConfigParser | None = None
) -> URL:
    """Use the exact name or canonical SQLite file that the driver will open."""
    if dbType == "sqlite" and database and database != ":memory:":
        if any(delimiter in database for delimiter in "?#%") or database.startswith(
            "file:"
        ):
            raise RuntimeError("SQLite target must be a plain file path.")
        database = str((Path(backendDir()) / database).resolve())
    driver = ensureAllowedDatabaseTarget(dbType, database, config)
    return url.set(drivername=driver, database=database)


def configuredDatabaseUrl(section: SectionProxy) -> URL:
    """Apply the DB guard to one explicitly selected configuration section."""
    dbType = section.get("type", "").strip().lower()
    database = section.get("database", "").strip()
    if dbType != "sqlite" and any(delimiter in database for delimiter in "/?#%"):
        raise RuntimeError("Network database target must be a plain database name.")
    return guardedDatabaseUrl(
        dbType,
        database,
        URL.create(
            dbType,
            username=section.get("user") if dbType != "sqlite" else None,
            password=section.get("password") if dbType != "sqlite" else None,
            host=(section.get("host") or "localhost").strip("[]")
            if dbType != "sqlite"
            else None,
            port=section.getint("port", fallback=5432) if dbType != "sqlite" else None,
        ),
        section.parser,
    )


def explicitDatabaseUrl(rawUrl: str | URL) -> URL:
    """Reject ambiguous URL options that could override the guarded DB name or file."""
    try:
        url = make_url(rawUrl)
    except (ArgumentError, ValueError):
        raise RuntimeError("Invalid Alembic database URL.") from None
    if url.query:
        raise RuntimeError(
            "Alembic database URLs must not contain driver query options."
        )
    return guardedDatabaseUrl(url.get_backend_name(), url.database, url)


def quotePostgresqlRole(role: str | None) -> str:
    """Validate a PostgreSQL role before interpolating it as a quoted DDL identifier."""
    if (
        not role
        or len(role) > 63
        or re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", role) is None
    ):
        raise ValueError("Invalid PostgreSQL role identifier.")
    return f'"{role}"'
