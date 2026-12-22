"""Public project identity, shared by the API, local installer and deployment tooling."""

import json
import os
import re
from functools import cache
from pathlib import Path
from typing import TypedDict
from urllib.parse import urlsplit

DEFAULT_FILE = Path(__file__).resolve().parents[2] / "frontend-web" / "project.json"
LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
LOCAL = {
    "core": rf"https://{LABEL}\.localhost:4443",
    "api": r"http://127\.0\.0\.1:4101",
    "showcase": rf"http://{LABEL}\.localhost:4110",
    "dev": rf"https://{LABEL}\.localhost",
}
LOCAL_CORE_DEV_ORIGIN = "http://127.0.0.1:4100"
LIVE = rf"https://(?:{LABEL}\.)+[a-z]{{2,63}}"


class ProjectSettings(TypedDict):
    name: str
    local: dict[str, str]
    live: dict[str, str]


def loadProject(path: Path = DEFAULT_FILE) -> ProjectSettings:
    """Reject ambiguous hosts before generating any config or nginx directives."""
    projectObj = json.loads(path.read_text(encoding="utf-8"))
    name = projectObj.get("name") if isinstance(projectObj, dict) else None
    if not isinstance(name, str) or not re.fullmatch(r"[\w .-]{1,80}", name) or name.strip() != name:
        raise ValueError("Invalid project name")
    hosts = set()
    for env in ("local", "live"):
        origins = projectObj.get(env)
        if not isinstance(origins, dict) or origins.keys() != LOCAL.keys():
            raise ValueError(f"Invalid {env} origin set")
        for key, origin in origins.items():
            if not isinstance(origin, str) or not re.fullmatch(LOCAL[key] if env == "local" else LIVE, origin):
                raise ValueError(f"Invalid {env}.{key} origin")
            host = urlsplit(origin).hostname
            if not host or len(host) > 253 or (env == "live" and host.endswith(".localhost")):
                raise ValueError(f"Invalid {env}.{key} origin")
            if host in hosts:
                raise ValueError(f"Duplicate {env}.{key} host")
            hosts.add(host)
    return projectObj


@cache
def cachedProject(path: Path) -> ProjectSettings:
    """Read each selected deployment descriptor once, without caching direct validation."""
    return loadProject(path)


def runtimeProject() -> ProjectSettings:
    """A standalone API deployment supplies its own copy of the public JSON."""
    return cachedProject(Path(os.environ.get("MYWEB_PROJECT_FILE", DEFAULT_FILE)).resolve())
