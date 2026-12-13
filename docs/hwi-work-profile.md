---
schema_version: hwi.profile/v0
id: myweb-hwi-work-profile
type: profile
name: MyWebTemplate Web+Backend HWI Work Profile
project_root: /data/workspace/My/MyWebTemplate
docs_base: docs
status: active
owner: hwi
updated_at: 2026-12-12
vcs_adapter: git
db_naming_sql_dialect: postgresql
source_roots:
  - frontend-web
  - backend
source_snapshot_policy: required
ready_set_completion_report: docs/set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md
material_boundary_route: host-approval
frameworks:
  - tanstack-start-frontend-active
  - fastapi-backend-active
  - react-native-app-deferred
rule_presets:
  - tanstack-start-rule-preset
  - fastapi-backend-rule-preset
  - db-naming-rule-preset
react_common_source_roots:
  - frontend-web/apps/web/src
  - frontend-web/apps/showcase/src
  - frontend-web/packages/ui/src
react_common_test_roots:
  - frontend-web/apps/web/tests
  - frontend-web/apps/showcase/tests
react_common_control_roots:
  - frontend-web/packages/ui/src/components
  - frontend-web/apps/showcase/src/components/controls
react_common_api_boundary_files:
  - frontend-web/apps/web/src/lib/api/index.ts
  - frontend-web/apps/web/src/lib/api/client.ts
  - frontend-web/apps/web/src/server/originPolicy.server.ts
  - frontend-web/apps/web/src/server/bffTransport.server.ts
  - frontend-web/apps/web/src/server/sessionAuth.server.ts
react_common_auth_boundary_files:
  - frontend-web/apps/web/src/server/sessionAuth.server.ts
react_common_logger_files:
  - frontend-web/apps/web/src/server/logger.server.ts
react_common_css_imports:
  - 'frontend-web/apps/web/src/routes/__root.tsx -> frontend-web/apps/web/src/styles/app.css'
  - 'frontend-web/apps/showcase/src/routes/__root.tsx -> frontend-web/apps/showcase/src/styles/app.css'
react_common_link_components:
  - '@tanstack/react-router#Link'
react_common_breakpoints: [768px, 1280px, 1468px]
react_common_author: LSH
react_common_a11y_min_score: 90
react_common_unit_coverage_min_pct: 70
react_common_lcp_limit_ms: 2500
react_common_inp_limit_ms: 200
react_common_cls_limit: 0.1
react_common_lighthouse_perf_min_score: 80
react_common_route_js_gzip_max_bytes: 200000
tanstack_start_apps:
  - 'frontend-web/apps/web/src -> frontend-web/apps/web/src/routes'
  - 'frontend-web/apps/showcase/src -> frontend-web/apps/showcase/src/routes'
tanstack_start_generated_api_roots:
  - frontend-web/apps/web/src/lib/api/generated
tanstack_start_api_modules:
  - 'frontend-web/apps/web/src -> @/lib/api -> frontend-web/apps/web/src/lib/api/index.ts'
tanstack_start_transport_files:
  - frontend-web/apps/web/src/lib/api/client.ts
tanstack_start_server_boundary_files:
  - frontend-web/apps/web/src/lib/api/client.ts
  - frontend-web/apps/web/src/lib/theme.ts
  - frontend-web/apps/showcase/src/lib/theme.ts
tanstack_start_server_import_edges:
  - 'frontend-web/apps/web/src/lib/api/client.ts -> frontend-web/apps/web/src/server/bffTransport.server.ts'
  - 'frontend-web/apps/web/src/lib/api/client.ts -> @tanstack/react-start/server'
  - 'frontend-web/apps/web/src/lib/theme.ts -> frontend-web/apps/web/src/server/theme.server.ts'
  - 'frontend-web/apps/web/src/lib/theme.ts -> @tanstack/react-start/server'
  - 'frontend-web/apps/showcase/src/lib/theme.ts -> frontend-web/apps/showcase/src/server/theme.server.ts'
  - 'frontend-web/apps/showcase/src/lib/theme.ts -> @tanstack/react-start/server'
tanstack_start_form_factory_files:
  - frontend-web/packages/ui/src/form/useAppForm.ts
tanstack_start_form_extension_files:
  - frontend-web/apps/showcase/src/lib/form/useAppForm.ts
tanstack_start_form_adapter_roots:
  - frontend-web/packages/ui/src/form
  - frontend-web/apps/showcase/src/lib/form
tanstack_start_auth_route_entries:
  - frontend-web/apps/web/src/routes/login/index.tsx
  - frontend-web/apps/web/src/routes/signup/index.tsx
  - frontend-web/apps/web/src/routes/forgot-password/index.tsx
  - frontend-web/apps/web/src/routes/reset-password/index.tsx
  - frontend-web/apps/web/src/routes/_protected/route.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/index.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/tasks/index.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/settings/index.tsx
tanstack_start_client_only_route_entries: []
tanstack_start_server_fn_mode: deny
tanstack_start_server_fn_auth: []
tanstack_start_bff_policy_files:
  - frontend-web/apps/web/src/server/originPolicy.server.ts
  - frontend-web/apps/web/src/server/bffTransport.server.ts
  - frontend-web/apps/web/src/server/sessionAuth.server.ts
  - frontend-web/apps/web/src/lib/api/requestTarget.ts
tanstack_start_bff_request_headers:
  - 'frontend-web/apps/web/src/routes/api/bff.$.ts -> idempotency-key'
tanstack_start_bff_request_cookies: []
tanstack_start_codegen_manifests:
  - frontend-web/packages/api-codegen/package.json
default_stage_routes:
  ready:
    - hwi-work-harness
  set:
    - hwi-work-harness
  go:
    - hwi-work-harness
  check:
    - hwi-work-harness
    - hwi-rule-gate
  prove:
    - hwi-work-harness
    - hwiserver-computer-use
approval_required_for:
  - module_contract_change
  - profile_policy_change
  - rule_exception
  - frontend_app_activation
  - dependency_major_upgrade
  - destructive_browser_action
  - production_operation
---

# MyWebTemplate Web+Backend HWI Work Profile

## 1. Purpose

