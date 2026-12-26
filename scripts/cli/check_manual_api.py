"""Check manual API boundaries on a clean checkout, using only the Python standard library."""

import argparse
import json
import os
import re
import sys
from pathlib import Path

SCAN_ROOTS = ("frontend-web", "frontend-app", "backend", "scripts/cli", ".github/workflows", "docs/contracts")
SKIP_DIRS = {"node_modules", ".venv", ".expo", ".nitro", ".output", ".tanstack", ".cache", "dist", "coverage", "__pycache__"}
SOURCE = re.compile(r"\.(?:[cm]?[jt]sx?|py|sh|sql|json|ya?ml|toml|tpl)$")
RETIRED_DIRS = (
    "frontend-web/tools/templates/", "frontend-web/packages/api-codegen/",
    "frontend-web/apps/web/src/lib/api/generated/", "frontend-app/src/api/generated/",
)
RETIRED_FILES = {
    "frontend-web/tools/create.mjs", "frontend-web/tools/create.test.mjs",
    "frontend-web/tools/extensionFiles.mjs", "frontend-web/tools/extensionPlan.mjs",
    "frontend-web/tools/directoryStage.py", "frontend-web/tools/generator-smoke.sh",
    "frontend-web/apps/web/src/lib/extensions.json", "frontend-web/apps/web/src/lib/extensionPaths.ts",
    "frontend-web/apps/web/tests/artifact/sdkClient.test.ts", "frontend-app/scripts/api.mjs",
    "scripts/cli/export_openapi.py",
}
RETIRED_TEXT = re.compile(
    r"</?myweb:|@hey-api/|@openapitools/|@kubb/|\b(?:orval|swagger-typescript-api|openapi-typescript(?:-codegen)?|"
    r"openapi-generator(?:-cli)?|openapi-ts|api-codegen|api-v1\.openapi\.json|verify-generated|export-openapi|"
    r"generator-smoke|directoryStage\.py|extension(?:Files|Plan)\.mjs|extensions\.json|tools/create\.mjs|scripts/api\.mjs|"
    r"(?:create|generate|scaffold):(?:page|crud)|(?:generate|check):api|(?:api|sdk|openapi):(?:generate|codegen)|"
    r"generate[-_:](?:sdk|openapi)|api/generated)\b",
    re.IGNORECASE,
)
# Match the module specifier, not its local alias. Also catch old operation bindings
# imported from a renamed module with no 'generated' segment left in its path.
MODULE = re.compile(r"\b(?:from|import|require)\s*(?:\(\s*)?['\"`]([^'\"`\n]+)['\"`]")
SDK = re.compile(r"(?:^|[/._-])(?:generated|sdk|gen)(?:$|[/._-])", re.IGNORECASE)
OPERATION = re.compile(r"\b\w+ApiV1\w+(?:Get|Post)(?:Options|Mutation|QueryKey|Response\w*|Data|Errors?)?\b")
GUARD = "python3 -B scripts/cli/check_manual_api.py ."
IDENTITY = (
    ("python3 -m pip install --no-deps --only-binary=:all: --require-hashes "
     "--target scripts/cli/column_identity/sql_parser_vendor -r scripts/cli/column_identity/requirements.txt"),
    "npm ci --prefix scripts/cli/column_identity --ignore-scripts --no-audit --no-fund",
    "python3 -B scripts/cli/check_column_identity.py . --self-test",
    "python3 -B scripts/cli/check_column_identity.py . --all",
)
APP = (
    "pnpm -C frontend-app install --frozen-lockfile",
    "pnpm -C frontend-app exec expo install --check",
    "pnpm -C frontend-app run lint",
    "pnpm -C frontend-app run typecheck",
    "pnpm -C frontend-app test",
    "MYWEB_APP_TARGET=local pnpm -C frontend-app exec expo export --platform all --clear --output-dir dist/local",
    "MYWEB_APP_TARGET=live pnpm -C frontend-app exec expo export --platform all --clear --output-dir dist/live",
    "python3 -B scripts/cli/check_app_bundle.py frontend-app/dist/local frontend-app/dist/live",
    "cd frontend-app/dist",
    'find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > "$RUNNER_TEMP/expo.sha256"',
    'sha256sum "$RUNNER_TEMP/expo.sha256"',
)
APP_TIMEOUT = "    timeout-minutes: 25"
APP_COVERAGE = ["src/**/*.{ts,tsx}"]
COVERAGE_FLOOR = dict.fromkeys(("lines", "statements", "functions", "branches"), 70)
UNTYPED_APP = re.compile(r"^frontend-app/src/.*\.(?:[cm]?jsx?|[cm]ts)$", re.IGNORECASE)
# The hosted commands below only count while these scripts really run their tools.
PACKAGE_SCRIPTS = {
    "frontend-app/package.json": {
        "lint": "biome check . --error-on-warnings && eslint src tests --max-warnings 0",
        "typecheck": "tsc --noEmit", "test": "jest --runInBand --coverage"},
    "frontend-web/apps/web/package.json": {
        "build:prod": "vite build", "compiler:check": "node tools/compiler-check.mjs",
        "artifact:test": "node tools/artifact-test.mjs"},
    "frontend-web/apps/showcase/package.json": {
        "build:prod": "vite build", "compiler:check": "node tools/compiler-check.mjs"},
    "frontend-web/packages/ui/package.json": {
        "quality": "biome check . --error-on-warnings && eslint src tests --max-warnings 0 && tsgo --noEmit",
        "test": "vitest run --coverage"},
}
CONTRACT_TESTS = (
    "backend/tests/test_openapi_contract.py",
    "backend/tests/test_task_service.py",
    "backend/tests/test_task_hardening.py",
    "backend/tests/test_task_cutover.py",
    "frontend-web/apps/web/tests/api/apiFacade.test.tsx",
    "frontend-web/apps/web/tests/api/apiTypes.test.ts",
    "frontend-web/apps/web/tests/artifact/bffBoundary.test.ts",
    "frontend-web/apps/web/tests/dashboard/dashboardFlows.test.ts",
    "frontend-web/apps/web/tests/tasks/tasksFlows.test.tsx",
    "frontend-app/tests/session.test.ts",
    "frontend-app/tests/model.test.ts",
    "frontend-app/tests/submission.test.tsx",
)


