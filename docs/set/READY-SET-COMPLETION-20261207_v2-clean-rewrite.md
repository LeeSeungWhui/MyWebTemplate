---
schema_version: hwi.ready-set-completion/v0
stage: ready-set
status: ready_set_complete
implementation_ready: true
implementation_ready_scope: MyWebTemplate_v2_clean_rewrite_14_units
project_root: /data/workspace/My/MyWebTemplate
docs_base: docs
profile_id: myweb-hwi-work-profile
source_snapshot_status: current
verified_source_revision: 79fc7b1965497c73ec1d64d1480fdfa03457edb3
verified_source_revisions:
  frontend-web: git:79fc7b1965497c73ec1d64d1480fdfa03457edb3
  backend: git:79fc7b1965497c73ec1d64d1480fdfa03457edb3
verified_source_fingerprint: 1dd573eb868beb9cff9bbde99849257819e34e25d839c22e6c6ffe6e739f3f3d
verified_source_worktree: dirty
verified_source_paths:
  - frontend-web
  - backend
source_verified_at: 2026-12-13
source_preservation_status: sufficient
spec_completeness_status: sufficient
unit_inventory_status: complete
qa_inventory_status: complete
design_inventory_status: complete
row_closure_status: complete
review_findings_status: closed
open_review_findings_count: 0
open_blocking_review_findings_count: 0
review_findings_ref: output/review/20261213-v2-014-ready-set-review.md
final_review_route: paseo_profile_reviewer
final_review_status: complete
final_review_evidence_ref: output/review/20261213-v2-014-ready-set-review.md
reviewed_artifacts:
  - AGENTS.md
  - README.md
  - docs/backend/units/BE-DASHBOARD-001_dashboard-profile-api.md
  - docs/backend/units/BE-SAMPLE-001_public-sample-api.md
  - docs/architecture/framework-version-decision.md
  - docs/backend/README.md
  - docs/backend/modules/auth.md
  - docs/backend/modules/dashboard.md
  - docs/backend/modules/index.md
  - docs/backend/modules/platform.md
  - docs/backend/modules/sample.md
  - docs/backend/units/BE-AUTH-004_signed-ip-redis-ratelimit-argon2-and-sample-pii-lockdown.md
  - docs/backend/units/BE-AUTH-005_internal-bff-session-store-port.md
  - docs/backend/units/BE-PLATFORM-002_uv-py315-fastapi-lifespan-and-prod-docs-lockdown.md
  - docs/backend/units/BE-PLATFORM-003_sqlalchemy-async-alembic-and-zero-runtime-ddl.md
  - docs/backend/units/BE-PLATFORM-004_pydantic-v2-dto-and-openapi-ssot.md
  - docs/backend/units/BE-PLATFORM-005_vcs-ci-hwi-sync-and-clean-checkout.md
  - docs/common-rules.md
  - docs/frontend-web/README.md
  - docs/frontend-web/modules/auth.md
  - docs/frontend-web/modules/dashboard.md
  - docs/frontend-web/modules/index.md
  - docs/frontend-web/modules/platform.md
  - docs/frontend-web/modules/public.md
  - docs/frontend-web/modules/release.md
  - docs/frontend-web/modules/start.md
  - docs/frontend-web/page-design-spec.md
  - docs/frontend-web/units/FE-WEB-AUTH-004_host-sid-bff-auth-and-lean-core-ui.md
  - docs/frontend-web/units/FE-WEB-DASHBOARD-002_v2-dashboard-tasks-and-settings.md
  - docs/frontend-web/units/FE-WEB-PUBLIC-002_optional-showcase-app-separation.md
  - docs/frontend-web/units/FE-WEB-RELEASE-001_final-three-way-prove-and-release.md
  - docs/frontend-web/units/FE-WEB-START-001_start-workspace-and-codegen-isolation.md
  - docs/frontend-web/units/FE-WEB-START-002_start-security-easyobjref-and-core-flow.md
  - docs/frontend-web/units/FE-WEB-START-003_production-adapter-and-poc-gate-closure.md
  - docs/frontend-web/units/FE-WEB-START-004_react-common-and-tanstack-start-standard.md
  - docs/hwi-work-profile.md
  - docs/index.md
  - docs/ops/qa-master-test-cases.md
  - docs/qa/QA-BE-AUTH-004.md
  - docs/qa/QA-BE-AUTH-005.md
  - docs/qa/QA-BE-PLATFORM-002.md
  - docs/qa/QA-BE-PLATFORM-003.md
  - docs/qa/QA-BE-PLATFORM-004.md
  - docs/qa/QA-BE-PLATFORM-005.md
  - docs/qa/QA-FE-WEB-AUTH-004.md
  - docs/qa/QA-FE-WEB-DASHBOARD-002.md
  - docs/qa/QA-FE-WEB-PUBLIC-002.md
  - docs/qa/QA-FE-WEB-RELEASE-001.md
  - docs/qa/QA-FE-WEB-START-001.md
  - docs/qa/QA-FE-WEB-START-002.md
  - docs/qa/QA-FE-WEB-START-003.md
  - docs/qa/QA-FE-WEB-START-004.md
  - docs/qa/QA-WEB-BACKEND-SMOKE.md
  - docs/set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md
  - docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md
  - docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md
  - output/review/20261207-v2-ready-set-final-review.md
  - output/review/20261213-v2-014-ready-set-review.md
