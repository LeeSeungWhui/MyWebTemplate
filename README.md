# MyWebTemplate

MyWebTemplate v2는 웹 서비스의 로그인, 대시보드, 업무 목록과 UI 컴포넌트를 제공하는 스타터다.

| 경로 | 역할 |
| --- | --- |
| `frontend-web/apps/web` | Core: TanStack Start, Vite 8, React 19.3 + React Compiler, Tailwind v4, `useState`/`useImmer`/`Zustand`, TypeScript 7 |
| `frontend-web/apps/showcase` | 별도 호스트의 UI·CRUD 데모. 로컬 픽스처만 사용하며 Core 세션·API·DB와 연결하지 않음 |
| `frontend-web/packages/api-codegen` | OpenAPI에서 Core SDK를 생성. TypeScript 6은 이 패키지에만 격리 |
| `backend` | `uv`, Python 3.15(3.14 호환), FastAPI async, SQLAlchemy 2.1 + `asyncpg`, Alembic, PostgreSQL 17 단일 스토어 |
| `frontend-app` | Web + Backend 확정 이후 포팅 예정. 현재 빌드·CI 대상 아님 |

Next.js v1은 `archive/v1-next` 태그로 보존한다. v2는 Next.js, SQLite 또는 Redis에 의존하지 않는다.

## 현재 FE 계약 (2026-12-12)

- 규칙 정본: `tanstack-start-rule-preset` = React Common Base v1.1(`RC-00`–`RC-29`) + TanStack Start Extension v1.0(`TS-01`–`TS-10`). 유효 40개 ID, checklist 39개. Legacy `tanstack-start-frontend-rule-preset`은 사용하지 않는다.
- HTTP: 공개 업무 operation은 `GET`/`POST`만. 갱신 `/{id}/update`, 삭제 bodyless `/{id}/delete`. 그 밖의 메서드는 BFF가 405로 거절한다.
- API: `Api.loadData`(loader) / `Api.useGet` / `Api.usePost` 3-method facade + 중앙 `{code,message}` 오류 알람 + BFF safe error projection.
- 폼·상태·스타일: `@myweb/ui/form` `useAppForm`(+Showcase `extendForm`), `useState`/`useImmer`/SSR 격리 `Zustand`, `rem` 전용(1–2px hairline 예외), 모든 컴포넌트 7섹션 마커.
- 검증: `biome check . --error-on-warnings`, `eslint --max-warnings 0`, `tsgo`, `vitest`, 3-preset rule gate, Core OFF SBOM `--retired valtio`.

## 새 체크아웃 Quickstart (로컬 격리 환경)

Linux에 Bash, Git, Node 26, `uv`, PostgreSQL 17(`psql` 포함), `curl`, `ss`를 준비한다. 운영 DB나 이미 쓰는 테스트 DB 대신 **이 체크아웃 전용 빈 PostgreSQL 인스턴스**에서만 실행한다. API·Core·Showcase는 각각 4101·4100·4110의 loopback에 바인딩한다.

### 1. 잠금 파일로 설치

```bash
git clone <repository-url>
cd MyWebTemplate
source ./env.sh
export PYTHONDONTWRITEBYTECODE=1
npm install --global pnpm@11.5.1  # 이미 있으면 생략
pnpm -C frontend-web install --frozen-lockfile
(cd backend && uv sync --locked)
```

### 2. 테스트 DB와 역할 준비

전용 PG 17 인스턴스의 `postgres` DB에 관리자로 접속해 아래를 한 번 실행한다. 두 역할의 암호는 `\password` 프롬프트에서 서로 다르게 입력한다.

```sql
CREATE ROLE myweb_migrator LOGIN;
CREATE ROLE myweb_app LOGIN;
\password myweb_migrator
\password myweb_app
CREATE DATABASE mywebtemplate_test OWNER myweb_migrator;
\connect mywebtemplate_test
ALTER DATABASE mywebtemplate_test SET timezone TO 'Asia/Seoul';
REVOKE ALL ON DATABASE mywebtemplate_test FROM PUBLIC;
GRANT CONNECT ON DATABASE mywebtemplate_test TO myweb_app;
ALTER SCHEMA public OWNER TO myweb_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO myweb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO myweb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO myweb_app;
```

