"""Nitro 산출물의 공통 UI CSS와 독립 SSR 실행 계약을 검사한다."""

import argparse
from dataclasses import dataclass, field
from html.parser import HTMLParser
from http.client import HTTPConnection, HTTPException
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import urljoin, urlsplit


CHECKOUT = Path(__file__).resolve().parents[2]
APPS = {"web": (4100, "MyWebTemplate"), "showcase": (4110, "MyWebTemplate Showcase")}
SHOWCASE_ORIGINS = {"http://showcase.localhost:4110", "https://showcase.hwiserver.duckdns.org"}
SHOWCASE_HOSTS = {urlsplit(origin).hostname for origin in SHOWCASE_ORIGINS}
SHOWCASE_ROUTES = (
    "/component", "/portfolio", "/sample", "/sample/dashboard", "/sample/crud",
    "/sample/form", "/sample/admin", "/sample/portfolio",
)
SHOWCASE_TOKENS = re.compile(r"--(?:color-|dark-)?(?:hero|tooltip)-")
RICH_MARKERS = rb"pdf[._-]worker|pdfjs[-_]dist|easychart|easyeditor|pdfviewer|samplepdf"
FORBIDDEN_ASSET_NAME = re.compile(rb"showcase|^(?:sample|portfolio)(?:[.-]|$)|" + RICH_MARKERS + rb"|\.pdf$", re.I)
FORBIDDEN_ASSET_CONTENT = re.compile(rb"@myweb/showcase|" + RICH_MARKERS, re.I)


class ArtifactError(Exception):
    """산출물의 검증 조건을 충족하지 못함."""


class PortBlocked(ArtifactError):
    """별도 프로세스의 리스너 때문에 독립 검증을 시작할 수 없음."""


def require(condition, message):
    if not condition:
        raise ArtifactError(message)


def check_css(root, app):
    files = sorted((root / "public").rglob("*.css"))
    require(files, "no CSS assets under public/")
    combined = []
    for path in files:
        text = re.sub(r"/\*[\s\S]*?\*/", "", path.read_text(encoding="utf-8"))
        require(not re.search(r"\d*\.?\d+rem\b", text, re.I), f"{path.name}: rem unit")
        require(not re.search(r"@(?:import|source|theme)\b", text, re.I), f"{path.name}: unresolved directive")
        combined.append(text)
    css = "\n".join(combined)
    for marker in (
        r".disabled\:opacity-55", "dialog[data-variant=", "dialog::backdrop",
        "@starting-style", "allow-discrete", "myweb-toast-in", "prefers-reduced-motion",
    ):
        require(marker in css, f"missing CSS rule: {marker}")
    tokens = SHOWCASE_TOKENS.findall(css)
    if app == "showcase":
        for token in ("--hero-surface", "--tooltip-bg"):
            require(re.search(rf"{token}\s*:", css), f"missing Showcase token: {token}")
    else:
        require(not tokens, "Core contains Showcase hero or tooltip tokens")
    return {"cssFiles": len(files), "showcaseTokenReferences": len(tokens)}


def check_isolation(root):
    require(root.is_dir(), f"Nitro directory does not exist: {root}")
    require(not root.is_relative_to(CHECKOUT) and not CHECKOUT.is_relative_to(root),
            "Nitro directory must be outside the checkout")
    require((root / "server/index.mjs").is_file() and (root / "public").is_dir(),
            "Nitro directory requires server/index.mjs and public/")
    for parent in root.parents:
        modules = parent / "node_modules"
        require(not modules.exists() and not modules.is_symlink(), f"ancestor node_modules: {modules}")
    for directory, subdirs, files in os.walk(root, followlinks=False):
        for name in subdirs + files:
            link = Path(directory, name)
            if link.is_symlink():
                require(link.resolve(strict=True).is_relative_to(root), f"escaping symlink: {link}")


@dataclass
class Document(HTMLParser):
    """SSR 문서의 제목, 실제 링크 및 외부 스타일시트 항목."""

    title: str = ""
    css: set = field(default_factory=set)
    anchors: list = field(default_factory=list)
    _in_title: bool = False
    _href: str | None = None
    _label: str = ""

    def __post_init__(self):
        super().__init__()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "title":
            self._in_title = True
        if tag == "link" and "stylesheet" in (attributes.get("rel") or "").lower().split():
            if attributes.get("href"):
                self.css.add(attributes["href"])
        if tag == "a":
            self._href = attributes.get("href")
            self._label = ""

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._href is not None:
            self._label += data

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag == "a" and self._href is not None:
            self.anchors.append((self._href, self._label.strip()))
            self._href = None


def get(port, target):
    connection = HTTPConnection("127.0.0.1", port, timeout=3)
    try:
        connection.request("GET", target)
        response = connection.getresponse()
        return response.status, response.headers.get_content_type(), response.read()
    finally:
        connection.close()


def check_document(port, route, title, css_seen):
    status, mime, body = get(port, route)
    require(status == 200 and mime == "text/html", f"{route}: expected HTML 200, got {status} {mime}")
    doc = Document()
    doc.feed(body.decode())
    doc.close()
    require(doc.title.strip() == title, f"{route}: expected title {title!r}, got {doc.title!r}")
    require(doc.css, f"{route}: no stylesheet links")
    base = f"http://127.0.0.1:{port}"
    for href in doc.css:
        asset = urlsplit(urljoin(base + route, href))
        require(asset.scheme == "http" and asset.netloc == f"127.0.0.1:{port}",
                f"{route}: non-local CSS asset {href}")
        target = asset.path + (f"?{asset.query}" if asset.query else "")
        if target not in css_seen:
            status, mime, _ = get(port, target)
            require(status == 200 and mime == "text/css", f"{target}: expected CSS 200, got {status} {mime}")
            css_seen.add(target)
    return doc


