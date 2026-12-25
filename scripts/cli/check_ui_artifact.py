"""Nitro 산출물의 공통 UI CSS와 독립 SSR 실행 계약을 검사한다."""

import argparse
import gzip
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass, field
from html.parser import HTMLParser
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from urllib.parse import urljoin, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from lib.Project import loadProject

CHECKOUT = Path(__file__).resolve().parents[2]
PROJECT = loadProject()
APPS = {"web": (4100, PROJECT["name"]), "showcase": (4110, PROJECT["name"] + " Showcase")}
SHOWCASE_ORIGINS = {PROJECT[env]["showcase"]: PROJECT[env]["core"] for env in ("local", "live")}
SHOWCASE_HOSTS = {urlsplit(origin).hostname for origin in SHOWCASE_ORIGINS}
SHOWCASE_ROUTES = (
    "/component", "/portfolio", "/sample", "/sample/dashboard", "/sample/crud",
    "/sample/form", "/sample/admin", "/sample/portfolio",
)
SHOWCASE_TOKENS = re.compile(r"--(?:color-|dark-)?(?:hero|tooltip)-")
RICH_MARKERS = rb"pdf[._-]worker|pdfjs[-_]dist|easychart|easyeditor|pdfviewer|samplepdf"
FORBIDDEN_ASSET_NAME = re.compile(rb"showcase|^(?:sample|portfolio)(?:[.-]|$)|" + RICH_MARKERS + rb"|\.pdf$", re.IGNORECASE)
FORBIDDEN_ASSET_CONTENT = re.compile(rb"@myweb/showcase|" + RICH_MARKERS, re.IGNORECASE)
COMMENT = re.compile(r"/\*[\s\S]*?\*/")
UNRESOLVED_DIRECTIVE = re.compile(r"@(?:import|source|theme)\b", re.IGNORECASE)
REM_VALUE = re.compile(r"(?<![\w.-])-?\d*\.?\d+rem\b", re.IGNORECASE)
CSS_LITERAL = re.compile(
    r'''"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\burl\((?:\\.|[^)\\])*\)|/\*[\s\S]*?\*/''', re.IGNORECASE,
)
CSS_NUMBER = r"[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?"
PX_VALUE = re.compile(rf"(?<![\w.-])({CSS_NUMBER})px\b", re.IGNORECASE)
LENGTH = re.compile(rf"{CSS_NUMBER}(?:[a-z]+|%)?$", re.IGNORECASE)
RING_GEOMETRY = re.compile(
    r"(?:var\(--tw-ring-inset\s*,\s*\)|inset)?\s*0\s+0\s+0\s+"
    rf"(?:({CSS_NUMBER}px)|calc\(\s*({CSS_NUMBER}px)\s*\+\s*var\(--tw-ring-offset-width\)\s*\))"
    r"(?:\s+[^;]+)?$", re.IGNORECASE,
)
BREAKPOINTS = frozenset((768.0, 1280.0, 1468.0))
HAIRLINE_PROPERTIES = frozenset({
    "border", "border-width", "border-top", "border-top-width", "border-right", "border-right-width",
    "border-bottom", "border-bottom-width", "border-left", "border-left-width",
    "border-block", "border-block-width", "border-block-start", "border-block-start-width",
    "border-block-end", "border-block-end-width", "border-inline", "border-inline-width",
    "border-inline-start", "border-inline-start-width", "border-inline-end", "border-inline-end-width",
    "outline", "outline-width", "--tw-ring-offset-width",
})
SHADOW_PROPERTIES = frozenset({"box-shadow", "--tw-shadow"})
SR_ONLY_PROPERTIES = frozenset({"width", "height", "margin"})
PREFLIGHT_GEOMETRY = {
    ("::file-selector-button", "margin-inline-end", "4px"),
    (":where(select:is([multiple],[size])) optgroup option", "padding-inline-start", "20px"),
}
UNBOUNDED_RADIUS = frozenset({"2147483647px", "3.4028235e+38px"})
REQUIRED_CSS_RULES = (
    r".disabled\:opacity-55", "dialog[data-variant=", "dialog::backdrop",
    "@starting-style", "allow-discrete", "myweb-toast-in", "prefers-reduced-motion",
)
ROUTE_JS_LIMIT = 200_000
STATIC_IMPORT = re.compile(r"""\b(?:from|import)\s*["']\./([\w.-]+\.js)["']""")
# The Start manifest is generated JavaScript; Node reads it so that no second parser is needed.
READ_START_MANIFEST = (
    "const manifest = await import(process.argv[1]);"
    "process.stdout.write(JSON.stringify(Object.values(manifest)[0]().routes));"
)