아래 명령은 DB 접속 정보를 담을 로컬 파일을 만든다.

```bash
install -m 600 backend/config.example.ini backend/config.test.ini
```

`backend/config.test.ini`의 `[DATABASE]`와 `[DATABASE_MIGRATOR]`에 같은 loopback 주소/포트, `mywebtemplate_test`, 각 역할의 암호를 넣는다. `[SERVER]`는 `port = 4101`, `backendHost = http://127.0.0.1:4101`, `runtime = TEST`, `disable_transaction_routes = false`로 바꾼다. `[AUTH] secret_key`에는 별도로 만든 무작위 JWT 서명 키를 설정한다. 이 파일은 커밋하지 않는다.
`[DATABASE] query_watch`는 백엔드 CI와 같은 조건으로 검증하려면 `false`로 설정한다.

다음은 같은 셸에서 테스트용 키를 생성하는 예다. 운영 자격증명을 재사용하지 않는다.

```bash
export BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1
export LOG_DIR="$(mktemp -d)"
export MYWEB_INTERNAL_HOP_KID=local MYWEB_SESSION_AEAD_KID=local
MYWEB_STATE_TAG_SECRET=$(python3 -c 'from secrets import token_urlsafe; print(token_urlsafe(32))')
MYWEB_INTERNAL_HOP_KEYS_JSON=$(python3 -c 'import json, secrets; print(json.dumps({"local": secrets.token_urlsafe(32)}))')
MYWEB_SESSION_AEAD_KEY=$(python3 -c 'from secrets import token_urlsafe; print(token_urlsafe(32))')
export MYWEB_STATE_TAG_SECRET MYWEB_INTERNAL_HOP_KEYS_JSON MYWEB_SESSION_AEAD_KEY
```

### 3. 계약·스키마·테스트 검증

```bash
python3 scripts/cli/qa_case_sync_pst.py .
pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated
(
  cd backend
  uv run --locked python ../frontend-web/packages/api-codegen/export-openapi.py --check
  uv run --locked alembic upgrade head
  uv run --locked alembic check
  uv run --locked pytest -p no:cacheprovider -W error::Warning
)
```

백엔드 통합 테스트는 실패·경고·skip 0이어야 한다. 테스트 스위트는 전용 DB의 데이터를 초기화하므로 다른 데이터를 넣지 않는다. 웹·Showcase 품질, 빌드, Compiler 및 경계 검사 명령은 [웹 CI](.github/workflows/frontend-web.yml)에 있다. HWI 스킬이 설치된 환경에서는 [프로필](docs/hwi-work-profile.md)의 전체 rule-gate와 어댑터 `--policy-only`도 실행한다. 새 클론의 정책 검사와 활성 체크아웃의 Ready-Set fingerprint 재검증은 별개다.

GitHub-hosted `ubuntu-latest`에는 `~/.omp/agent/skills`가 없으므로 `hwi-rule-gate`와 `validate_project_adapter.py`는 `not_applicable_hosted_runner`다. hwiServer 로컬 Go/Check/Prove 또는 `HWI_REQUIRE_HOST_HARNESS=1` 러너의 HWI 검사가 정본 차단 게이트이며, 필수 스크립트가 없으면 실패한다.

`doc_sync_check_pst.py`와 `validate_project_adapter.py --completion`은 `verified_source_revision == HEAD`를 요구한다. `HEAD`가 바뀌는 커밋 직후 메인이 활성 체크아웃의 Completion·Go-Check Queue·Row Closure Matrix 3개 `docs/set/READY-SET-*.md`를 현재 HEAD·소스 스냅샷으로 re-pin하고 두 검사를 실행한다. Re-pin은 frontmatter의 `verified_source_*`와 날짜 키(`source_verified_at`/`updated_at`)만 갱신하고, 본문의 `archive/v1-next` SHA 등 기록은 변경하지 않는다. Git 문서가 유일 정본이다. 외부 scratch 생성기를 쓰거나 HEAD를 다시 바꾸는 단독 re-pin 커밋을 만들지 않는다.