def sources(root: Path):
    for directory in SCAN_ROOTS:
        for base, folders, files in os.walk(root / directory, followlinks=False):
            folders[:] = [name for name in folders if name not in SKIP_DIRS]
            if Path(base) == root / "scripts/cli/column_identity" and "sql_parser_vendor" in folders:
                folders.remove("sql_parser_vendor")
            # walk does not descend into directory links, but their names still count.
            for name in folders:
                path = Path(base, name)
                if path.is_symlink():
                    yield path.relative_to(root).as_posix()
            for name in files:
                yield Path(base, name).relative_to(root).as_posix()
    for name in ("package.json", "pnpm-lock.yaml", "env.sh", "setup.sh", "dev.sh"):
        if (root / name).is_file():
            yield name


def source_issues(root: Path):
    for name in sources(root):
        if name in ("scripts/cli/check_manual_api.py", "scripts/cli/test_check_manual_api.py"):
            continue
        if (name in RETIRED_FILES or (name + "/").startswith(RETIRED_DIRS)
                or (name.startswith("docs/contracts/") and "openapi" in name.lower())):
            yield f"{name}: retired generator or output"
            continue
        # tsc and the App layer rules read only TypeScript, so a script here would go unchecked.
        if UNTYPED_APP.match(name):
            yield f"{name}: App source must be TypeScript"
            continue
        javascript = re.search(r"\.[cm]?[jt]sx?$", name)
        if javascript and SDK.search(name) and name not in (
            "frontend-web/apps/web/src/routeTree.gen.ts", "frontend-web/apps/showcase/src/routeTree.gen.ts",
        ):
            yield f"{name}: generated API module"
            continue
        if not SOURCE.search(name) or (root / name).is_symlink():
            continue
        text = (root / name).read_text(encoding="utf-8")
        if name.startswith("frontend-app/src/") and re.search(r"\b(?:istanbul|[cv]8)\s+ignore\b", text):
            yield f"{name}: App source must not be excluded from coverage"
        match = RETIRED_TEXT.search(text)
        if javascript:
            match = match or OPERATION.search(text) or next((
                item for item in MODULE.finditer(text)
                if SDK.search(item[1]) and not re.search(r"(?:^|/)routeTree\.gen(?:\.ts)?$", item[1])
            ), None)
        if match:
            line = text.count("\n", 0, match.start()) + 1
            yield f"{name}:{line}: retired generator, dependency, marker or SDK reference"