class ArtifactError(Exception):
    """산출물의 검증 조건을 충족하지 못함."""


class PortBlocked(ArtifactError):
    """별도 프로세스의 리스너 때문에 독립 검증을 시작할 수 없음."""


def require(condition, message):
    if not condition:
        raise ArtifactError(message)


@dataclass
class CssDeclaration:
    """선택자 문맥을 포함한 단일 CSS 선언."""

    prop: str
    value: str
    chain: tuple


def scan_css(css):
    """주석 제거된 CSS를 선언과 블록 문맥으로 분해한다."""
    declarations = []
    preludes = []
    chain = []
    buffer = []
    css = CSS_LITERAL.sub(" ", css)
    for char in css:
        if char == "{":
            prelude = "".join(buffer).strip()
            chain.append(prelude)
            preludes.append(prelude)
            buffer = []
        elif char in ";}":
            statement = "".join(buffer).strip()
            buffer = []
            if statement and ":" in statement:
                prop, value = statement.split(":", 1)
                declarations.append(CssDeclaration(prop.strip(), value.strip(), tuple(chain)))
            if char == "}" and chain:
                chain.pop()
        else:
            buffer.append(char)
    return declarations, preludes


def query_issue(prelude):
    """미디어·컨테이너 쿼리의 고정 px 브레이크포인트 검증."""
    if not re.match(r"@(?:media|container)\b", prelude, re.IGNORECASE):
        return None
    for match in PX_VALUE.finditer(prelude):
        if float(match.group(1)) not in BREAKPOINTS:
            return f"fixed px in query {prelude}"
    return None


def shadow_offsets(value):
    """레이어마다 색상·inset을 제외한 처음 두 길이의 위치만 반환한다."""
    depth = 0
    start = 0
    position = 0
    for index, char in enumerate(value + ","):
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
        elif depth == 0 and (char.isspace() or char == ","):
            token = value[start:index].lower()
            if LENGTH.fullmatch(token) or token.startswith(("calc(", "min(", "max(", "clamp(", "var(")):
                if position < 2 and PX_VALUE.fullmatch(token):
                    yield start
                position += 1
            if char == ",":
                position = 0
            start = index + 1


def ring_width_position(declaration):
    """Tailwind의 링 스프레드 외의 px 선언은 예외로 처리하지 않는다."""
    if declaration.prop not in {"--tw-ring-shadow", "--tw-inset-ring-shadow"}:
        return None
    match = RING_GEOMETRY.fullmatch(declaration.value)
    if match:
        return match.start(1) if match[1] else match.start(2)
    return None


