"""Supervise the checkout's private PG17 and local-only web stack on Linux."""

import argparse
import base64
import configparser
import errno
import fcntl
import hashlib
import http.client
import json
import os
import pwd
import re
import secrets
import shutil
import signal
import socket
import ssl
import stat
import subprocess
import sys
import tempfile
import time
from contextlib import ExitStack, contextmanager
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from lib.Project import loadProject

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
WEB = ROOT / "frontend-web"
STATE = ROOT / ".myweb-local"
DATA = STATE / "pgdata"
META = STATE / "identity.json"
TEST_INI = BACKEND / "config.test.ini"
APP_INI = STATE / "runtime.ini"
KEYS = STATE / "keys.json"
DEMO = STATE / "demo-password"
PYTHON = BACKEND / ".venv/bin/python"
CACHE = Path.home() / ".cache"
LOOPBACK = "127.0.0.1"
PORTS = (4100, 4101, 4102, 4110, 4443)
DATABASE = "mywebtemplate_test"
ROLES = {"DATABASE": "myweb_app", "DATABASE_MIGRATOR": "myweb_migrator"}
PG_FILES = ("postgresql.conf", "postgresql.auto.conf", "pg_hba.conf", "pg_ident.conf")
NEW_COPY = "기존 사본을 보존하고 새 사본에서 ./setup.sh를 실행하세요."
STALE_PG = ("PG 실행 상태가 남았습니다. 기존 ./dev.sh를 Ctrl+C로 종료하세요. "
            "계속되면 PID 파일을 지우지 말고 기존 사본을 보존한 채 새 사본에서 ./setup.sh를 실행하세요.")
BASE = {"PATH": os.environ["PATH"], "HOME": str(Path.home()), "TMPDIR": str(CACHE),
        "LC_ALL": "C.UTF-8", "PYTHONDONTWRITEBYTECODE": "1", "TZ": "Asia/Seoul"}
PG_ENV = {**BASE, "LC_ALL": "C", "PGCONNECT_TIMEOUT": "3", "PGPASSFILE": "/dev/null", "PGSSLMODE": "disable"}


class LocalError(Exception):
    """Safe to display: never include a subprocess command, output or environment."""


def require(condition, reason):
    if not condition:
        raise LocalError(reason)


def run(label, args, *, cwd=ROOT, env=BASE, data=b"", timeout=30):
    try:
        with subprocess.Popen(args, cwd=cwd, env=env, start_new_session=True, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
            try:
                stdout, _ = process.communicate(input=data, timeout=timeout)
            finally:
                if process.poll() is None:
                    os.killpg(process.pid, signal.SIGKILL)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise LocalError(f"{label}: {type(exc).__name__}. 설치 경로·권한을 확인하세요.") from None
    require(not process.returncode, f"{label} 실패 (exit {process.returncode}). 도구 버전·설정과 디스크 공간을 확인하세요.")
    return stdout


def private(path, directory=False):
    info = path.lstat()
    expected = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode) and info.st_nlink == 1
    require(expected and info.st_uid == os.getuid() and not info.st_mode & 0o077,
            f"전용 파일 권한 또는 소유자 불일치: {path.name}")


def check_port(port):
    """Reject competing local listeners, including IPv6-only localhost bindings."""
    for family, host in ((socket.AF_INET, LOOPBACK), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family) as probe:
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                probe.bind((host, port))
                probe.listen()
                port = probe.getsockname()[1]
        except OSError as error:
            if family == socket.AF_INET6 and error.errno in {
                errno.EAFNOSUPPORT, errno.EPROTONOSUPPORT, errno.EADDRNOTAVAIL,
            }:
                continue
            raise LocalError(f"{host} 포트 {port} 사용 불가. 점유 프로그램과 권한을 확인한 뒤 다시 실행하세요.") from None
    return port


def postgres_tools():
    binary = shutil.which("postgres") or "/usr/lib/postgresql/17/bin/postgres"
    folder = Path(binary).resolve().parent
    for tool in ("postgres", "initdb", "pg_controldata", "psql"):
        version = run(tool, [folder / tool, "--version"], env=PG_ENV)
        require(re.search(rb"\(PostgreSQL\) 17(?:\.|\s)", version), f"PostgreSQL 17 {tool} 필요")
    return folder


def system_id(pg):
    private(DATA, directory=True)
    require((DATA / "PG_VERSION").read_text().strip() == "17", f"PG17 데이터가 아닙니다. {NEW_COPY}")
    control = run("pg_controldata", [pg / "pg_controldata", DATA], env=PG_ENV).decode()
    match = re.search(r"^Database system identifier:\s+(\d+)$", control, re.MULTILINE)
    if match is None:
        raise LocalError("PG 식별자 확인 실패. 기존 사본을 보존하고 새 사본에서 ./setup.sh를 실행하세요.")
    return match[1]


