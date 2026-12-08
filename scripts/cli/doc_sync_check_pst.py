#!/usr/bin/env python3
"""
MyWebTemplate PST 문서 정합성 검사기
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import TypedDict


class DomainConfig(TypedDict):
    name: str
    domain: str
    unit_glob: str
    module_glob: str
    readme: str
    module_index: str
    unit_pattern: re.Pattern[str]


DOMAIN_CONFIGS: tuple[DomainConfig, ...] = (
    {
        "name": "frontend-web",
        "domain": "frontend-web",
        "unit_glob": "frontend-web/units/FE-WEB-*.md",
        "module_glob": "frontend-web/modules/*.md",
        "readme": "frontend-web/README.md",
        "module_index": "frontend-web/modules/index.md",
        "unit_pattern": re.compile(r"^(FE-WEB-[A-Z-]+)-(\d{3})$"),
    },
    {
        "name": "frontend-app",
        "domain": "frontend-app",
        "unit_glob": "frontend-app/units/FE-APP-*.md",
        "module_glob": "frontend-app/modules/*.md",
        "readme": "frontend-app/README.md",
        "module_index": "frontend-app/modules/index.md",
        "unit_pattern": re.compile(r"^(FE-APP-[A-Z-]+)-(\d{3})$"),
    },
    {
        "name": "backend",
        "domain": "backend",
        "unit_glob": "backend/units/BE-*.md",
        "module_glob": "backend/modules/*.md",
        "readme": "backend/README.md",
        "module_index": "backend/modules/index.md",
        "unit_pattern": re.compile(r"^(BE-[A-Z-]+)-(\d{3})$"),
    },
)

UNIT_REQUIRED_KEYS = {
    "id",
    "type",
    "domain",
    "name",
    "spec_status",
    "build_status",
    "verification_status",
    "priority",
    "source_of_truth",
    "owner",
    "updated_at",
    "last_verified_at",
    "required_rules",
    "code_paths",
    "entrypoints",
    "interfaces",
    "verification",
    "links",
}
MODULE_REQUIRED_KEYS = UNIT_REQUIRED_KEYS
UNIT_REQUIRED_HEADINGS = (
    "## 1. 목적",
    "## 2. 사용자 시나리오 한 줄 요약",
    "## 3. 현재 상태",
    "## 4. 목표 상태",
    "## 5. 포함 범위",
    "## 6. 제외 범위",
    "## 7. 필수 규칙 문서",
    "## 8. 관련 코드 경로",
    "## 9. 우선 검토할 기존 자산",
    "## 10. 인터페이스",
    "## 11. 데이터 / 상태 규칙",
    "## 12. 완료 기준",
    "## 13. 검증",
    "## 14. 리뷰 중점",
    "## 15. 예외 / 에러 / 엣지 케이스",
    "## 16. 실행 계약",
    "## 17. 결정 로그",
    "## 18. 관련 문서",
)

ACTIVE_SOURCE_PATHS = ("frontend-web", "backend")
DEFAULT_READY_SET_COMPLETION_PATH = Path("set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md")


def resolve_completion_path(repo_root: Path, docs_root: Path) -> tuple[Path | None, str | None]:
    profile_path = docs_root / "hwi-work-profile.md"
    if profile_path.exists():
        frontmatter, err, _ = parse_frontmatter(profile_path)
        if not err and frontmatter:
            ref = frontmatter.get("ready_set_completion_report")
            if isinstance(ref, str) and ref.strip():
                candidate = (repo_root / ref.strip()).resolve()
                try:
                    candidate.relative_to(repo_root.resolve())
                except ValueError:
                    return None, f"[source-freshness] ready_set_completion_report escapes repo_root: {ref}"
                return candidate, None
    return (docs_root / DEFAULT_READY_SET_COMPLETION_PATH).resolve(), None


def parse_frontmatter(path: Path) -> tuple[dict[str, object] | None, str | None, str]:
    text = path.read_text(encoding="utf-8")
    match = re.match(r"^---\n(.*?)\n---\n?", text, re.DOTALL)
    if not match:
        return None, "frontmatter not found", text

    block = match.group(1)
    body = text[match.end():]
    data: dict[str, object] = {}
    current_list_key: str | None = None
    for raw_line in block.splitlines():
        line = raw_line.rstrip()
        if not line:
            continue
        if line.startswith("  - ") and current_list_key:
            data.setdefault(current_list_key, [])
            casted = data[current_list_key]
            assert isinstance(casted, list)
            casted.append(line[4:].strip())
            continue
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        key = key.strip()
        value = value.strip()
        if value:
            data[key] = value
            current_list_key = None
        else:
            data[key] = []
            current_list_key = key
    return data, None, body


def module_doc_paths(paths: list[Path]) -> list[Path]:
    return [path for path in paths if path.name != "index.md"]


def run_git(repo_root: Path, *args: str) -> bytes:
    completed = subprocess.run(
        ["git", "-C", str(repo_root), *args],
        check=True,
        capture_output=True,
        env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"},
    )
    return completed.stdout


def source_snapshot(repo_root: Path) -> tuple[str, str, str]:
    revision = run_git(repo_root, "rev-parse", "HEAD").decode().strip()
    status = run_git(
        repo_root,
        "status",
        "--porcelain=v1",
        "-z",
        "--untracked-files=all",
        "--",
        *ACTIVE_SOURCE_PATHS,
    )
    diff = run_git(repo_root, "diff", "--binary", "HEAD", "--", *ACTIVE_SOURCE_PATHS)
    cached = run_git(repo_root, "diff", "--binary", "--cached", "--", *ACTIVE_SOURCE_PATHS)
    untracked = run_git(
        repo_root,
        "ls-files",
        "--others",
        "--exclude-standard",
        "-z",
        "--",
        *ACTIVE_SOURCE_PATHS,
    )

    digest = hashlib.sha256()
    digest.update(f"revision:{revision}\n".encode())
    digest.update(status)
    digest.update(diff)
    digest.update(cached)
    for raw_path in sorted(path for path in untracked.split(b"\0") if path):
        relative = raw_path.decode("utf-8")
        digest.update(relative.encode("utf-8"))
        digest.update((repo_root / relative).read_bytes())
    worktree_state = "dirty" if status else "clean"
    return revision, digest.hexdigest(), worktree_state


def check_source_freshness(repo_root: Path, docs_root: Path) -> tuple[list[str], list[str], tuple[str, str, str] | None]:
    errors: list[str] = []
    warnings: list[str] = []
    completion_path, resolve_err = resolve_completion_path(repo_root, docs_root)
    if resolve_err or completion_path is None:
        return [resolve_err or "[source-freshness] unable to resolve completion report"], warnings, None
    if not completion_path.exists():
        return [f"[source-freshness] missing completion report: {completion_path}"], warnings, None

    frontmatter, err, _ = parse_frontmatter(completion_path)
    if err or frontmatter is None:
        return [f"[source-freshness] {completion_path}: {err or 'frontmatter missing'}"], warnings, None

    try:
        revision, fingerprint, worktree_state = source_snapshot(repo_root)
    except (OSError, subprocess.CalledProcessError) as exc:
        return [f"[source-freshness] unable to compute Git source snapshot: {exc}"], warnings, None

    recorded_paths = frontmatter.get("verified_source_paths")
    if recorded_paths != list(ACTIVE_SOURCE_PATHS):
        errors.append(
            "[source-freshness] verified_source_paths must be frontend-web and backend"
        )
    if frontmatter.get("verified_source_revision") != revision:
        errors.append(
            "[source-freshness] Ready-Set source revision is stale: "
            f"recorded={frontmatter.get('verified_source_revision')} actual={revision}"
        )
    if frontmatter.get("verified_source_fingerprint") != fingerprint:
        errors.append(
            "[source-freshness] Ready-Set source fingerprint is stale: "
            f"recorded={frontmatter.get('verified_source_fingerprint')} actual={fingerprint}"
        )
    if frontmatter.get("verified_source_worktree") != worktree_state:
        errors.append(
            "[source-freshness] Ready-Set worktree state is stale: "
            f"recorded={frontmatter.get('verified_source_worktree')} actual={worktree_state}"
        )
    if frontmatter.get("source_snapshot_status") != "current":
        errors.append("[source-freshness] source_snapshot_status must be 'current'")

    return errors, warnings, (revision, fingerprint, worktree_state)


def check_domain(root_docs: Path, config: DomainConfig) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    unit_paths = sorted(root_docs.glob(str(config["unit_glob"])))
    module_paths = sorted(root_docs.glob(str(config["module_glob"])))
    module_only_paths = module_doc_paths(module_paths)

    if not (root_docs / str(config["readme"])).exists():
        errors.append(f"[{config['name']}] missing README: {config['readme']}")
    if not (root_docs / str(config["module_index"])).exists():
        errors.append(f"[{config['name']}] missing module index: {config['module_index']}")

    module_ids: set[str] = set()
    module_texts: dict[str, str] = {}
    for module_path in module_only_paths:
        frontmatter, err, body = parse_frontmatter(module_path)
        if err:
            errors.append(f"[{config['name']}] {module_path}: {err}")
            continue
        assert frontmatter is not None
        missing = sorted(MODULE_REQUIRED_KEYS - set(frontmatter.keys()))
        for key in missing:
            errors.append(f"[{config['name']}] {module_path}: missing frontmatter key '{key}'")
        if frontmatter.get("type") != "module":
            errors.append(f"[{config['name']}] {module_path}: type must be 'module'")
        if frontmatter.get("domain") != config["domain"]:
            errors.append(
                f"[{config['name']}] {module_path}: domain must be '{config['domain']}', got '{frontmatter.get('domain')}'"
            )
        module_id = str(frontmatter.get("id", ""))
        if not module_id:
            errors.append(f"[{config['name']}] {module_path}: missing module id")
            continue
        module_ids.add(module_id)
        module_texts[module_id] = body

    for unit_path in unit_paths:
        frontmatter, err, body = parse_frontmatter(unit_path)
        if err:
            errors.append(f"[{config['name']}] {unit_path}: {err}")
            continue
        assert frontmatter is not None
        missing = sorted(UNIT_REQUIRED_KEYS - set(frontmatter.keys()))
        for key in missing:
            errors.append(f"[{config['name']}] {unit_path}: missing frontmatter key '{key}'")
        if frontmatter.get("type") != "unit":
            errors.append(f"[{config['name']}] {unit_path}: type must be 'unit'")
        if frontmatter.get("domain") != config["domain"]:
            errors.append(
                f"[{config['name']}] {unit_path}: domain must be '{config['domain']}', got '{frontmatter.get('domain')}'"
            )
        unit_id = str(frontmatter.get("id", ""))
        if not unit_id:
            errors.append(f"[{config['name']}] {unit_path}: missing unit id")
            continue
        if not unit_path.name.startswith(f"{unit_id}_"):
            errors.append(f"[{config['name']}] {unit_path}: filename should start with '{unit_id}_'")
        unit_match = config["unit_pattern"].match(unit_id)
        if not unit_match:
            errors.append(f"[{config['name']}] {unit_path}: invalid unit id pattern '{unit_id}'")
            continue
        module_id = unit_match.group(1)
        if module_id not in module_ids:
            errors.append(
                f"[{config['name']}] {unit_path}: module '{module_id}' does not exist as a module document"
            )
        else:
            module_body = module_texts[module_id]
            if unit_id not in module_body:
                warnings.append(
                    f"[{config['name']}] {unit_path}: module '{module_id}' does not mention unit id '{unit_id}'"
                )
        for heading in UNIT_REQUIRED_HEADINGS:
            if heading not in body:
                errors.append(f"[{config['name']}] {unit_path}: missing required heading '{heading}'")

    return errors, warnings


def main() -> int:
    parser = argparse.ArgumentParser(description="MyWebTemplate PST docs sync checker")
    parser.add_argument("repo_root", nargs="?", default=".", help="Repository root")
    parser.add_argument("--docs-dir", default="docs", help="Docs directory to inspect (docs or docs_new)")
    args = parser.parse_args()

    repo_root = Path(args.repo_root).resolve()
    docs_root = repo_root / args.docs_dir
    if not docs_root.exists():
        print(f"[FAIL] docs root not found: {docs_root}")
        return 1

    all_errors: list[str] = []
    all_warnings: list[str] = []
    for config in DOMAIN_CONFIGS:
        errors, warnings = check_domain(docs_root, config)
        all_errors.extend(errors)
        all_warnings.extend(warnings)

    snapshot: tuple[str, str, str] | None = None
    if docs_root.resolve() == (repo_root / "docs").resolve():
        errors, warnings, snapshot = check_source_freshness(repo_root, docs_root)
        all_errors.extend(errors)
        all_warnings.extend(warnings)

    print("== MyWeb PST Doc Sync Check ==")
    print(f"repo: {repo_root}")
    print(f"docs_dir: {docs_root}")
    if snapshot:
        print(f"source_revision: {snapshot[0]}")
        print(f"source_fingerprint: {snapshot[1]}")
        print(f"source_worktree: {snapshot[2]}")
    print(f"errors: {len(all_errors)} warnings: {len(all_warnings)}")
    for item in all_errors:
        print(f"[ERROR] {item}")
    for item in all_warnings:
        print(f"[WARN]  {item}")
    return 1 if all_errors else 0


if __name__ == "__main__":
    sys.exit(main())