def declaration_issue(declaration):
    """선택자·속성 문맥을 반영한 금지 고정 px 검증."""
    matches = list(PX_VALUE.finditer(declaration.value))
    if not matches:
        return None
    selector = declaration.chain[-1] if declaration.chain else ""
    offsets = set(shadow_offsets(declaration.value)) if declaration.prop in SHADOW_PROPERTIES else set()
    ring = ring_width_position(declaration)
    for match in matches:
        amount = float(match.group(1))
        if amount == 0:
            continue
        if match.start() in offsets and abs(amount) in {1, 2}:
            continue
        if match.start() == ring and amount in {1, 2}:
            continue
        if declaration.prop == "border-radius" and match.group(0) in UNBOUNDED_RADIUS:
            continue
        if declaration.prop in HAIRLINE_PROPERTIES and amount in {1, 2}:
            continue
        if selector == ".sr-only" and declaration.prop in SR_ONLY_PROPERTIES and abs(amount) == 1:
            continue
        if selector == ".container" and declaration.prop == "max-width" and amount in BREAKPOINTS:
            continue
        if (selector, declaration.prop, declaration.value) in PREFLIGHT_GEOMETRY:
            continue
        return f"fixed px in {selector or '<root>'} {declaration.prop}: {match.group(0)}"
    return None


def check_css(root, app):
    files = sorted((root / "public").rglob("*.css"))
    require(files, "no CSS assets under public/")
    combined = []
    for path in files:
        text = COMMENT.sub("", path.read_text(encoding="utf-8"))
        require(REM_VALUE.search(text), f"{path.name}: no rem unit")
        require(not UNRESOLVED_DIRECTIVE.search(text), f"{path.name}: unresolved directive")
        declarations, preludes = scan_css(text)
        for prelude in preludes:
            issue = query_issue(prelude)
            require(not issue, f"{path.name}: {issue}")
        for declaration in declarations:
            issue = declaration_issue(declaration)
            require(not issue, f"{path.name}: {issue}")
        combined.append(text)
    css = "\n".join(combined)
    for marker in REQUIRED_CSS_RULES:
        require(marker in css, f"missing CSS rule: {marker}")
    tokens = SHOWCASE_TOKENS.findall(css)
    if app == "showcase":
        for token in ("--hero-surface", "--tooltip-bg"):
            require(re.search(rf"{token}\s*:", css), f"missing Showcase token: {token}")
    else:
        require(not tokens, "Core contains Showcase hero or tooltip tokens")
    return {"cssFiles": len(files), "showcaseTokenReferences": len(tokens)}


def screen_scripts(routes):
    """루트에서 각 화면까지 이어지는 라우트의 초기 스크립트를 화면 주소별로 합친다."""
    parents = {child: name for name, route in routes.items() for child in route.get("children") or ()}
    screens = {}
    for name, route in routes.items():
        if name == "__root__" or route.get("children"):
            continue
        require(route.get("preloads"), f"screen without its own script: {name}")
        chain = [name]
        while chain[-1] in parents:
            chain.append(parents[chain[-1]])
        require(chain[-1] == "__root__", f"route outside the root: {name}")
        path = "/".join(part for part in name.split("/") if part and not part.startswith("_"))
        screens[f"/{path}"] = {script for item in chain for script in routes[item].get("preloads") or ()}
    require(screens, "Start manifest has no screen")
    return screens


def check_budget(root):
    """화면마다 처음 받는 JS와 그 정적 import를 모두 합친 gzip 크기를 제한한다."""
    manifests = list((root / "server").glob("_tanstack-start-manifest_v-*.mjs"))
    require(len(manifests) == 1, f"expected one Start manifest, found {len(manifests)}")
    output = subprocess.run(
        ["node", "--input-type=module", "--eval", READ_START_MANIFEST, manifests[0].resolve().as_uri()],
        capture_output=True, text=True, timeout=10, check=False,
    )
    require(output.returncode == 0, "Start manifest could not be read")
    assets = root / "public/assets"
    sizes, imports = {}, {}
    for path in assets.glob("*.js"):
        source = path.read_bytes()
        sizes[path.name] = len(gzip.compress(source, 6, mtime=0))
        imports[path.name] = STATIC_IMPORT.findall(source.decode(errors="replace"))
    result, initial = {}, set()
    for screen, scripts in screen_scripts(json.loads(output.stdout)).items():
        pending, loaded = [script.removeprefix("/assets/") for script in scripts], set()
        while pending:
            name = pending.pop()
            if name not in loaded:
                require(name in sizes, f"{screen}: missing script {name}")
                loaded.add(name)
                pending.extend(imports[name])
        initial |= loaded
        result[screen] = sum(sizes[name] for name in loaded)
    over = {screen: size for screen, size in result.items() if size > ROUTE_JS_LIMIT}
    require(not over, f"initial route JS above {ROUTE_JS_LIMIT} gzip bytes: {over}")
    deferred = {name: size for name, size in sizes.items() if name not in initial}
    return {"limit": ROUTE_JS_LIMIT, "largest": max(result.values()), "routes": dict(sorted(result.items())),
            "deferredScripts": len(deferred), "deferredBytes": sum(deferred.values())}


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
        if tag == "link" and "stylesheet" in (attributes.get("rel") or "").lower().split() and attributes.get("href"):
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