# Pin the few mandatory lines in our two workflows. Leave YAML validation to actionlint.
def workflow_issues(root: Path, filename: str, anchor: str, paths: set[str], jobs: dict[str, tuple[str, ...]]):
    path = root / ".github/workflows" / filename
    if not path.is_file():
        yield f"{filename}: missing workflow"
        return
    triggers, _, jobs_text = path.read_text(encoding="utf-8").partition("\njobs:\n")
    push = triggers.partition(f"  push:\n    paths: &{anchor}\n")[2].partition("\n  pull_request:")[0]
    if (f"  pull_request:\n    paths: *{anchor}\n" not in triggers or "!" in push
            or re.search(r"^    (?:branches(?:-ignore)?|types):", triggers, re.MULTILINE)
            or not all(f'      - "{item}"' in push.splitlines() for item in paths)):
        yield f"{filename}: missing push/pull_request coverage"
    if "\ndefaults:\n  run:\n    shell: bash\n" not in triggers:
        yield f"{filename}: expected blocking bash defaults"
    for job, required in jobs.items():
        body = jobs_text.partition(f"  {job}:\n")[2]
        body = re.split(r"^  \S", body, maxsplit=1, flags=re.MULTILINE)[0]
        if "    runs-on: ubuntu-latest\n" not in body or re.search(
            r"""^ {4,8}(?:- )?['"]?(?:if|continue-on-error|needs|shell)['"]? *:|^ {10,}(?:exit\b(?! *[1-9])|set \+e\b|if +false\b)""",
            body, re.MULTILINE,
        ):
            yield f"{filename}: missing or conditional hosted job {job}"
            continue
        # The two dedicated jobs must execute the entire script, not merely
        # mention its commands in comments, here-documents or shell branches.
        if job in ("column-identity", "app"):
            script = "\n".join(f"          {line}" for line in ("source ./env.sh >/dev/null", *required))
            if f"\n        run: |\n{script}\n" not in body:
                yield f"{filename}: {job} must run the complete blocking script in order"
            if job == "app" and APP_TIMEOUT not in body.splitlines():
                yield f"{filename}: app must set {APP_TIMEOUT.strip()}"
            if job == "app" and (
                "      - uses: actions/upload-artifact@v4\n"
                "        with:\n"
                "          name: expo-${{ github.sha }}\n"
                "          path: ${{ runner.temp }}/expo.sha256\n"
                "          if-no-files-found: error\n"
            ) not in body:
                yield f"{filename}: app must publish the Expo SHA-256 manifest"
            continue
        alone = required[-1:] if job == "artifact" else tuple(item for item in required if "@myweb/ui " in item)
        script = "".join(f"          {line}\n" for line in ("source ./env.sh >/dev/null", *alone))
        if alone and f"\n        run: |\n{script}" not in body:
            yield f"{filename}: {job} must run as its own complete script: {alone[0]}"
        lines = iter(body.splitlines())
        for command in required:
            if f"          {command}" not in lines:
                yield f"{filename}: {job} must run in order: {command}"
                break


def app_coverage_issues(root: Path):
    name = "frontend-app/package.json"
    package = root / name
    jest = json.loads(package.read_text(encoding="utf-8")).get("jest", {}) if package.is_file() else {}
    threshold = jest.get("coverageThreshold", {})
    floor = threshold.get("global", {})
    if (jest.get("collectCoverageFrom") != APP_COVERAGE
            or not jest.keys() <= {"preset", "globalSetup", "testMatch", "collectCoverageFrom", "coverageThreshold"}):
        yield f"{name}: coverage must count every file of {APP_COVERAGE[0]}"
    # Jest takes the files of a path threshold out of the global one, so only the global floor may exist.
    if threshold.keys() != {"global"} or any(floor.get(metric, 0) < least for metric, least in COVERAGE_FLOOR.items()):
        yield f"{name}: coverage must stay at {COVERAGE_FLOOR['lines']} or more: {', '.join(COVERAGE_FLOOR)}"


