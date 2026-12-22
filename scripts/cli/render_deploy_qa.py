#!/usr/bin/env python3
"""Render deploy templates with isolated, disposable data for syntax verification only."""

from __future__ import annotations

import argparse
import grp
import os
import pwd
import re
import shutil
import socket
import stat
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from lib.Project import DEFAULT_FILE, ProjectSettings, loadProject

DEPLOY = Path(__file__).resolve().parents[2] / "deploy"
SERVICES = ("web", "api", "session", "showcase", "migrator")
VHOSTS = (
    "00-default-catchall.conf",
    "10-mywebtemplate-web.conf",
    "20-mywebtemplate-api.conf",
    "30-mywebtemplate-showcase.conf",
    "40-mywebtemplate-dev-closed.conf",
)
SNIPPETS = {
    "TLS_OPTIONS_SNIPPET": "tls-options.conf",
    "BLOCK_WEBSHELL_SNIPPET": "block-webshell-patterns.conf",
    "DOT_MCP_LOCATIONS_SNIPPET": "nginx-hwi-dot-mcp-locations.conf",
}
# These references are expanded by systemd at ExecStart, not by the renderer.
UNIT_RUNTIME = {
    "session": {"MYWEB_SESSION_WORKERS": "1"},
    "migrator": {"MYWEB_DEMO_EMAIL": "demo@example.invalid", "MYWEB_DEMO_NAME": "'QA Demo'"},
}
PLACEHOLDER = re.compile(r"\$\{([A-Z][A-Z0-9_]*)\}")
ENV_BINDING = re.compile(r"([A-Z][A-Z0-9_]*)=\$\{\1\}")
LISTEN = re.compile(r"^([ \t]*listen[ \t]+)([^ \t;]+)", re.MULTILINE)


def list_templates(directory: Path) -> set[str]:
    """Inventory the worktree without following symlinks or ignoring dotfiles."""
    files: set[str] = set()
    pending = [directory]
    while pending:
        path = pending.pop()
        mode = path.lstat().st_mode
        if stat.S_ISDIR(mode):
            pending.extend(path.iterdir())
        elif stat.S_ISREG(mode) and path != directory:
            files.add(path.relative_to(directory).as_posix())
        else:
            raise ValueError(f"not a regular template: {path.relative_to(directory).as_posix()!a}")
    return files


def render_template(source: str, values: dict[str, str], runtime: set[str] | None = None) -> str:
    """Replace render-time placeholders without touching the runtime's own variable syntax."""
    def substitute(match: re.Match[str]) -> str:
        name = match[1]
        if runtime is not None and name in runtime:
            return match[0]
        if name not in values:
            raise ValueError(f"unmapped placeholder {name} in {source}")
        return values[name]

    return PLACEHOLDER.sub(substitute, (DEPLOY / source).read_text(encoding="utf-8"))