def dependency_names(node, names=None):
    """pnpm list 트리에서 모든 프로덕션 의존 패키지 이름을 수집한다."""
    names = set() if names is None else names
    if isinstance(node, dict):
        for key, value in node.items():
            if key in {"dependencies", "optionalDependencies"} and isinstance(value, dict):
                for name, child in value.items():
                    names.add(name)
                    dependency_names(child, names)
            else:
                dependency_names(value, names)
    elif isinstance(node, list):
        for item in node:
            dependency_names(item, names)
    return names


def check_consumer_off(root, sbom, retired=()):
    tree = json.loads(sbom.read_text(encoding="utf-8"))
    require(isinstance(tree, list) and len(tree) == 1 and isinstance(tree[0], dict)
            and tree[0].get("name") == "@myweb/web", "expected Core pnpm list --prod --depth Infinity --json")
    dependencies = tree[0].get("dependencies")
    require(isinstance(dependencies, dict) and {"@myweb/ui", "react"} <= dependencies.keys(),
            "Core production dependency tree missing UI or React")
    require(not FORBIDDEN_ASSET_CONTENT.search(json.dumps(tree).encode()),
            "Core production dependency tree contains Showcase or a rich dependency")
    retained = sorted(set(retired) & dependency_names(tree))
    require(not retained, f"Core production dependency tree retains retired packages: {', '.join(retained)}")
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


def check_ssr(root, app, showcase_url, requested_port, sbom, retired=()):
    check_isolation(root)
    if app == "web" and not showcase_url:
        require(sbom is not None, "Core OFF requires --sbom")
        check_consumer_off(root, sbom, retired)
    elif retired:
        raise ArtifactError("--retired is only accepted for Core OFF")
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
                links = [href for href, label in home.anchors if label == "Core로 돌아가기"]
                require(links == [SHOWCASE_ORIGINS[showcase_url]], f"unexpected Showcase Core links: {links}")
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
    for command in ("css", "budget", "ssr"):
        check = commands.add_parser(command)
        check.add_argument("nitro_dir", type=Path)
        check.add_argument("--app", choices=APPS, required=True)
        if command == "ssr":
            check.add_argument("--showcase-url", required=True)
            check.add_argument("--port", type=int, choices=range(65536), metavar="PORT",
                               help="loopback port override; 0 selects an available port")
            check.add_argument("--sbom", type=Path)
            check.add_argument("--retired", action="append", default=[], metavar="PACKAGE",
                               help="retired production dependency that must be absent from the SBOM")
    args = parser.parse_args()
    try:
        root = args.nitro_dir.resolve()
        if args.command == "css":
            result = check_css(root, args.app)
        elif args.command == "budget":
            result = check_budget(root)
        else:
            result = check_ssr(root, args.app, args.showcase_url, args.port, args.sbom, args.retired)
    except PortBlocked as exc:
        print(f"BLOCKED: {exc}", file=sys.stderr)
        return 2
    except (ArtifactError, OSError, HTTPException, RuntimeError, ValueError, subprocess.SubprocessError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    print(json.dumps({"status": "PASS", "check": args.command, "app": args.app, **result}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