def check_consumer_off(root, sbom):
    tree = json.loads(sbom.read_text(encoding="utf-8"))
    require(isinstance(tree, list) and len(tree) == 1 and isinstance(tree[0], dict)
            and tree[0].get("name") == "@myweb/web", "expected Core pnpm list --prod --depth Infinity --json")
    dependencies = tree[0].get("dependencies")
    require(isinstance(dependencies, dict) and {"@myweb/ui", "react"} <= dependencies.keys(),
            "Core production dependency tree missing UI or React")
    require(not FORBIDDEN_ASSET_CONTENT.search(json.dumps(tree).encode()),
            "Core production dependency tree contains Showcase or a rich dependency")
    for path in root.rglob("*"):
        relative = path.relative_to(root)
        require(not any(FORBIDDEN_ASSET_NAME.search(part.encode()) for part in relative.parts),
                f"Core artifact has Showcase or rich asset: {relative}")
        if path.is_file() and path.suffix in {".js", ".mjs", ".cjs", ".css", ".map", ".html", ".json"}:
            require(not FORBIDDEN_ASSET_CONTENT.search(path.read_bytes()),
                    f"Core artifact includes Showcase or rich-only source: {relative}")


def available_port(requested):
    with socket.socket() as probe:
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            probe.bind(("127.0.0.1", requested))
        except OSError as exc:
            raise PortBlocked(f"127.0.0.1:{requested} unavailable: {exc.strerror}") from exc
        return probe.getsockname()[1]


def wait_for_nitro(server, log, port):
    deadline = time.monotonic() + 10
    listening = f"http://127.0.0.1:{port}".encode()
    fd = log.fileno()
    offset = 0
    overlap = b""
    while server.poll() is None and time.monotonic() < deadline:
        chunk = os.pread(fd, 16384, offset)
        if not chunk:
            time.sleep(0.05)
            continue
        window = overlap + chunk
        if listening in window:
            return
        offset += len(chunk)
        overlap = window[1 - len(listening):]
    tail = max(0, os.fstat(fd).st_size - 4096)
    diagnostics = os.pread(fd, 4096, tail).decode(errors="replace").strip()
    raise ArtifactError(f"Nitro failed to listen on port {port}: {diagnostics}")


def check_ssr(root, app, showcase_url, requested_port, sbom):
    check_isolation(root)
    if app == "web" and not showcase_url:
        require(sbom is not None, "Core OFF requires --sbom")
        check_consumer_off(root, sbom)
    else:
        require(sbom is None, "--sbom is only accepted for Core OFF")
        require(showcase_url in SHOWCASE_ORIGINS, "expected the configured local or live Showcase origin")
    default_port, title = APPS[app]
    port = available_port(default_port if requested_port is None else requested_port)
    env = {
        "PATH": os.environ["PATH"], "NODE_PATH": "", "NODE_OPTIONS": "", "NODE_ENV": "production",
        "APP_ENV": "test" if app == "web" else "prod", "NITRO_HOST": "127.0.0.1", "NITRO_PORT": str(port),
    }
    if app == "web":
        env["PUBLIC_ORIGIN"] = f"http://127.0.0.1:{port}"
    else:
        env["SHOWCASE_ORIGIN"] = showcase_url
    with tempfile.TemporaryFile() as log:
        server = subprocess.Popen(
            ["node", "--no-global-search-paths", "server/index.mjs"], cwd=root, env=env,
            stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
        )
        try:
            wait_for_nitro(server, log, port)
            css_seen = set()
            home = check_document(port, "/", title, css_seen)
            result = {"port": port, "home": 200}
            if app == "showcase":
                check_document(port, "/component", title, css_seen)
                result["component"] = 200
            else:
                links = [
                    href for href, label in home.anchors
                    if urlsplit(href).hostname in SHOWCASE_HOSTS or label == "Showcase 둘러보기"
                ]
                require(links == ([showcase_url] if showcase_url else []), f"unexpected Core Showcase links: {links}")
                result["showcaseLinks"] = len(links)
                if not showcase_url:
                    for route in SHOWCASE_ROUTES:
                        status, _, _ = get(port, route)
                        require(status == 404, f"Core OFF {route}: expected 404, got {status}")
                    result["offRoutes404"] = len(SHOWCASE_ROUTES)
            return {**result, "cssAssets200": len(css_seen)}
        finally:
            if server.poll() is None:
                server.terminate()
                try:
                    server.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for command in ("css", "ssr"):
        check = commands.add_parser(command)
        check.add_argument("nitro_dir", type=Path)
        check.add_argument("--app", choices=APPS, required=True)
        if command == "ssr":
            check.add_argument("--showcase-url", required=True)
            check.add_argument("--port", type=int, choices=range(65536), metavar="PORT",
                               help="loopback port override; 0 selects an available port")
            check.add_argument("--sbom", type=Path)
    args = parser.parse_args()
    try:
        root = args.nitro_dir.resolve()
        result = (check_css(root, args.app) if args.command == "css" else
                  check_ssr(root, args.app, args.showcase_url, args.port, args.sbom))
    except PortBlocked as exc:
        print(f"BLOCKED: {exc}", file=sys.stderr)
        return 2
    except (ArtifactError, OSError, HTTPException, RuntimeError, ValueError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    print(json.dumps({"status": "PASS", "check": args.command, "app": args.app, **result}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