이 프로필은 hwiServer 공용 `hwi-work-harness`와 전역 호스트 지침을 MyWebTemplate에 연결하는 thin adapter다. 공용 lifecycle과 호스트 실행 정책은 이 문서가 소유하거나 재정의하지 않는다. 현재 active product scope는 `frontend-web/**`와 `backend/**`의 v2 클린 교체(TanStack Start + FastAPI Async/Alembic/PostgreSQL 17 단일 스토어; 2026-12-08 사용자 결정으로 Redis/Valkey 제외)다. 기존 Next.js v1 스냅샷은 git 태그 `archive/v1-next`로 보존하며, `frontend-app/**`은 Web+Backend 완성 및 Prove 이후 포팅 단계에서 다시 활성화한다.

## 2. Project Layout & Runtime Environment

- Repository root: `/data/workspace/My/MyWebTemplate`
- Docs root: `docs/`
- Current docs archive: `docs_old/`
- Older CU archive: `docs_old_legacy_cu_20260306/`
- Frontend web workspace root: `frontend-web/`
- Frontend web app root: `frontend-web/apps/web/`
- Frontend web route root: `frontend-web/apps/web/src/routes/`
- Frontend web component roots: `frontend-web/packages/ui/src/components/` (공통 UI), `frontend-web/apps/showcase/src/components/` 및 `frontend-web/apps/showcase/src/components/controls/` (Showcase 전용·raw control)
- Frontend web shared form roots: `frontend-web/packages/ui/src/form/` (`useAppForm` factory·어댑터·`focusInvalidField`), `frontend-web/apps/showcase/src/lib/form/` (`extendForm` 확장 어댑터)
- Frontend web codegen package (TS 6 isolated): `frontend-web/packages/api-codegen/`
- Frontend web showcase app (separate host, required for this release): `frontend-web/apps/showcase/`
- Backend root: `backend/`
- Backend entrypoint: `backend/server.py`
- Backend router/service/query/dto/internal roots: `backend/router/`, `backend/service/`, `backend/query/`, `backend/dto/`, `backend/internal/`
- OpenAPI contract SSOT: `docs/contracts/api-v1.openapi.json`
- Hop Signature v1 shared test vectors: `docs/contracts/hop-signature-v1-vectors.json`
- Frontend app root: `frontend-app/` (deferred)
- Automation scripts: `scripts/cli/`
- Runtime/output artifacts: `output/`, `logs/`; historical artifacts: `codex-state/`
- Environment setup: `source ./env.sh`
- VCS: `git`

### Active Execution, Isolation & Cutover Policy (User Confirmed 2026-12-07)

- Showcase ACME preflight: DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다.
- **Disable v1 live services & take baseline backup before Stage 1 edits:** Before `FE-WEB-START-001` modifies `frontend-web/`, the main task runs `systemctl disable --now mywebtemplate-web.service mywebtemplate-api.service` so the active checkout cannot accidentally serve or reboot into half-migrated v1 services, verifies `ss -ltnp` has no listeners on `4000/4001/3000`, and captures an initial baseline `pg_dump` of live `mywebtemplate` (`chmod 600` + `pg_restore --list` integrity check).
- **Stage 1–3 Non-Public Isolated Ports & Hosts (never proxied by nginx):**
  - Core Web (`PUBLIC_ORIGIN` dev/PoC): `http://127.0.0.1:4100` (local HTTPS Prove proxy: `https://web.localhost:4443`, loopback-only local reverse proxy owned by main task with local self-signed CA trusted only by the isolated QA Chrome profile)
  - Public Backend API (`BACKEND_ORIGIN` dev/PoC): `http://127.0.0.1:4101` (bind `127.0.0.1` loopback only; never `0.0.0.0`; Stage 1 starts v1 backend explicitly via `BACKEND_CONFIG=config.test.ini uvicorn server:app --host 127.0.0.1 --port 4101`; `BE-PLATFORM-002` sets `config.test.ini` `[SERVER] port = 4101`)
  - Private Internal BFF Session Listener (`BFF_SESSION_STORE_ORIGIN` dev/PoC): `http://127.0.0.1:4102` (loopback-only; never exposed via nginx/public ASGI/OpenAPI)
  - Showcase App (`SHOWCASE_ORIGIN`): `http://showcase.localhost:4110` → Stage 4 `https://showcase.hwiserver.duckdns.org` (`127.0.0.1:4010`). N/A (static/client fixtures only; zero backend calls across all APP_ENV). Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·세션 키를 주입하지 않는다. Core 공개 랜딩에는 빌드 시 공개 설정 `VITE_SHOWCASE_URL`에서 읽은 Showcase 링크 하나만 둔다(자격·SID·쿼리·return URL 미첨부). 이 릴리스 ON은 로컬 `http://showcase.localhost:4110`, 운영 `https://showcase.hwiserver.duckdns.org`와 정확히 일치해야 하며 불일치/누락은 릴리스 실패다. 별도 소비자용 OFF 빌드는 미설정/빈 값으로 링크와 데모 라우트·rich 번들이 없는 Core 단독 빌드를 검증한다. 실행 중인 필수 Showcase를 끄는 검사가 아니다. Core/Showcase는 운영에서 same-site지만 다른 origin이다. host-only SID와 Core의 정확한 Origin 검증을 각각 유지한다.
- **Stage 1–3 Isolated DB Guard (PostgreSQL 17 Single Store — 2026-12-08 Decision):**
  - All Stage 1–3 Backend runs, Alembic commands, and pytest use `BACKEND_CONFIG=config.test.ini` (`database = mywebtemplate_test`). Even when a Stage 2/4 test requires `APP_ENV=prod` behavior (e.g., PROD docs/sample lockdown), it **must** pass `BACKEND_CONFIG=config.test.ini`.
  - Backend startup and Alembic refuse non-_test targets in every APP_ENV before connection. MYWEB_ALLOW_NON_TEST_DB=1 is restricted to approved production DB consumer units and the one-shot migrator unit in TC-PROVE-004; never set it globally or in Stage 1–3.
  - Redis/Valkey는 2026-12-08 사용자 결정으로 제거했다(스타터 템플릿의 외부 데몬 최소화). 멀티 워커 rate-limit(`T_RATE_LIMIT`), Hop Signature v1 일회성 nonce(`T_HOP_NONCE`), 멱등성(`T_REQUEST_IDEMPOTENCY`), refresh grace(`T_REFRESH_GRACE`), `__Host-sid` AEAD 암호화 세션·폐기 원장(`T_BFF_SESSION`, `T_BFF_SESSION_REVOCATION`)은 모두 PostgreSQL 17 단일 스토어(Alembic `0002_runtime_state_store`, `0003_bff_session_store`)로 원자적 공유하며, DB 장애 시 인메모리 우회 없이 `503` fail-closed로 응답한다. HMAC 버킷 키 태그는 환경별 `MYWEB_STATE_TAG_SECRET`을 사용한다. 장애 시험은 격리된 풀 고갈/연결 단절 주입으로만 수행하며 운영 PG 클러스터를 중단하지 않는다.