reviewed_after_latest_set_closure: true
go_check_queue_ref: docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md
row_closure_matrix_ref: docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md
blocked_go_reasons: []
---

# Ready-Set Completion: MyWebTemplate v2 Clean Rewrite

[기존 R7 승인](../../output/review/20261207-v2-ready-set-final-review.md)은 V2-001~013의 기획 근거다. V2-014에는 R7을 소급 적용하지 않는다. 현행 Set 판정은 위 독립 검토 기록을 따르며, 구현 Check 및 Prove와 구분한다.

## 2026-12-08 / 2026-12-12 개정 기록 (원문 보존 · 활성 정본 우선)

- **2026-12-08 개정 (PostgreSQL 17 단일 스토어):** 아래 2026-12-07 R7 원문의 Redis/Valkey 6379·db 1 기술은 역사 기록으로 보존한다. 활성 정본은 `docs/hwi-work-profile.md`의 PostgreSQL 17 단일 스토어(rate-limit·hop nonce·멱등성·refresh grace·AEAD BFF 세션; Redis/Valkey 미사용)다.
- **2026-12-12 Step 2 개정 (`V2-014` `FE-WEB-START-004`):** 아래 2026-12-07 R7 원문의 `TSTART-FE-001`–`050`(50-rule ledger), Valtio `useEasyObjRef`/`useEasyListRef`/`bind`(`TSTART-FE-036`), raw `ensureQueryData`, 부분 7섹션 마커 예외(`TSTART-FE-032`), `px` 전용 스타일은 **superseded**다. 2026-12-12 활성 정본은 `tanstack-start-rule-preset`(React Common Base v1.1 `RC-00`–`RC-29` + TanStack Start Extension v1.0 `TS-01`–`TS-10`, 40 IDs / checklist 39), 공개 HTTP `GET`/`POST`-only(`/{id}/update`, bodyless `/{id}/delete`), `Api.loadData`/`Api.useGet`/`Api.usePost` 3-method facade + 중앙 `{code,message}` 알람 + BFF safe error projection, 공유 `@myweb/ui/form` `useAppForm`(+Showcase `extendForm`) + Zod `parse()`, `useState`/`useImmer`/SSR 격리 `Zustand`, `rem`-only, 모든 컴포넌트 7섹션 마커 필수다. 세부 정본은 `docs/hwi-work-profile.md`, `docs/frontend-web/units/FE-WEB-START-004_react-common-and-tanstack-start-standard.md`, `docs/qa/QA-FE-WEB-START-004.md`를 따른다.

### V2-014 기획 범위와 증거 보존

- 최초 수정 진입점의 프로필 스냅샷 외 입력은 다음 SHA-256으로 함께 고정한다. 수정 후에는 Go 증거에 새 값을 별도로 남긴다.
  - `.github/workflows/frontend-web.yml`: `72a2fc06f0e8d765c92fb76fa848c768f68de8ecbde0d47ec1b4130ea05400c8`
  - `.gitignore`: `9d0fdb2b041a47680b25549577b7379b995659443b40490e3f817e2c4b50d8f5`
  - `scripts/cli/check_ui_artifact.py`: `08180cdc0303e6766643bf3de93842529fb05c91d798dc0eff43bc2397ece5f0`
  - `scripts/cli/test_check_ui_artifact.py`: `dbc99581d268051181d04b8b888e9484370eab0e6e115f871fa2812a461e3382`