def check(root: Path):
    yield from source_issues(root)
    yield from app_coverage_issues(root)
    for name in CONTRACT_TESTS:
        path = root / name
        text = path.read_text(encoding="utf-8") if path.is_file() else ""
        if not re.search(r"^\s*(?:(?:async )?def test\w+|(?:it|test)(?:\.each)?)\(", text, re.MULTILINE):
            yield f"{name}: missing contract tests"
        if re.search(r"\b(?:pytest\.(?:mark\.)?(?:skip|xfail|importorskip)|(?:it|test|describe)\.(?:only|skip|todo))", text):
            yield f"{name}: skipped or focused contract tests"
    for name, expected in PACKAGE_SCRIPTS.items():
        package = root / name
        scripts = json.loads(package.read_text(encoding="utf-8")).get("scripts", {}) if package.is_file() else {}
        if not expected.items() <= scripts.items():
            yield f"{name}: expected blocking scripts {', '.join(expected)}"
    paths = {"backend/**", "scripts/cli/**", ".github/workflows/**", "docs/contracts/**",
             "frontend-web/**", "frontend-app/**", "docs/hwi-work-profile.md"}
    yield from workflow_issues(root, "frontend-web.yml", "web_paths", paths, {
        "column-identity": IDENTITY,
        "manual-api": (GUARD, "python3 -B -m unittest scripts/cli/test_check_manual_api.py",
                       ("uv run --locked pytest -W error tests/test_openapi_contract.py tests/test_task_service.py "
                        "tests/test_task_hardening.py tests/test_operational_hardening.py::testApiDocsExposure "
                        "tests/test_task_cutover.py")),
        "app": APP,
        "artifact": ("uv sync --locked", "pnpm -C frontend-web install --frozen-lockfile",
                     'python -B scripts/cli/provision_test_db.py docker exec -i "$PG_CONTAINER" psql -U postgres -d mywebtemplate_test',
                     "uv run --locked python -m db.reset_test_schema", "uv run --locked alembic upgrade head",
                     "uv run --locked python ../scripts/cli/seed_demo_user.py",
                     ('VITE_SHOWCASE_URL="$showcase_origin" '
                      "pnpm -C frontend-web --filter @myweb/web run build:prod"),
                     ('APP_ENV=prod SHOWCASE_ORIGIN="$showcase_origin" '
                      "pnpm -C frontend-web --filter @myweb/showcase run build:prod"),
                     ("pnpm -C frontend-web --filter @myweb/web run artifact:test -- "
                      "headers isolation trust dashboard ime adapters a11y showcase")),
        "test": ("python3 -B -m unittest scripts/cli/test_{check_ui_artifact,project,local_dev,check_app_bundle}.py",
                 "pnpm -C frontend-web install --frozen-lockfile",
                 "pnpm -C frontend-web --filter @myweb/ui run quality", "pnpm -C frontend-web --filter @myweb/ui run test",
                 "core=(pnpm -C frontend-web --filter @myweb/web)", '"${core[@]}" exec vitest run --coverage',
                 "showcase=(pnpm -C frontend-web --filter @myweb/showcase)", '"${showcase[@]}" exec vitest run --coverage',
                 "check=(python3 -B scripts/cli/check_ui_artifact.py)", '"${check[@]}" budget "$dir/nitro-on" --app web',
                 'python3 -B scripts/cli/check_ui_artifact.py budget "$dir/nitro" --app showcase',
                 "node --test frontend-web/tools/*.test.mjs",
                 "args=(. --profile docs/hwi-work-profile.md)", 'if [[ -f "$gate" ]]; then',
                 '  python3 "$gate" "${args[@]}" --all --fail-on-warn',
                 ('  python3 "$gate" "${args[@]}" --preset fastapi-backend-rule-preset '
                  '--preset db-naming-rule-preset --all --fail-on-warn --column-identity')),
    })
    yield from workflow_issues(root, "backend.yml", "backend_paths", paths, {
        "column-identity": IDENTITY,
        "test": (GUARD, "cli+=(../scripts/cli/{check_app_bundle,test_check_app_bundle}.py)",
                 'uv run --locked ruff check . "${cli[@]}"',
                 'uv run --locked ty check --extra-search-path ../scripts/cli . "${cli[@]}"',
                 'uv run --locked pytest -p no:cacheprovider -W error::Warning --junitxml="$report"',
                 ("args=(. --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset "
                  "--preset db-naming-rule-preset --all --fail-on-warn)"),
                 'if [[ -f "$gate" ]]; then', '  python3 "$gate" "${args[@]}"',
                 '  python3 "$gate" "${args[@]}" --column-identity'),
    })


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    errors = sorted(check(parser.parse_args().root))
    if errors:
        print(*errors, sep="\n", file=sys.stderr)
        sys.exit(1)
    print("Manual API: no retired generators or SDKs; hosted contract jobs required")