- **Stage 4 Cutover & Production DB Policy (User Confirmed 2026-12-07):**
  - Stage 4 (`FE-WEB-RELEASE-001`) executes final 3-way Prove (`native_screen`, `api` via local TLS `https://web.localhost:4443`, `db` on `mywebtemplate_test`) **before** any live exposure.
  - Only after 3-way Prove PASS, independent `reviewer` PASS, and **explicit user cutover approval**, the main task executes `TC-PROVE-004`:
    1. Take a final pre-cutover `pg_dump` backup of live `mywebtemplate` DB (`chmod 600` + `pg_restore --list` integrity check) and back up existing v1 systemd units and nginx configs.
    2. Provision approved roles after checking the exact live DB identity and backup/restore viability; isolate the v1 schema and verify the v2 target is empty. In an approved, transient, DB-only systemd migrator environment set MYWEB_ALLOW_NON_TEST_DB=1 for Alembic and the fresh Argon2id seed only. Revoke/remove the migration environment after completion. myweb_app gets no DDL rights; never give Showcase DB credentials.
    3. Deploy v2 production systemd units; `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010: **4종 앱 서비스 모두 `127.0.0.1` loopback 바인드**(호스트 PostgreSQL 17 `5432` 및 nginx는 별도; Redis/Valkey 미사용). Core/API/Session의 권한별 운영 환경(APP_ENV=prod, backend non-test DB 승인, 서명/암호화 키)은 그 소비 서비스에만 제공한다. nginx에서 예약 헤더를 제거하고 세 제품 vhost·별도 dev/catch-all을 구분한다. DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다. 운영 공개는 Stage 4 명시 승인 뒤에만 한다. 확인된 A(게시한 AAAA 포함), 전용 nginx `server_name showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`, 정확한 SAN·체인·만료·HTTP→HTTPS·갱신 타이머와 `certbot renew --cert-name showcase.hwiserver.duckdns.org --dry-run`을 확인한다. `nginx -t` 뒤 reload하며 유효한 인증서 전에는 challenge 외 앱 비공개. 80/443의 모든 사용 주소군에 별도 default_server catch-all(return 444;)을 둔다. HTTPS 기본 블록은 유효한 TLS 설정을 갖추고 미등록 Host/SNI를 Core/API/Showcase로 프록시하지 않는다(444는 HTTP 상태 본문이 아닌 연결 종료). Showcase vhost 제거/롤백 때도 이 차단을 유지한다. 기존 hwiserver-dev.duckdns.org → 127.0.0.1:3000 및 Core의 /dev 308 → https://hwiserver-dev.duckdns.org/, /dev/ 하위 308 → 같은 dev 호스트의 원래 request URI를 백업·분리한다. 기존 v1 설정은 백업한다. v2 전환에서는 dev vhost를 명시적으로 차단(444)하고 Core의 기존 308 Location을 /dev·/dev/·하위 경로와 쿼리에서 전후 대조한다. 외부 dev를 다시 열거나 3000/4100을 운영 폴백으로 쓰지 않는다.
    4. Run v2 production security smoke: healthz/readyz 200, docs/redoc/openapi 및 공개 internal 404, raw Web login 410, 무효 App login 401. `ss -ltnp`로 4개 앱 서비스(`4000/4001/4002/4010`) loopback 바인드와 호스트 PostgreSQL 17 상태 확인. 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다. https://showcase.hwiserver.duckdns.org에서 운영 Showcase systemd 환경에 BACKEND_ORIGIN/세션·DB 설정이 없음을 값 노출 없이 확인한다. 정적·SSR 빌드 산출물의 Core BFF/백엔드 origin·4101/4102/4001/4002 대상 참조 0건, 모든 데모 조작 중 브라우저 네트워크 및 Showcase 서버 프로세스의 외부/upstream 요청 0건(동일 호스트 정적 자산은 구분)을 대조한다. UI 익명·CORS 차단만으로 PASS 불가다. 로컬 web.localhost / showcase.localhost의 cross-site 결과는 운영 same-site·다른 origin의 증거가 아니다. 승인된 운영 smoke에서 실제 데모 트래픽과 분리한 QA 통제로 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST를 검사한다. 동일 Core origin 양성 대조와 달리 403, 업무 핸들러/백엔드 호출·쓰기 0이어야 한다(무해한 QA 대상, 자격 값 기록 금지).
  - **Rollback Policy (Unified):** No live v1 coexistence or in-place downgrade path exists in v2. If cutover fails, recovery is manual restore from the pre-cutover `pg_dump` backup plus `archive/v1-next` checkout and backed-up v1 systemd/nginx files.

## TanStack Start Frontend Profile

### 1. Scope / Paths
- App root: `frontend-web/apps/web`
- Additional app root: `frontend-web/apps/showcase`
- Route root: `frontend-web/apps/web/src/routes`
- Additional route root: `frontend-web/apps/showcase/src/routes`
- Component roots: `frontend-web/packages/ui/src/components`, `frontend-web/packages/ui/src/styles`
- Additional component roots: `frontend-web/apps/showcase/src/components`, `frontend-web/apps/showcase/src/components/controls`
- Shared form roots: `frontend-web/packages/ui/src/form`, `frontend-web/apps/showcase/src/lib/form`
- Shared library roots: `frontend-web/apps/web/src/lib`
- Generated API root: `frontend-web/apps/web/src/lib/api/generated`
- Start entry file: `frontend-web/apps/web/src/start.ts`
- Test roots: `frontend-web/apps/web/tests`, `frontend-web/apps/showcase/tests`
- Generated/ignored paths: `frontend-web/apps/web/src/routeTree.gen.ts` (committed generated SDK `frontend-web/apps/web/src/lib/api/generated/**` is excluded from lint/rule-gate scans while kept tracked for G6 diff verification)
- Runtime language policy: typescript
- Runtime file extensions allowed: `.ts`, `.tsx`

### 2. Enabled Rule Presets
- `tanstack-start-rule-preset` only. 이 아이는 `react-common-rule-preset`(Base v1.1, `RC-00`–`RC-29`)의 유일한 자식이며 Base를 부모로 함께 선택하지 않는다.
- Effective contract: 40 IDs = 자동 1 + 부분 37 + 수동 2(`RC-13`, `RC-29`), checklist 39개. TanStack Start Extension v1.0(`TS-01`–`TS-10`).
- `tanstack-start-frontend-rule-preset`은 2026-12-12에 대체된 Legacy pack이며 활성 선택지가 아니다.

### 3. Route / Loader / State Structure

- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 **`await Api.loadData(context, optionsFactory, params?)`** 한 형태로만 preload하고 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 생성 SDK factory와 뷰의 Query는 같은 factory·같은 key를 공유한다. 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- 병렬 preload는 `Promise.all`에 facade 호출을 인라인하지 않는다. loader-local async 함수 두 개가 각각 직접 `await Api.loadData(...)`하고 `Promise<void>`를 반환한 뒤 둘을 await한다(`TS-03`).
- `-view.tsx`는 `./index`를 import하지 않는다. 모든 컴포넌트 본문은 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 7개 마커를 **항상** 두고, 빈 섹션도 남긴다. 마커는 번호·철자·순서가 정확해야 하며 8~10은 없다(`RC-04`).
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- 단일 프로필: 양 앱의 앱·라우트 루트, `packages/ui`의 공통 컴포넌트·스타일·form, Showcase 전용 컴포넌트·form을 모두 스캔한다. 별도 프로필이나 Core-only 결과는 인정하지 않는다. `ui-quality`, 두 앱 각각의 quality·test·compiler-check 및 단일 프로필 `rule_gate --all --fail-on-warn`을 통과해야 한다. 두 앱과 공유 루트의 스캔 파일/건수 및 39개 RC/TS 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 루트 누락이나 `--changed`의 `not_run`은 PASS가 아니다.
- SSR 기본 true(생략); `_protected` 및 인증 페이지는 `ssr: false` 금지. 브라우저 전용 rich widget에만 명시적으로 허용하고 `pendingComponent`를 둔다. 페이지 3파일 예외가 아니다.
- Root entry file: `frontend-web/apps/web/src/routes/__root.tsx`
- Approved server route roots: `frontend-web/apps/web/src/routes/api/**`

### 4. State / Component Model
- Server state: TanStack Query. `QueryClient`는 router/request 단위로 생성하며 module singleton을 두지 않는다. `QueryCache`와 `MutationCache`의 직접 `onError`가 `extractApiError`로 `{code,message}`를 읽어 중앙 알람을 한 번 발생시킨다.
- Applied URL state: TanStack Router `validateSearch` (Zod 4, jitless).
- Submitted forms: `@myweb/ui/form`의 단일 `useAppForm` factory(`createFormHookContexts` + `createFormHook`)를 공유한다. Showcase는 같은 factory를 `extendForm`으로 한 번 확장한다. 제출 경계는 `schema.parse()` 결과를 그대로 보낸다. 첫 무효 필드 포커스와 한글 IME `229` 가드를 유지한다.
- Local UI state: 스칼라는 `useState`, 중첩·목록·dialog/expansion 상태는 `useImmer`. 화면을 넘는 클라이언트 상태만 Zustand `createStore` + Provider로 SSR 요청마다 격리한다(`TS-05`). Valtio `useEasyObjRef`/`useEasyListRef`/`bind`는 2026-12-12에 제거됐다.
- Shared component priority: `frontend-web/packages/ui/src/components/`의 공통 UI를 두 앱에서 `@myweb/ui/<Name>`으로 소비한다. Showcase 전용 컴포넌트는 `frontend-web/apps/showcase/src/components/`에, raw form control은 `frontend-web/apps/showcase/src/components/controls/`에 둔다.
- Approved form/control roots: `frontend-web/packages/ui/src/components`, `frontend-web/packages/ui/src/form`, `frontend-web/apps/showcase/src/components/controls`, `frontend-web/apps/showcase/src/lib/form`

### 5. API / BFF / Auth Contracts
- Generated SDK entrypoint: `frontend-web/apps/web/src/lib/api/generated`
- Approved public facade: `frontend-web/apps/web/src/lib/api/index.ts`의 `Api.loadData`(loader 전용) / `Api.useGet` / `Api.usePost` **3개 메서드만**. 생성 factory와 생성 type을 쓰고 DTO를 재구성하지 않는다. router client는 facade가 실제 실행 시점에 주입하며 호출자가 client·queryFn·queryKey를 바꾸지 못한다.
- Public HTTP contract: 업무 operation은 `GET`/`POST`만. 갱신은 `/{id}/update`, 삭제는 bodyless `/{id}/delete` POST다. `PUT`/`PATCH`/`DELETE` 업무 operation은 0개이며, BFF는 허용 목록 밖 메서드를 upstream 호출 없이 405로 거절한다.
- Error contract: backend `{status:false, code, message, requestId}`를 정본으로 두고 BFF는 승인된 code·message·requestId만 새 응답으로 투영한다(private, no-store). 비JSON·비정상·리디렉션·사설 진단은 원문을 버리고 공통 `BFF_<status>`로 대체한다. raw 500 본문(`PRIVATE_FIXTURE_BODY`)은 절대 노출하지 않는다.
- Codegen workspace (TS 6 isolated): `frontend-web/packages/api-codegen`
- Approved API/BFF paths: frontend-web/apps/web/src/routes/api/bff.$.ts, frontend-web/apps/web/src/lib/api/index.ts, frontend-web/apps/web/src/lib/api/client.ts, frontend-web/apps/web/src/lib/api/requestTarget.ts, frontend-web/apps/web/src/server/bffTransport.server.ts, frontend-web/apps/web/src/server/sessionAuth.server.ts, frontend-web/apps/web/src/server/originPolicy.server.ts
- API/BFF path lifecycle: `webCookieAuth.server.ts` was removed in `FE-WEB-AUTH-004`.
- Approved server-boundary paths: frontend-web/apps/web/src/lib/theme.ts, frontend-web/apps/showcase/src/lib/theme.ts
- Auth mode: bff-session (`__Host-sid` references the private BFF session store)
- Public origin for CSRF middleware (`PUBLIC_ORIGIN`): local `http://127.0.0.1:4100`, local TLS Prove `https://web.localhost:4443`, production `https://hwiserver.duckdns.org`
- Fixed backend origin (`BACKEND_ORIGIN`): local `http://127.0.0.1:4101`, production `http://127.0.0.1:4001`
- Internal BFF session store origin (`BFF_SESSION_STORE_ORIGIN`): local `http://127.0.0.1:4102`, production `http://127.0.0.1:4002` (loopback-only private listener)
- Separate showcase origin (`SHOWCASE_ORIGIN`): 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 두 앱 각각 `createServerFn` 0개(deny-by-default, 같은 origin도 예외 없음). CSRF 등록은 함수 노출 허가가 아니다.
- **Hop Signature v1 Contract (shared FE/BE vectors in `docs/contracts/hop-signature-v1-vectors.json`):**
  - Headers: `X-Request-Id` (canonical lowercase UUIDv4; preserved as-is by `Middleware.py`), `X-MyWeb-Client-Ip`, `X-MyWeb-Hop-Kid`, `X-MyWeb-Hop-Ts`, `X-MyWeb-Hop-Nonce`, `X-MyWeb-Hop-Sig`
  - Canonical string (UTF-8): `v1\n{aud}\n{method}\n{pathWithQuery}\n{clientIp}\n{requestId}\n{tsUnixSec}\n{nonceHex}`
  - Fields: `aud` = `"public-api"` (4101/4001) or `"bff-session"` (4102/4002); `method` = uppercase `GET` 또는 `POST`만; `pathWithQuery` = raw percent-encoded path sent upstream + (`?` + raw query, or empty if no query); `clientIp` = canonical IPv4 dotted-quad or RFC 5952 canonical IPv6 (`::ffff:a.b.c.d` unwrapped to IPv4 `a.b.c.d`); `requestId` = lowercase UUIDv4 matching `X-Request-Id`; `tsUnixSec` UTC integer seconds (±30s skew); `nonceHex` 16-byte CSPRNG lowercase hex (32 chars, PostgreSQL `T_HOP_NONCE` PK `(KID, NONCE)` TTL 90s one-time); `Sig` = unpadded base64url(HMAC-SHA256(keyBytes, canonicalUtf8)).
  - Keys env: `MYWEB_INTERNAL_HOP_KID`, `MYWEB_INTERNAL_HOP_KEYS_JSON` (`{"<kid>":"<unpadded-base64url-secret>"}` decoded to ≥32 raw bytes; single-key fallback `MYWEB_INTERNAL_HOP_SECRET` also unpadded base64url → raw bytes), `MYWEB_TRUST_LOOPBACK_PROXY` (`1` when fronted by trusted loopback nginx in Stage 4 prod; unset/`0` in direct-loopback Stage 1–3 tests).
  - Trusted proxy & spoofed header precedence: nginx strips all incoming external `X-MyWeb-*` headers at the edge (tested explicit reserved-header list or inbound allowlist; no wildcard proxy_set_header assumption). BFF derives `clientIp` from trusted loopback nginx `X-Real-IP` (or rightmost trusted proxy `X-Forwarded-For`, else peer IP) and canonicalizes it. Backend: if **any** `X-MyWeb-*` header (including standalone `X-MyWeb-Client-Ip` without `X-MyWeb-Hop-*`) is present, strictly require full Hop Signature v1 verification (loopback peer + HMAC + skew + nonce; reject incomplete/invalid with `403`); if no `X-MyWeb-*` header is present on public API (App traffic), trust `X-Real-IP`/XFF **only** when peer is loopback nginx (`127.0.0.1`/`::1`), else use raw peer IP. Private session port (`4102`/`4002`) **always requires** valid `aud="bff-session"` Hop Signature v1.
- Session AEAD encryption env (separated from JWT signing key): `MYWEB_SESSION_AEAD_KID`, `MYWEB_SESSION_AEAD_KEY`
- Runtime state store key/tag env (PostgreSQL 17 single store): `MYWEB_STATE_TAG_SECRET` (HMAC key for hashing raw IP/user identifiers into `T_RATE_LIMIT.BUCKET_ID` and `T_BFF_SESSION` tags; Redis/Valkey removed 2026-12-08).
- Approved logger paths: `frontend-web/apps/web/src/server/logger.server.ts`
- Public routes & redirect allowlist module: `frontend-web/apps/web/src/server/originPolicy.server.ts`

### 6. Styling / Design System / Comments
- Styling baseline: Tailwind v4 utilities only, **`rem` 단위만** 사용하고 숫자 `px`는 1–2px hairline border/outline/ring, 허용된 shadow 위치 오프셋, DPR canvas geometry로 한정한다. `@theme` breakpoints는 768px / 1280px / 1468px이며, 인라인 스타일·런타임 SVG·data URI는 0개다. 공통 셸 헤더는 최소 `4rem`이며 좁은 폭에서 내용에 맞춰 줄바꿈된다. 320 / 768 / 1280 / 1468 CSS px 너비에서 검수한다.
- Visual direction & theme (User Confirmed 2026-12-07): Tailwind v4 `app.css`의 배경·표면·본문·경계·포커스 semantic tokens로 모던 클린 대시보드의 두 테마를 그린다. 공통 셸 `ThemeToggle`에서 자동(OS)·라이트·다크를 키보드로 선택한다. 라이트·다크만 `<html data-theme>`와 비인증 host-only 선호 쿠키 `mw-theme`에 기록한다(`Path=/; SameSite=Lax; Max-Age=31536000`, `Domain` 없음, HTTPS에서는 `Secure`). 자동을 선택하면 이미 자동이어도 `data-theme`을 제거하고 같은 호스트·경로·플래그로 쿠키를 즉시 만료시킨다(`Max-Age=0`). 자동 자체는 저장하지 않는다. 각 호스트가 별도 저장한다. mw-theme은 인증·DB·localStorage 정본이 아니다. 브라우저가 같은 호스트 BFF에 쿠키를 실을 수 있지만 BFF는 이를 Backend/내부 세션으로 재전달하지 않는다. SSR은 매 요청 쿠키를 검증해 첫 HTML과 hydration 초기 상태에 같은 값만 사용하고 HTML은 `Cache-Control: private, no-store`. 미설정·잘못된 값은 속성을 생략해 외부 CSS `prefers-color-scheme`(미지원 기본 light)이 첫 페인트부터 고른다. JS 차단 시에도 같은 색이며, 유효 쿠키가 없으면 자동 버튼이 첫 HTML부터 눌림(`aria-pressed="true"`) 상태다. mount 후 테마 교정·인라인 부트스트랩·`style=`·CSP `'unsafe-inline'` 금지. Start hydration 스크립트는 응답마다 새 CSP nonce와 일치한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출하고, 같은 분기에서 `../server/theme.server`로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 정적·동적 import 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이고 `bffTransport.server` 등 다른 모듈·재수출·우회 import는 0건이다.
- Global CSS entrypoint: 두 앱 각각 `src/routes/__root.tsx`에서 자기 `src/styles/app.css?url`만 import하고, `styles/app.css`는 `@source "../../../../packages/ui/src/form";`로 공유 form 어댑터를 스캔한다. 공통 토큰·기본 룰의 빌드타임 원본은 `frontend-web/packages/ui/src/styles/base.css`; Showcase의 히어로·툴팁 토큰은 Showcase 진입점에만 둔다. CSS 산출물과 런타임 상태·배포는 호스트별로 분리한다.
- File header required: yes (default author: `LSH`)
- JSDoc policy: 명사형 종결 `@description` / `@param` / `@returns` / `@throws`(없으면 `없음`)를 runtime 함수·컴포넌트·effect에 붙인다.
- Component marker policy: 모든 컴포넌트는 7개 섹션 마커를 본문에 직접 두며, 예외는 `React Common Rule Exceptions`의 승인된 예외만 인정한다.
- `/` entry UX (User Confirmed 2026-12-07): `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다.

### 7. Gates / Evidence
- Shared UI quality: `pnpm -C frontend-web --filter @myweb/ui run quality` (Biome `--error-on-warnings`, 타입 인식 ESLint, TS 7).
- Format/Lint: `biome check . --error-on-warnings` + `eslint src tests --max-warnings 0` (`eslint-plugin-react-hooks` 7.x + `@tanstack/eslint-plugin-query` + `@tanstack/eslint-plugin-router`)
- Typecheck: `tsgo --noEmit` (TS 7.0.2) + codegen diff gate (`TS 6.0.3` isolated)
- Compiler build gate: 정확한 Core 8뷰·Showcase 9뷰와 클라이언트 번들에 도달한 `packages/ui/src/{components,form}` 및 `apps/showcase/src/lib/form` 어댑터의 성공을 1:1 확인한다. 빈 도달 집합, `CompileError`, 예상 밖 bailout은 실패다.
- UI artifact gate: LIVE·로컬 빌드의 CSS 및 체크아웃 밖 단독 Nitro 기동/SSR·CSS 응답을 검사한다. `rem` 사용과 금지 px 값은 선언 문맥으로 판정한다. Showcase 물리 제거 후 Core OFF 클린 빌드에서 링크 0개·데모 경로 404·프로덕션 의존 트리 및 산출물의 Showcase/rich 자산 부재, 그리고 `--retired valtio` SBOM 부재를 검증한다.
- Rule gate: `hwi-rule-gate` (`tanstack-start-rule-preset`, `fastapi-backend-rule-preset`, `db-naming-rule-preset`)
- Warning policy: yes

## FastAPI Backend Profile

### 1. Scope / Paths
- Backend root: `backend`
- App entrypoint: `backend/server.py`
- Router root: `backend/router`
- Service root: `backend/service`
- Shared library root: `backend/lib`
- Query root: `backend/query`
- DTO root: `backend/dto`
- Private internal listener root: `backend/internal` (excluded from public ASGI auto-registration and OpenAPI)
- Test root: `backend/tests`
- Generated/ignored paths: `backend/__pycache__`, `backend/logs`, `backend/.venv`

### 2. Enabled Rule Presets
- `fastapi-backend-rule-preset`
- `db-naming-rule-preset`

### 3. Request / Response / Error Contracts
- Layer template: `router / dto / service / query` (`backend/internal` for private BFF session listener)
- API version prefix: `/api/v1`
- Request validation helper/schema pattern: Pydantic v2 request/response DTO models under `backend/dto/` with `backend/lib/JsonPayloadRoute.py` (legacy `RequestPayloadValidator` removed in `BE-PLATFORM-004`)
- Request payload reader/helper names: `readJsonPayloadDict`, `readOptionalJsonPayloadDict`, `validatePayloadTypes`, `parseJsonBody`
- Response schema: `{ status, message, result, count?, code?, requestId }`
- Success helper: `successResponse`
- Error helper: `errorResponse` plus `ServiceError`
- SQL style: PostgreSQL 17, `backend/query/*.sql` with `-- name: <key>`, named bind parameters, zero runtime DDL, Alembic migrations (`0001_v2_initial`, `0002_runtime_state_store`, `0003_bff_session_store`)
- Warning policy: yes

## 3. Source Of Truth Order

1. Current user instruction.
2. `AGENTS.md` and this profile.
3. `docs/index.md`.
4. Domain README.
5. Domain module docs.
6. Domain unit docs.
7. Existing code, tests, logs, browser/API evidence, and archived docs (`archive/v1-next`, `docs_old/`).

Design source policy:

- Figma URL/node-id is first-class when provided. Phase 2 Batch 2 has no Figma reference; use the page design spec.
- If no prepared design exists, apply the v2 fallback in `docs/frontend-web/page-design-spec.md` (모던 클린, 자동(OS)·라이트·다크, 명시된 UI 상태); v1은 동작 참고이지 시각 정본이 아니다.
- Visual QA must state whether it compared against a prepared design source or a no-design fallback.

## 4. Default Stage Routing

- Ready / Set: primary codebase inventory via host scout route (`research` / `scout-cli`), architecture/contract drafting via `planner`, independent final Set review via `reviewer`, user decisions and final acceptance owned by the main task.
- Go: one implementation writer (`coder` / OMP `task`) per checkout at a time; main task owns scope boundaries, service stop/disable, DB/VCS approvals, live cutover, and handback verification.
- Check: independent read-only `reviewer` performs findings-first review of every implementation handback.
- Prove: execute approved Set-authored QA scenarios (`native_screen` and live cutover owned directly by main task via `hwiserver-computer-use` on native `DISPLAY=:0` Chrome + `api` + `db` + `command`).

Shared delegation boundary:

- Follow the harness worker ownership contract and host approval boundaries in global instructions. This profile does not add separate CLI/model adapters.
- A user's explicit implementation request authorizes bounded work. External sharing, destructive browser actions, production operations, DB mutation, VCS mutation, and scope expansion still require separate approval. Named non-production dev operations in the current task use global standing authorization.

## 5. Rule Presets

- `tanstack-start-rule-preset`: `react-common-rule-preset` Base v1.1(`RC-00`–`RC-29`) + TanStack Start Extension v1.0(`TS-01`–`TS-10`) 자식 결합. 유효 40개 ID = 자동 1 / 부분 37 / 수동 2, checklist 39개.
- `fastapi-backend-rule-preset`
- `db-naming-rule-preset`

Legacy `tanstack-start-frontend-rule-preset`(`TSTART-FE-001`–`050`)과 standalone `react-common-rule-preset`은 이 프로필에서 선택하지 않는다. Base는 자식만으로 해석하며 부모를 함께 넣지 않는다.

Warnings block completion unless a unit/profile records a narrower exception. 예외는 `## 11. Rule-Gate Exceptions`(backend) 또는 `## React Common Rule Exceptions`(RC/TS)에만 등록하며, 없는 rule은 waiver 대상이 아니다.

## 6. Commands / Gates

All commands run after `source ./env.sh` in the same shell.

| Gate | Command |
| --- | --- |
| doc-sync | `python3 scripts/cli/doc_sync_check_pst.py .` |
| qa-trace-sync | `python3 scripts/cli/qa_case_sync_pst.py .` |
| rule-gate-changed | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn` |
| rule-gate-start-all | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-rule-preset --all --fail-on-warn` |
| rule-gate-backend-all | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn` |
| rule-gate-baseline | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn` |
| ui-quality | `pnpm -C frontend-web --filter @myweb/ui run quality` |
| web-quality | `pnpm -C frontend-web --filter @myweb/web exec biome check . --error-on-warnings && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit` |
| web-test | `pnpm -C frontend-web --filter @myweb/web exec vitest run` |
| web-compiler-check | `pnpm -C frontend-web --filter @myweb/web run compiler:check` |
| showcase-quality | `pnpm -C frontend-web --filter @myweb/showcase exec biome check . --error-on-warnings && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit` |
| showcase-test | `pnpm -C frontend-web --filter @myweb/showcase exec vitest run` |
| showcase-compiler-check | `pnpm -C frontend-web --filter @myweb/showcase run compiler:check` |
| ui-artifact-css | `python3 -B scripts/cli/check_ui_artifact.py css NITRO_DIR --app web\|showcase` |
| ui-artifact-ssr / consumer OFF | `python3 -B scripts/cli/check_ui_artifact.py ssr NITRO_DIR --app web\|showcase --showcase-url URL` (격리 복사본; Core OFF는 `--showcase-url '' --sbom FILE --retired valtio`) |
| web-codegen-check | `pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated` |
| backend-test-safe | `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest` (before `BE-PLATFORM-002`: `pytest`) |
| backend-test-db | `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest` (explicit DB-mutation approval required) |
| adapter-validation | `/home/hwi/.hwi/runtimes/hwi-skills/bin/python /home/hwi/.omp/agent/skills/hwi-work-harness/scripts/validate_project_adapter.py . --profile docs/hwi-work-profile.md --completion docs/set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md` |

GitHub-hosted `ubuntu-latest`는 호스트 전용 `~/.omp/agent/skills`를 포함하지 않는다. 그 환경에서 `hwi-rule-gate`와 `validate_project_adapter.py`는 `not_applicable_hosted_runner`이며 PASS가 아니다. hwiServer 로컬 Go/Check/Prove 또는 `HWI_REQUIRE_HOST_HARNESS=1`이 설정된 러너의 HWI 검사가 정본 차단 게이트다. 해당 러너에서는 필요한 스크립트가 없으면 검사가 실패한다.

**Ready-Set re-pin (메인 소유):** `doc_sync_check_pst.py`와 `validate_project_adapter.py --completion`은 기록된 `verified_source_revision`이 현재 `HEAD`와 일치해야 통과한다. `HEAD`를 바꾸는 커밋을 만든 직후 활성 체크아웃에서 Git의 `docs/set/READY-SET-*.md` 중 활성 Completion, Go-Check Queue, Row Closure Matrix 3개 파일에 현재 `HEAD`와 `frontend-web` + `backend` 스냅샷을 함께 re-pin한 뒤 두 검사를 실행한다. Re-pin은 frontmatter의 `verified_source_*`와 날짜 키(`source_verified_at`/`updated_at`)만 갱신하고, 본문의 `archive/v1-next` SHA 등 기록은 변경하지 않는다. Git 문서가 유일 정본이며 외부 scratch 생성기는 사용하지 않는다. re-pin 변경은 활성 체크아웃에 두고 단독 re-pin 커밋은 만들지 않는다(커밋 자체가 `HEAD`를 또 바꾼다). 클린 클론에서는 `--policy-only`를 사용하며 활성 체크아웃의 완료 검사를 대체하지 않는다.

## 7. Approval Policy

Require explicit user approval before:

- changing long-lived module contracts after this Ready-Set;
- changing profile policy;
- creating or widening rule exceptions;
- activating `frontend-app/**`;
- running major dependency upgrades outside the approved v2 units;
- running destructive or user-data-changing browser QA;
- production operations, live service cutover (`TC-PROVE-004`), or DB mutation;
- commit, branch, stash, revert, or push (including pushing `archive/v1-next` to remote).

## 8. Evidence Policy

- PASS: expected behavior observed with named evidence.
- FAIL: product behavior diverges from module/unit/QA scenario.
- BLOCKED: environment, credentials, fixture, dependency, or tooling prevents a product verdict.
- NOT_RUN: required Go smoke without evidence blocks Go-Check; full-run-only rows block final Prove, not the preceding Go smoke.
- Traceability sync, QA catalog sync, Ready-Set row closure, and completion reports are planning evidence. They are not QA execution evidence.
- Go-Check row closure requires a smoke execution matrix with every required row marked PASS, FAIL, or BLOCKED.

Evidence roots:

- QA master: `docs/ops/qa-master-test-cases.md`
- QA scenarios: `docs/qa/`
- Ready-Set evidence: `docs/set/`
- Raw runtime output: `output/`, `logs/`; historical output: `codex-state/`

## 9. Document Paths

- Project index: `docs/index.md`
- Profile: `docs/hwi-work-profile.md`
- Framework decision: `docs/architecture/framework-version-decision.md`
- Frontend web modules/units: `docs/frontend-web/modules/`, `docs/frontend-web/units/`
- Backend modules/units: `docs/backend/modules/`, `docs/backend/units/`
- App deferral: `docs/frontend-app/README.md`
- QA master: `docs/ops/qa-master-test-cases.md`
- QA scenarios: `docs/qa/`
- Ready-Set reports: `docs/set/`

## 10. Exceptions / Open Profile Questions

- Legacy Next.js v1 (`fcbccb0`) is archived at local annotated git tag `archive/v1-next` (remote push requires explicit VCS approval) and excluded from active v2 rewrite scope.
- Stage 1 PoC (`FE-WEB-START-001`~`003`) is a mandatory hard gate: Stage 2 Backend v2 (`BE-PLATFORM-002`+) must not begin until `output/go-check/fe-web-start-003/poc-gate-verdict.json` records `all_passed: true` across all 7 gates (`G1`–`G7`) on a real production build.
- Pre-Go rule-gate baseline (2026-12-07 기록, 2026-12-12 현재 기준으로 갱신): 당시 `fastapi-backend-rule-preset` + `db-naming-rule-preset` `--all`은 `blocked=0`에 v1 오류 26건(억제 35건)이었고 `BE-PLATFORM-002`(11건) → `BE-PLATFORM-003` → `BE-AUTH-004` → `BE-PLATFORM-004`에서 0/0/0으로 닫혔다. 당시 `tanstack-start-frontend-rule-preset`은 `frontend-web/apps/web` 부재만 보고했다. 두 서술 모두 **역사 기록**이며, 2026-12-12 현재 활성 정본은 `tanstack-start-rule-preset` + `fastapi-backend-rule-preset` + `db-naming-rule-preset` 세 preset의 `error=0, warning=0, blocked=0`이다.
- Legacy v1 workflow/smoke skills (`myweb-pst-implement`, `myweb-qa-run-p0`, `myweb-deploy-smoke`) target v1 contracts (Next `initData/page/view`, `apiJSON`, `POST /api/v1/auth/login` returning `400|401|422`) and are excluded from active v2 stage routes.

## 11. Rule-Gate Exceptions

These exceptions are narrow profile-owned boundaries. They do not waive the same rule outside the listed paths/evidence.

| Exception ID | Preset | Rule ID | Path Glob | Evidence Pattern | Reason | Owner | Review Date | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `MYWEB-BE-AUTH-001` | `fastapi-backend-rule-preset` | `FASTAPI-BE-045` | `backend/router/AuthRouter.py,backend/service/AuthService.py` | `accessToken,refreshToken` | Backend auth router/service is the token issuance, rotation, and revocation boundary (App JSON auth + internal BFF session issuance). Private internal listener lives under `backend/internal/` outside `backend/router/`. | `hwi` | `2027-06-07` | `active` |

RC/TS 규칙의 승인된 예외만 `## React Common Rule Exceptions` 표에 둔다. 표가 비어 있으면 예외 0건이며, `MYWEB-BE-AUTH-001`은 FastAPI preset 소유이므로 위 표에만 남긴다.

## React Common Rule Exceptions

| Exception ID | Preset | Rule ID | Check ID | Scope | Owner | Reason | Expiry | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

## 12. Ready / Set Interview Decisions (All Resolved 2026-12-07 / Superseded 2026-12-12)

- Replacement strategy: **Option 1 (Clean Template Rewrite)** confirmed 2026-12-07.
- Live v1 service handling: `systemctl disable --now mywebtemplate-web.service mywebtemplate-api.service` + baseline `pg_dump` before `FE-WEB-START-001`; Stage 1–3 run on isolated ports (`4100/4101/4102`, `showcase.localhost:4110`) and isolated DB (`mywebtemplate_test`). Confirmed 2026-12-07.
- Route conventions: mandatory strict directory 3-file page triplet (`index.tsx` + `-loader.ts` + `-view.tsx`, zero flat-page exceptions; default thin props wrapper in `index.tsx`, `getRouteApi` allowed only for hook-heavy views with rule-gate sibling ID check). Confirmed 2026-12-07, **2026-12-12에도 유지**.
- Local state conventions (**2026-12-12 superseded, 2026-12-07 결정 대체**): 2026-12-07의 Valtio `useEasyObjRef`/`useEasyListRef`/`bind` 결정은 폐기됐다. 활성 정본은 `useState`(스칼라) / `useImmer`(중첩·목록·dialog·expansion) / SSR 격리 `Zustand(createStore + Provider)`(화면 간 클라이언트 상태)이며, 폼은 `@myweb/ui/form`의 `useAppForm` 공유 factory + Zod `parse()`다.
- Rule contract (**2026-12-12 superseded, 2026-12-07 결정 대체**): `tanstack-start-frontend-rule-preset`(`TSTART-FE-001`–`050`, 50-rule ledger)와 부분 7섹션 마커 예외, `px`-only 스타일은 폐기됐다. 활성 정본은 `tanstack-start-rule-preset`(Base v1.1 + TS Extension v1.0, 40 IDs / checklist 39)이며 7섹션 마커는 모든 컴포넌트 필수, 단위는 `rem` 전용(1–2px hairline 등 허용 예외만 px)이다.
- API runtime (**2026-12-12 신규 결정**): 공개 HTTP는 `GET`/`POST`만, loader preload는 `Api.loadData`, 조회·쓰기는 `Api.useGet`/`Api.usePost` 3-method facade 하나로 고정한다. 오류는 backend `{code,message,requestId}`를 BFF가 안전하게 투영하고 `QueryCache`/`MutationCache` 중앙 알람으로 한 번만 표시한다.
- Visual tone & UX: v2 refreshed modern clean dashboard tone with Light + Dark mode toggle; `/` stays a public template landing page with Login/Dashboard CTAs (no forced auto-redirect). Confirmed 2026-12-07.
- Showcase production rollout: V2-011 `http://showcase.localhost:4110` 및 승인된 Stage 4 `https://showcase.hwiserver.duckdns.org` → `127.0.0.1:4010` 필수. dev/test/prod 모두 static/client fixtures only · backend 0. 운영 SID 0은 별도로 실증한다.
- Stage 4 live DB & cutover strategy: pre-cutover `pg_dump` backup → clean v2 Alembic initialization + fresh Argon2id demo account (no PBKDF2 migration; no v1 rollback path) → cut over `hwiserver.duckdns.org`, `hwiserver-api.duckdns.org`, and `showcase.hwiserver.duckdns.org` (4 app services: `4000/4001/4002/4010` + PostgreSQL 17; Redis/Valkey removed 2026-12-08) after 3-way Prove PASS and explicit user cutover approval (`TC-PROVE-004`). Confirmed 2026-12-07 / amended 2026-12-08.
- Go-Check reporting cadence: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- Prepared design source for Web v2: none provided; fallback uses v2 refreshed modern clean dashboard Tailwind v4 tokens (Light + Dark mode) and user-approved specs.
- App strategy: keep `frontend-app/**` deferred until Web + Backend v2 are complete and proved.