def write_private(path, text):
    with path.open("x", encoding="utf-8") as output:
        output.write(text)


def fingerprint():
    paths = [TEST_INI, APP_INI, KEYS, DEMO, *(DATA / name for name in PG_FILES)]
    hashes = {}
    for path in paths:
        private(path)
        hashes[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
    return hashes


def initialize(pg):
    port = check_port(0)
    require(port not in (*PORTS, 5432), "PG 전용 포트 할당 실패")
    run("initdb", [pg / "initdb", "-D", DATA, "--locale=C", "-E", "UTF8", "--auth-local=peer",
                   "--auth-host=scram-sha-256"], env=PG_ENV, timeout=120)
    identifier = system_id(pg)
    # Restrict TCP to the two scoped roles and the dedicated database. Only the
    # initializing OS user has a corresponding admin role on the private socket.
    (DATA / "pg_hba.conf").write_text(
        "local all all peer\n"
        "host mywebtemplate_test myweb_app,myweb_migrator 127.0.0.1/32 scram-sha-256\n",
        encoding="ascii",
    )
    config = configparser.ConfigParser(interpolation=None)
    config.read(BACKEND / "config.example.ini", encoding="utf-8")
    for section, role in ROLES.items():
        config[section].update(type="postgresql", host=LOOPBACK, port=str(port), database=DATABASE,
                               user=role, password=secrets.token_urlsafe(32))
    config["DATABASE"]["query_watch"] = "false"
    config["SERVER"].update(port="4101", runtime="TEST", disable_transaction_routes="false")
    config["AUTH"]["secret_key"] = secrets.token_urlsafe(48)
    with TEST_INI.open("x", encoding="utf-8") as output:
        config.write(output)
    del config["DATABASE_MIGRATOR"]
    config["SERVER"]["disable_transaction_routes"] = "true"
    with APP_INI.open("x", encoding="utf-8") as output:
        config.write(output)
    write_private(KEYS, json.dumps({key: secrets.token_urlsafe(32) for key in ("hop", "state", "aead")}))
    write_private(DEMO, secrets.token_urlsafe(20) + "\n")
    metadata = {"root": str(ROOT), "port": port, "system_id": identifier, "files": fingerprint()}
    write_private(META, json.dumps(metadata))


def check_config(path, port):
    config = configparser.ConfigParser(interpolation=None)
    config.read(path, encoding="utf-8")
    expected = ROLES if path == TEST_INI else {"DATABASE": ROLES["DATABASE"]}
    require({s for s in config if s.startswith("DATABASE")} == expected.keys()
            and config["SERVER"]["runtime"] == "TEST", f"전용 테스트 설정 불일치. {NEW_COPY}")
    for section, role in expected.items():
        db = config[section]
        require((db["type"], db["host"], db.getint("port"), db["database"], db["user"])
                == ("postgresql", LOOPBACK, port, DATABASE, role) and db["password"], f"전용 DB 대상 불일치. {NEW_COPY}")
    return config


def verify_disk(pg):
    private(META)
    meta = json.loads(META.read_text())
    port = meta["port"]
    require(meta["root"] == str(ROOT) and type(port) is int and 1024 <= port <= 65535
            and port not in (*PORTS, 5432), f"사본 경로 또는 PG 전용 포트 불일치. {NEW_COPY}")
    require(system_id(pg) == meta["system_id"] and meta["files"] == fingerprint(),
            f"초기 PG 식별자 또는 보호된 설정이 변경되었습니다. {NEW_COPY}")
    check_config(TEST_INI, port)
    check_config(APP_INI, port)
    return meta


@contextmanager
def child(label, args, cwd, env, *, database=False):
    """Hold the actual process handle; never signal by a stale pidfile or port."""
    process = subprocess.Popen(args, cwd=cwd, env=env, start_new_session=True, stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        yield (label, process)
    finally:
        if process.poll() is None:
            process.send_signal(signal.SIGINT if database else signal.SIGTERM)
            try:
                process.wait(timeout=15 if database else 5)
            except subprocess.TimeoutExpired:
                process.send_signal(signal.SIGQUIT if database else signal.SIGKILL)
                process.wait(timeout=10)


def alive(children):
    for label, process in children:
        require(process.poll() is None, f"{label} 종료. 포트·설정을 확인하세요.")


def sql(pg, endpoint, port, database, statement, *, role=None, password=None):
    args = [pg / "psql", "-X", "-qAtw", "-v", "ON_ERROR_STOP=1", "-h", endpoint, "-p", str(port),
            "-U", role or pwd.getpwuid(os.getuid()).pw_name, "-d", database]
    env = PG_ENV if password is None else {**PG_ENV, "PGPASSWORD": password}
    return run("PG17 신원·역할 확인 또는 초기화", args, data=statement.encode(), env=env).decode().strip()


def verify_server(pg, server, sock, meta, db):
    alive([server])
    pid = (DATA / "postmaster.pid").read_text().splitlines()[0]
    require(pid == str(server[1].pid), "다른 PostgreSQL 프로세스 감지")
    result = sql(pg, sock, meta["port"], db, """
        SELECT current_setting('server_version_num')::integer / 10000, system_identifier,
               current_setting('data_directory'), current_setting('port'), current_setting('listen_addresses'),
               current_setting('unix_socket_directories'), current_database(), current_user
        FROM pg_control_system();
    """)
    require(result.split("|") == ["17", meta["system_id"], str(DATA), str(meta["port"]), LOOPBACK, sock, db,
                                  pwd.getpwuid(os.getuid()).pw_name], f"기동한 PG17 인스턴스 불일치. {NEW_COPY}")


def bootstrap(pg, sock, port):
    config = check_config(TEST_INI, port)
    # These are brand-new URL-safe random passwords, sent privately on stdin, not argv.
    app = config["DATABASE"]["password"]
    migrator = config["DATABASE_MIGRATOR"]["password"]
    require(all(re.fullmatch(r"[A-Za-z0-9_-]{43}", key) for key in (app, migrator)), "초기 암호 형식 오류")
    sql(pg, sock, port, "postgres", f"""
        CREATE ROLE myweb_migrator LOGIN PASSWORD '{migrator}';
        CREATE ROLE myweb_app LOGIN PASSWORD '{app}';
        CREATE DATABASE mywebtemplate_test OWNER myweb_migrator;
        ALTER DATABASE mywebtemplate_test SET timezone TO 'Asia/Seoul';
        REVOKE ALL ON DATABASE mywebtemplate_test FROM PUBLIC;
        GRANT CONNECT ON DATABASE mywebtemplate_test TO myweb_app;
    """)
    sql(pg, sock, port, DATABASE, """
        ALTER SCHEMA public OWNER TO myweb_migrator;
        REVOKE ALL ON SCHEMA public FROM PUBLIC;
        GRANT USAGE ON SCHEMA public TO myweb_app;
        ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
            GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO myweb_app;
        ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
            GRANT USAGE, SELECT ON SEQUENCES TO myweb_app;
    """)


def verify_roles(pg, port):
    config = check_config(TEST_INI, port)
    for section, role in ROLES.items():
        result = sql(pg, LOOPBACK, port, DATABASE, """
            SELECT current_database(), current_user, host(inet_server_addr()), inet_server_port(),
                   has_schema_privilege('public','CREATE'), has_database_privilege(current_database(),'CREATE'),
                   rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls
            FROM pg_roles WHERE rolname = current_user;
        """, role=role, password=config[section]["password"])
        ddl = "t" if section == "DATABASE_MIGRATOR" else "f"
        require(result.split("|") == [DATABASE, role, LOOPBACK, str(port), ddl, ddl, "f"], f"PG17 역할 분리 오류. {NEW_COPY}")


@contextmanager
def cluster(pg, fresh):
    meta = verify_disk(pg)
    port = check_port(meta["port"])
    require(not os.path.lexists(DATA / "postmaster.pid"), STALE_PG)
    with tempfile.TemporaryDirectory(dir=CACHE, prefix="myweb-pg-") as sock, child(
        "PostgreSQL", [pg / "postgres", "-D", DATA, "-h", LOOPBACK, "-p", str(port), "-k", sock,
                       "-c", "logging_collector=off", "-c", "log_statement=none"], STATE, PG_ENV, database=True,
    ) as server:
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            alive([server])
            pidfile = DATA / "postmaster.pid"
            if pidfile.exists() and pidfile.read_text().rstrip().endswith("ready"):
                break
            time.sleep(0.1)
        else:
            raise LocalError("PG17 준비 시간 초과")
        if fresh:
            verify_server(pg, server, sock, meta, "postgres")
            bootstrap(pg, sock, port)

        def verify():
            require(verify_disk(pg) == meta, f"PG 메타데이터 불일치. {NEW_COPY}")
            verify_server(pg, server, sock, meta, DATABASE)
            verify_roles(pg, port)

        verify()
        print(f"PG17 system_id={meta['system_id']} D={DATA} P={port} socket={sock} database={DATABASE} "
              "roles=myweb_migrator,myweb_app", flush=True)
        yield server, verify


def tls(core):
    host = urlsplit(core).hostname
    run("로컬 TLS 인증서", ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30",
        "-subj", f"/CN={host}", "-addext", f"subjectAltName=DNS:{host}", "-keyout", "tls.key", "-out", "tls.crt"], cwd=STATE)
    pub = run("TLS 공개 키", ["openssl", "x509", "-in", "tls.crt", "-pubkey", "-noout"], cwd=STATE)
    der = run("TLS SPKI", ["openssl", "pkey", "-pubin", "-outform", "der"], data=pub)
    (STATE / "spki").write_text(base64.b64encode(hashlib.sha256(der).digest()).decode() + "\n")


def prepare(local):
    print("동결 의존성 설치 및 두 앱 빌드…", flush=True)
    run("uv sync --locked", ["uv", "sync", "--locked"], cwd=BACKEND, timeout=600)
    run("pnpm install --frozen-lockfile", ["pnpm", "install", "--frozen-lockfile"], cwd=WEB, timeout=600)
    for app, name in (("web", "VITE_SHOWCASE_URL"), ("showcase", "SHOWCASE_ORIGIN")):
        run(f"{app} build:prod", ["pnpm", "--filter", f"@myweb/{app}", "run", "build:prod"], cwd=WEB,
            env={**BASE, "APP_ENV": "test", name: local["showcase"]}, timeout=600)


def backend_env():
    keys = json.loads(KEYS.read_text())
    hop = {"MYWEB_INTERNAL_HOP_KID": "local", "MYWEB_INTERNAL_HOP_KEYS_JSON": json.dumps({"local": keys["hop"]})}
    api = {**BASE, **hop, "APP_ENV": "test", "BACKEND_CONFIG": str(APP_INI), "LOG_DIR": str(STATE / "logs"),
           "MYWEB_STATE_TAG_SECRET": keys["state"]}
    session = {**api, "MYWEB_SESSION_AEAD_KID": "local", "MYWEB_SESSION_AEAD_KEY": keys["aead"]}
    return hop, api, session


def seed(api):
    run("데모 계정 생성", [PYTHON, ROOT / "scripts/cli/seed_demo_user.py", "--password-stdin"],
        cwd=BACKEND, env=api, data=DEMO.read_bytes())


def ready(children, port, path, core):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        alive(children)
        try:
            with socket.create_connection((LOOPBACK, port), timeout=3) as raw:
                host = f"{LOOPBACK}:{port}"
                client = raw
                if port == 4443:
                    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
                    context.load_verify_locations(cafile=str(STATE / "tls.crt"))
                    host = urlsplit(core).netloc
                    client = context.wrap_socket(raw, server_hostname=urlsplit(core).hostname)
                with client:
                    client.sendall(f"GET {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n".encode())
                    with http.client.HTTPResponse(client) as response:
                        response.begin()
                        require(response.status == 200, f"{port}{path}: HTTP {response.status}. 설정과 마이그레이션을 확인하세요.")
                        return
        except ConnectionRefusedError:
            time.sleep(0.1)
    raise LocalError(f"{port}{path} 준비 시간 초과")


def serve(server, local):
    hop, api, session = backend_env()
    common = {**BASE, "NODE_ENV": "production", "APP_ENV": "test", "NITRO_HOST": LOOPBACK}
    core = {**common, **hop, "NITRO_PORT": "4100", "PUBLIC_ORIGIN": local["core"], "BACKEND_ORIGIN": local["api"],
            "BFF_SESSION_STORE_ORIGIN": "http://127.0.0.1:4102"}
    showcase = {**common, "NITRO_PORT": "4110", "SHOWCASE_ORIGIN": local["showcase"]}
    services = [
        (4101, [PYTHON, "-m", "uvicorn", "server:app", "--host", LOOPBACK, "--port", "4101",
                "--no-proxy-headers", "--no-access-log"], BACKEND, api),
        (4102, [PYTHON, "-m", "internal.session_router"], BACKEND, session),
        (4100, ["node", "dist/prod/nitro/server/index.mjs"], WEB / "apps/web", core),
        (4110, ["node", "dist/prod/nitro/server/index.mjs"], WEB / "apps/showcase", showcase),
        (4443, ["node", ROOT / "scripts/cli/local_tls.mjs"], STATE, {**BASE, "PUBLIC_ORIGIN": local["core"]}),
    ]
    with ExitStack() as stack:
        children = [server]
        for port, args, cwd, env in services:
            check_port(port)
            children.append(stack.enter_context(child(f"서비스 {port}", args, cwd, env)))
            ready(children, port, "/readyz" if port in (4101, 4102) else "/", local["core"])
        print(f"READY {local['core']} · {local['showcase']} (종료: Ctrl+C)", flush=True)
        while True:
            alive(children)
            time.sleep(0.5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("setup", "dev"))
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--db-only", action="store_true")
    group.add_argument("--reset-and-pytest", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    setup = args.mode == "setup"
    tests = args.reset_and_pytest is not None
    require(not (setup and (tests or args.db_only)), "설치 옵션이 아닙니다.")
    require(os.getuid() != 0, "일반 사용자로 실행하세요.")
    os.umask(0o077)
    CACHE.mkdir(exist_ok=True)
    local = loadProject()["local"]
    require(pwd.getpwuid(os.getuid()).pw_name not in ROLES.values(),
            "PostgreSQL 전용 역할과 다른 로컬 사용자로 실행하세요.")
    require(run("Node", ["node", "-v"]).strip() == b"v26.15.0", "Node 26.15.0 LTS를 PATH에 설치하세요.")
    require(run("pnpm", ["pnpm", "-v"]).strip() == b"11.5.1", "pnpm 11.5.1을 PATH에 설치하세요.")
    pg = postgres_tools()
    require(not os.path.lexists(BACKEND / "config.ini"), "기존 config.ini 감지. 설정 없는 새 사본을 사용하세요.")
    fresh = not os.path.lexists(STATE)
    if fresh:
        require(setup, "먼저 ./setup.sh를 실행하세요.")
        require(not os.path.lexists(TEST_INI), "기존 config.test.ini 감지. 설정 없는 새 사본을 사용하세요.")
    else:
        private(STATE, directory=True)
        require(META.is_file(), "설치 정보가 없습니다. 전용 폴더를 보존하고 새 사본에서 ./setup.sh를 실행하세요.")
        previous = verify_disk(pg)
        check_port(previous["port"])
        require(not os.path.lexists(DATA / "postmaster.pid"), STALE_PG)
        if not setup:
            require((STATE / "seeded").is_file(), "설치가 완료되지 않았습니다. 먼저 ./setup.sh를 다시 실행하세요.")
    if not (tests or args.db_only):
        for port in PORTS:
            check_port(port)
    with ExitStack() as stack:
        descriptor = os.open(ROOT, os.O_RDONLY | os.O_DIRECTORY)
        stack.callback(os.close, descriptor)
        fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if setup:
            prepare(local)
            if fresh:
                STATE.mkdir(mode=0o700)
                initialize(pg)
            for name in ("tls.key", "tls.crt", "spki"):
                if os.path.lexists(STATE / name):
                    private(STATE / name)
            tls(local["core"])
        with cluster(pg, fresh) as (server, verify):
            _, api, session = backend_env()
            if setup:
                run("Alembic upgrade", [PYTHON, "-m", "alembic", "upgrade", "head"], cwd=BACKEND,
                    env={**api, "BACKEND_CONFIG": str(TEST_INI)}, timeout=120)
                if not (STATE / "seeded").exists():
                    verify()
                    seed(api)
                    write_private(STATE / "seeded", "ok\n")
                print("설치 완료. ./dev.sh 로 시작하세요.")
            elif tests:
                result = subprocess.run(
                    [PYTHON, "-m", "pytest", *args.reset_and_pytest],
                    cwd=BACKEND,
                    env={**session, "BACKEND_CONFIG": str(TEST_INI), "MYWEB_TEST_DB_MUTATION_APPROVED": "1"},
                    check=False,
                )
                verify()
                seed(api)
                return result.returncode
            elif args.db_only:
                print("READY PG17 (종료: Ctrl+C)", flush=True)
                while True:
                    alive([server])
                    time.sleep(0.5)
            else:
                serve(server, local)
    return 0


def stop(_signal, _frame):
    raise KeyboardInterrupt


if __name__ == "__main__":
    signal.signal(signal.SIGHUP, stop)
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("실행을 중지했습니다.", file=sys.stderr)
        sys.exit(130)
    except LocalError as error:
        sys.exit(str(error))
    except (OSError, ValueError, KeyError, TypeError, configparser.Error, subprocess.SubprocessError, http.client.HTTPException) as error:
        sys.exit(f"로컬 실행 중단: {type(error).__name__}. 전용 경로·권한·설정 및 실행 중인 사본을 확인하세요. "
                 "설치가 중단됐다면 기존 사본을 보존하고 새 사본에서 ./setup.sh를 실행하세요.")