def render_env(source: str, target: Path, runtime: dict[str, str]) -> None:
    """Write inert QA env inputs, including the few arguments used by systemd itself."""
    fields: dict[str, str] = {}
    for line_no, line in enumerate((DEPLOY / source).read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        match = ENV_BINDING.fullmatch(line)
        if not match or match[1] in fields:
            raise ValueError(f"invalid env binding in {source}:{line_no}")
        fields[match[1]] = runtime.get(match[1], "qa-only")
    if not runtime.keys() <= fields.keys():
        raise ValueError(f"missing systemd runtime argument binding in {source}")
    # Deliberately never provide permission to connect to a non-test database.
    if "MYWEB_ALLOW_NON_TEST_DB" in fields:
        fields["MYWEB_ALLOW_NON_TEST_DB"] = "0"
    target.write_text("".join(f"{key}={value}\n" for key, value in fields.items()), encoding="utf-8")


def qa_listeners() -> dict[str, str]:
    """Choose distinct unprivileged ports; nginx -t briefly binds them without serving."""
    with socket.socket() as http, socket.socket() as https:
        http.bind(("127.0.0.1", 0))
        https.bind(("127.0.0.1", 0))
        http_port = http.getsockname()[1]
        https_port = https.getsockname()[1]
    return {
        "80": f"127.0.0.1:{http_port}",
        "[::]:80": f"[::1]:{http_port}",
        "443": f"127.0.0.1:{https_port}",
        "[::]:443": f"[::1]:{https_port}",
    }


def project_values(project: ProjectSettings) -> dict[str, str]:
    """Use separate DNS and regex-safe SNI literals for each endpoint."""
    values = {"PROJECT_NAME": project["name"]}
    for service, url in project["live"].items():
        host = urlsplit(url).netloc
        key = "WEB" if service == "core" else service.upper()
        values[f"{key}_HOST"] = host
        values[f"{key}_SNI"] = host.replace(".", r"\.")
    return values


def render(root: Path) -> None:
    """Render all inputs and report the expected, actual and generated file mapping."""
    project = loadProject()
    live = project["live"]
    expected = {"README.md": "classification only"}
    expected.update({f"env/{name}.env.example": f"env/{name}.env" for name in SERVICES})
    expected.update({f"systemd/mywebtemplate-{name}.service": f"units/mywebtemplate-{name}.service" for name in SERVICES})
    expected.update({f"nginx/{name}": f"nginx.conf via nginx/{name}" for name in VHOSTS})
    actual = list_templates(DEPLOY)
    if expected.keys() != actual:
        raise ValueError(f"template inventory mismatch: missing={sorted(expected.keys() - actual)!a}, extra={sorted(actual - expected.keys())!a}")

    for folder in ("env", "units", "nginx", "core", "showcase", "backend", "api-log", "session-log", "migrator-log"):
        (root / folder).mkdir()

    cert = root / "qa-cert.pem"
    key = root / "qa-key.pem"
    subprocess.run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
         "-subj", "/CN=deploy-qa.invalid", "-out", str(cert), "-keyout", str(key)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    nginx_values = {f"TLS_CERT_{name}": str(cert) for name in ("DEFAULT", "WEB", "API", "SHOWCASE", "DEV")}
    nginx_values.update({f"TLS_KEY_{name}": str(key) for name in ("DEFAULT", "WEB", "API", "SHOWCASE", "DEV")})
    nginx_values.update(project_values(project))
    for variable, filename in SNIPPETS.items():
        snippet = root / filename
        snippet.touch()
        nginx_values[variable] = str(snippet)

    includes = []
    listeners = qa_listeners()

    def isolate_listener(match: re.Match[str]) -> str:
        if match[2] not in listeners:
            raise ValueError("unexpected nginx listen endpoint")
        return match[1] + listeners[match[2]]

    for name in VHOSTS:
        target = root / "nginx" / name
        template = render_template(f"nginx/{name}", nginx_values)
        target.write_text(LISTEN.sub(isolate_listener, template), encoding="utf-8")
        includes.append(f"    include {target};\n")
    (root / "nginx.conf").write_text(
        "error_log stderr;\npid nginx.pid;\nevents {}\nhttp {\n"
        "    access_log off;\n    client_body_temp_path client-body;\n    proxy_temp_path proxy;\n"
        "    fastcgi_temp_path fastcgi;\n    uwsgi_temp_path uwsgi;\n    scgi_temp_path scgi;\n"
        + "".join(includes) + "}\n", encoding="utf-8",
    )

    node = shutil.which("node")
    if node is None:
        raise ValueError("node executable unavailable (source ./env.sh first)")
    unit_values = {
        "NODE_BIN": str(Path(node).resolve()), "BACKEND_PYTHON": sys.executable,
        "CORE_DIR": str(root / "core"), "SHOWCASE_DIR": str(root / "showcase"),
        "BACKEND_DIR": str(root / "backend"), "API_LOG_DIR": str(root / "api-log"),
        "SESSION_LOG_DIR": str(root / "session-log"), "MIGRATOR_LOG_DIR": str(root / "migrator-log"),
        "SEED_SCRIPT": str(root / "backend" / "seed_demo_user.py"),
        "MIGRATOR_OS_USER": pwd.getpwuid(os.getuid()).pw_name,
        "MIGRATOR_OS_GROUP": grp.getgrgid(os.getgid()).gr_name,
    }
    unit_values["PROJECT_NAME"] = project["name"]
    project_file = root / "backend" / "project.json"
    shutil.copyfile(DEFAULT_FILE, project_file)
    settings = {
        "web": {"PUBLIC_ORIGIN": live["core"], "VITE_SHOWCASE_URL": live["showcase"],
                "BACKEND_ORIGIN": "http://127.0.0.1:4001", "BFF_SESSION_STORE_ORIGIN": "http://127.0.0.1:4002"},
        "showcase": {"SHOWCASE_ORIGIN": live["showcase"]},
        **{name: {"MYWEB_PROJECT_FILE": str(project_file)} for name in ("api", "session", "migrator")},
    }
    for name in SERVICES:
        env = root / f"env/{name}.env"
        runtime = {"APP_ENV": "prod", **UNIT_RUNTIME.get(name, {}), **settings.get(name, {})}
        render_env(f"env/{name}.env.example", env, runtime)
        unit_values[f"ENV_FILE_{name.upper()}"] = str(env)
        unit = f"mywebtemplate-{name}.service"
        (root / "units" / unit).write_text(
            render_template(f"systemd/{unit}", unit_values, set(runtime)), encoding="utf-8",
        )

    rendered_units = {path.name for path in (root / "units").iterdir()}
    if rendered_units != {f"mywebtemplate-{name}.service" for name in SERVICES}:
        raise ValueError("rendered systemd unit inventory mismatch")
    print(f"template inventory: expected={len(expected)} actual={len(actual)} units={len(rendered_units)}")
    print("nginx listen: IPv4/IPv6 loopback on unprivileged QA ports; production listen options preserved")
    for source, target in sorted(expected.items()):
        print(f"deploy/{source} -> {target}")


def main() -> None:
    """Require an empty private output directory under the user's QA cache."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    requested = parser.parse_args().out
    root = requested.resolve()
    cache = (Path.home() / ".cache").resolve()
    if (
        root.parent != cache or not re.fullmatch(r"myweb-deploy-qa-[a-zA-Z0-9_-]+", root.name)
        or not re.fullmatch(r"/[a-zA-Z0-9_./-]+", str(root))
        or requested.is_symlink() or not root.is_dir() or stat.S_IMODE(root.stat().st_mode) != 0o700
        or any(root.iterdir())
    ):
        parser.error("--out must be an existing, empty, private myweb-deploy-qa-* directory under ~/.cache")
    try:
        render(root)
    except ValueError as exc:
        parser.exit(1, f"render_deploy_qa: {exc}\n")
    except (OSError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"render_deploy_qa: {type(exc).__name__}\n")


if __name__ == "__main__":
    main()
