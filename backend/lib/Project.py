"""
파일명: backend/lib/Project.py
작성자: LSH
갱신일: 2026-12-25
설명: API, 로컬 설치, 배포 도구가 함께 쓰는 공개 프로젝트 이름과 주소
"""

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
    """설명: 프로젝트 이름과 환경별 공개 주소. 갱신일: 2026-12-25"""
    name: str
    local: dict[str, str]
    live: dict[str, str]


def loadProject(path: Path = DEFAULT_FILE) -> ProjectSettings:
    """
    설명: project.json을 읽어 이름과 환경별 공개 주소를 검사
    실패 동작: 형식이 다르거나 호스트가 겹치면 설정과 nginx 지시문을 만들기 전에 ValueError
    갱신일: 2026-12-25
    """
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
    """설명: 실행 중에는 바뀌지 않는 프로젝트 파일을 경로별로 한 번만 읽음. 갱신일: 2026-12-25"""
    return loadProject(path)


def runtimeProject() -> ProjectSettings:
    """설명: 실행 중인 서버의 프로젝트 정보. MYWEB_PROJECT_FILE이 있으면 그 파일을 읽는다. 갱신일: 2026-12-25"""
    return cachedProject(Path(os.environ.get("MYWEB_PROJECT_FILE", DEFAULT_FILE)).resolve())