- 기존 13개 Unit과 QA 13개는 [행렬](READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md)의 같은 경로에 보존한다. 기존 실행 행의 판정·기대값과 해당 AC는 실행 당시의 이력이다. 구 표준의 PASS를 새 표준의 실행 결과로 간주하지 않는다.
- 추가 범위는 [FE-WEB-START](../frontend-web/modules/start.md)의 [통합 Unit](../frontend-web/units/FE-WEB-START-004_react-common-and-tanstack-start-standard.md) 1개, [시나리오](../qa/QA-FE-WEB-START-004.md) 1개다. QA master는 V2-014의 AC 9개와 TC 9개를 연결한다. 기존 Unit·시나리오 삭제나 분할은 없다. 별도 시안 없이 [기존 디자인 기준](../frontend-web/page-design-spec.md)을 유지한다.
- Go 재진입은 이 기획 묶음과 현재 소스의 일치 여부를 검토한다. 이전 구현 검토에서 발견한 동작·CI 결함은 수정 대상이며, 재검토 전까지 제품 PASS를 차단한다. Go smoke 9행과 이후 Prove는 별개다.

## 범위·보존

- `archive/v1-next` (`fcbccb0c3d374c83b5facb6e8394618363f1ae58`), 2026-06-04 `RS-001~009`와 `docs_old/` 보존. v2는 Option 1 클린 교체로, `frontend-app/**`는 보류한다. VCS 변경은 별도 승인한다.
- 향후 Go V2-001 전의 v1 서비스 중지·백업, Stage 1~3의 loopback 4100/4101/4102, `mywebtemplate_test`와 Redis db 1 등 격리 정책은 프로젝트 프로필의 실행 계약이다. 이 Set에서 실행하지 않는다.
- Stage 2를 시작하려면 Stage 1 실 프로덕션 빌드의 `output/go-check/fe-web-start-003/poc-gate-verdict.json`에 G1~G7 `all_passed: true`가 있어야 한다. [큐](READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md) · [행렬](READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md) · [QA master](../ops/qa-master-test-cases.md).
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.

## 인터뷰 반영 및 QA

- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 생성 SDK `*Options()`를 뷰의 Query와 공유하고 `await context.queryClient.ensureQueryData(...)` 후 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `TSTART-FE-032`: 빈 섹션은 생략 가능하지만 뷰에 번호·한글 라벨 마커가 최소 1개 있어야 한다(형식 예: `/* 7. 렌더링 ==== */`). 존재하는 마커는 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 중 정확한 번호·철자·오름차순·중복 없음(8~10 금지). 선언 종류·가독성은 `TC-ROUTE-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- `TSTART-FE-036`: `const [<base>, <base>Ref] = useEasyObjRef(...)` + `const <base>Obj = <base>Ref.current` (`ui`, `uiRef`, `uiObj`); `const [<base>, <base>Ref] = useEasyListRef(...)` + `const <base>List = <base>Ref.current` (`task`, `taskRef`, `taskList`). 렌더는 snapshot, 이벤트 쓰기는 mutable alias, 초기값 factory·1단계 keyof 바인딩·안정 id 기반 수정. 호스트 036은 튜플과 선언된 ref.current alias의 이름을 판정한다. alias 선언의 존재·실제 쓰기·IME 바인딩은 TC-ROUTE-001 수동/AST 및 상호작용 증거로 확인한다.
- Tailwind v4 `app.css`의 배경·표면·본문·경계·포커스 semantic tokens로 모던 클린 대시보드의 두 테마를 그린다. 사용자 토글은 `<html data-theme>`와 비인증 host-only 선호 쿠키 `mw-theme`(허용값 `light` 또는 `dark`, `Path=/; SameSite=Lax; Max-Age=31536000`, `Domain` 없음, HTTPS는 `Secure`)만 갱신한다. 각 호스트가 별도 저장한다. mw-theme은 인증·DB·localStorage 정본이 아니다. 브라우저가 같은 호스트 BFF에 쿠키를 실을 수 있지만 BFF는 이를 Backend/내부 세션으로 재전달하지 않는다. SSR은 매 요청 쿠키를 검증해 첫 HTML과 hydration 초기 상태에 같은 값만 사용하고 HTML은 `Cache-Control: private, no-store`. 미설정·잘못된 값은 속성을 생략해 외부 CSS `prefers-color-scheme`(미지원 기본 light)이 첫 페인트부터 고른다. JS 차단 시에도 같은 색이어야 한다. mount 후 테마 교정·인라인 부트스트랩·`style=`·CSP `'unsafe-inline'` 금지. Start hydration 스크립트는 응답마다 새 CSP nonce와 일치한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다.
- Stage 3 http://showcase.localhost:4110. Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·Redis·세션 키를 주입하지 않는다.
- `TC-PROVE-001~003` 격리 Prove PASS → 독립 reviewer PASS → 사용자 명시적 컷오버 승인 뒤에만 메인이 `TC-PROVE-004`를 실행한다. 최종 pg_dump(0600·복원 검증) 및 v1 서비스/nginx 백업 후 v1 데이터를 분리·보존하고 빈 v2 대상 DB/스키마 신원을 확인한다. 승인된 운영 DB 연결 서비스(API·세션, DDL 불가 `myweb_app`·Alembic/seed 경로 차단)와 일회성 migrator unit(`myweb_migrator`, Alembic·신규 Argon2id seed 후 종료)에만 `MYWEB_ALLOW_NON_TEST_DB=1`을 제한한다. 상시 DB 연결 서비스의 app 역할은 DDL 불가, Showcase에는 DB 권한 없음. `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010, Redis/Valkey 6379: **5종 모두 loopback 바인드**(앱 4개는 `127.0.0.1`, Redis는 필요 시 `::1`도 허용), nginx는 별도다. 운영 Redis 전용 인증 확인: 자격 없는 명령은 NOAUTH, 틀린 자격은 WRONGPASS, 인가된 서비스 계정의 PING은 PONG. ss -ltnp에서 Redis 리스너가 127.0.0.1(필요 시 ::1 추가)에만 있는지 대조한다. 증거에는 코드·PONG·리스너 주소/포트만 남기며 비밀값/URL은 기록하지 않는다. DNS·ACME challenge를 확인하고, 별도 사전 운영 승인 시 v1 서비스 중지 전 인증서만 먼저 발급하는 것을 권고한다: certbot certonly --cert-name showcase.hwiserver.duckdns.org -d showcase.hwiserver.duckdns.org (검증된 challenge 이용). 독립 lineage 고정, Core/API 기존 lineage의 --expand 금지. 사전 승인이 없으면 Stage 4 승인까지 보류한다. 어느 경우도 4010 프록시 공개나 DB 컷오버를 앞당기지 않는다. 운영 공개는 Stage 4 명시 승인 뒤에만 한다. 확인된 A(게시한 AAAA 포함), 전용 nginx `server_name showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`, 정확한 SAN·체인·만료·HTTP→HTTPS·갱신 타이머와 `certbot renew --cert-name showcase.hwiserver.duckdns.org --dry-run`을 확인한다. `nginx -t` 뒤 reload하며 유효한 인증서 전에는 challenge 외 앱 비공개. 80/443의 모든 사용 주소군에 별도 default_server catch-all(return 444;)을 둔다. HTTPS 기본 블록은 유효한 TLS 설정을 갖추고 미등록 Host/SNI를 Core/API/Showcase로 프록시하지 않는다(444는 HTTP 상태 본문이 아닌 연결 종료). Showcase vhost 제거/롤백 때도 이 차단을 유지한다. 기존 hwiserver-dev.duckdns.org → 127.0.0.1:3000 및 Core의 /dev 308 → https://hwiserver-dev.duckdns.org/, /dev/ 하위 308 → 같은 dev 호스트의 원래 request URI를 백업·분리한다. 기존 v1 설정은 백업한다. v2 전환에서는 dev vhost를 명시적으로 차단(444)하고 Core의 기존 308 Location을 /dev·/dev/·하위 경로와 쿼리에서 전후 대조한다. 외부 dev를 다시 열거나 3000/4100을 운영 폴백으로 쓰지 않는다. https://showcase.hwiserver.duckdns.org에서 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다. 운영 Showcase systemd 환경에 BACKEND_ORIGIN/세션·DB 설정이 없음을 값 노출 없이 확인한다. 정적·SSR 빌드 산출물의 Core BFF/백엔드 origin·4101/4102/4001/4002 대상 참조 0건, 모든 데모 조작 중 브라우저 네트워크 및 Showcase 서버 프로세스의 외부/upstream 요청 0건(동일 호스트 정적 자산은 구분)을 대조한다. UI 익명·CORS 차단만으로 PASS 불가다. 로컬 web.localhost / showcase.localhost의 cross-site 결과는 운영 same-site·다른 origin의 증거가 아니다. 승인된 운영 smoke에서 실제 데모 트래픽과 분리한 QA 통제로 Origin: https://showcase.hwiserver.duckdns.org → Core BFF POST를 검사한다. 동일 Core origin 양성 대조와 달리 403, 업무 핸들러/백엔드 호출·쓰기 0이어야 한다(무해한 QA 대상, 자격 값 기록 금지).

설계 근거는 `docs/frontend-web/page-design-spec.md`. 로컬 Prove는 실제 화면·API·DB와 별도 command 증거가 필요하다. 독립 문서 검토·동기화는 제품/운영 증거를 대신하지 않는다.