### 4. 기동 및 로그인·목록 확인

로컬 데모 암호는 argv 대신 환경변수 또는 stdin으로 넘긴다. `--password-stdin`과 호환용 `--password`는 함께 쓸 수 없으며, 둘 중 하나를 지정하면 `MYWEB_DEMO_PASSWORD`보다 우선한다. 운영 모드는 명시적 비밀번호가 필요하고 내장 테스트 암호를 거부한다.

```bash
IFS= read -rs -p 'Local demo password: ' MYWEB_DEMO_PASSWORD; printf '\n'
(cd backend && MYWEB_DEMO_PASSWORD="$MYWEB_DEMO_PASSWORD" uv run --locked python ../scripts/cli/seed_demo_user.py)
unset MYWEB_DEMO_PASSWORD
```

stdin을 쓰려면 위 시드 호출 대신 다음을 실행한다.

```bash
IFS= read -rs -p 'Local demo password: ' DEMO_PASSWORD; printf '\n'
printf '%s\n' "$DEMO_PASSWORD" | (cd backend && uv run --locked python ../scripts/cli/seed_demo_user.py --password-stdin)
unset DEMO_PASSWORD
```

```bash
backend/run.sh start
curl --fail --silent --show-error http://127.0.0.1:4101/readyz
```

다음 스모크는 기본 시드 계정으로 앱 JSON 로그인 후 보호 목록을 읽고 상태 코드만 출력한다. 터미널에서 데모 암호를 입력한다.

```bash
python3 - <<'PY'
import getpass
import json
from urllib.request import Request, urlopen

origin = "http://127.0.0.1:4101"
payload = json.dumps({
    "username": "demo@demo.demo",
    "password": getpass.getpass("Local demo password: "),
}).encode()
with urlopen(Request(origin + "/api/v1/auth/app/login", payload,
                     {"Content-Type": "application/json"}), timeout=5) as login:
    token = json.load(login)["result"]["accessToken"]
    print("login:", login.status)
with urlopen(Request(origin + "/api/v1/dashboard",
                     headers={"Authorization": "Bearer " + token}), timeout=5) as listing:
    assert isinstance(json.load(listing)["result"]["dataTemplateList"], list)
    print("dashboard list:", listing.status)
PY
backend/run.sh stop
```

Core와 Showcase는 새 셸에서 각각 빌드/기동한다. Showcase에는 백엔드·DB·세션 키를 주입하지 않는다.

```bash
source ./env.sh
VITE_SHOWCASE_URL=http://showcase.localhost:4110 pnpm -C frontend-web --filter @myweb/web run build:prod
APP_ENV=test PUBLIC_ORIGIN=http://127.0.0.1:4100 pnpm -C frontend-web --filter @myweb/web run start:prod
```

```bash
source ./env.sh
export APP_ENV=prod SHOWCASE_ORIGIN=http://showcase.localhost:4110
pnpm -C frontend-web --filter @myweb/showcase run build:prod
pnpm -C frontend-web --filter @myweb/showcase run start:prod
```

Core 랜딩 `http://127.0.0.1:4100/`에서 Showcase 링크를 확인한다. Showcase 없는 소비자 빌드는 `VITE_SHOWCASE_URL=''`로 Core를 다시 빌드한다. Core 브라우저 로그인은 HTTPS `__Host-sid` 쿠키와 4102의 별도 내부 세션 리스너가 필요하다. [로컬 TLS 및 전체 검증 시나리오](docs/qa/QA-FE-WEB-RELEASE-001.md)는 위의 직접 API 스모크와 별개다.
