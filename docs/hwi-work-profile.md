---
schema_version: hwi.profile/v0
id: myweb-hwi-work-profile
type: profile
name: MyWebTemplate HWI Work Profile
project_root: /data/workspace/My/MyWebTemplate
docs_base: docs
status: active
owner: hwi
updated_at: 2026-12-26
vcs_adapter: git
db_naming_sql_dialect: postgresql
column_identity_mode: diagnostic
column_identity_scope: scripts/cli/column_identity/scope.json
column_identity_sha256: e870eebf59d4330860fbae9b2e1dfa7b1df77faf376d666eccbaf519a0ed5805
source_roots:
  - frontend-web
  - backend
  - frontend-app
frameworks:
  - tanstack-start-frontend-active
  - fastapi-backend-active
  - react-native-expo-app-active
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
  - frontend-web/packages/ui/tests
react_common_control_roots:
  - frontend-web/packages/ui/src/components
  - frontend-web/apps/showcase/src/components/controls
react_common_api_boundary_files:
  - frontend-web/apps/web/src/api/index.ts
  - frontend-web/apps/web/src/api/transport.ts
  - frontend-web/apps/web/src/lib/api/client.ts
  - frontend-web/apps/web/src/server/originPolicy.server.ts
  - frontend-web/apps/web/src/server/bffError.server.ts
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
react_common_layers:
  - 'frontend-web/apps/web/src -> lib < features/*.ts < api < features/*.tsx < routes < router.tsx + start.ts'
  - 'frontend-web/apps/web/src -> lib < features/*Operations.ts < server < routes < router.tsx + start.ts'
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
tanstack_start_api_mode: manual
tanstack_start_generated_api_roots: []
tanstack_start_api_modules:
  - 'frontend-web/apps/web/src -> @/api -> frontend-web/apps/web/src/api/index.ts'
tanstack_start_transport_files:
  - frontend-web/apps/web/src/api/transport.ts
tanstack_start_server_boundary_files:
  - frontend-web/apps/web/src/api/transport.ts
  - frontend-web/apps/web/src/lib/theme.ts
  - frontend-web/apps/showcase/src/lib/theme.ts
tanstack_start_server_import_edges:
  - 'frontend-web/apps/web/src/api/transport.ts -> frontend-web/apps/web/src/server/bffTransport.server.ts'
  - 'frontend-web/apps/web/src/api/transport.ts -> @tanstack/react-start/server'
  - 'frontend-web/apps/web/src/lib/theme.ts -> frontend-web/apps/web/src/server/theme.server.ts'
  - 'frontend-web/apps/web/src/lib/theme.ts -> @tanstack/react-start/server'
  - 'frontend-web/apps/showcase/src/lib/theme.ts -> frontend-web/apps/showcase/src/server/theme.server.ts'
  - 'frontend-web/apps/showcase/src/lib/theme.ts -> @tanstack/react-start/server'
tanstack_start_form_factory_files:
  - frontend-web/packages/ui/src/form/useAppForm.ts
tanstack_start_form_context_files:
  - frontend-web/packages/ui/src/form/formContexts.ts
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
tanstack_start_inline_error_operations:
  - 'frontend-web/apps/web/src/features/settings/PasswordSettings.tsx -> CHANGE_PASSWORD'
  - 'frontend-web/apps/web/src/features/settings/SessionSettings.tsx -> REVOKE_ALL'
  - 'frontend-web/apps/web/src/features/tasks/TaskDetails.tsx -> GET_TASK'
  - 'frontend-web/apps/web/src/features/tasks/TaskEditor.tsx -> CREATE_TASK'
  - 'frontend-web/apps/web/src/features/tasks/TaskEditor.tsx -> UPDATE_TASK'
  - 'frontend-web/apps/web/src/features/tasks/TaskUpdateEditor.tsx -> GET_TASK'
  - 'frontend-web/apps/web/src/routes/-view.tsx -> GET_SESSION'
  - 'frontend-web/apps/web/src/routes/_protected/route.tsx -> LOGOUT'
  - 'frontend-web/apps/web/src/routes/forgot-password/-view.tsx -> REQUEST_RESET'
  - 'frontend-web/apps/web/src/routes/login/-view.tsx -> LOGIN'
  - 'frontend-web/apps/web/src/routes/reset-password/-view.tsx -> COMPLETE_RESET'
  - 'frontend-web/apps/web/src/routes/signup/-view.tsx -> SIGNUP'
tanstack_start_bff_policy_files:
  - frontend-web/apps/web/src/server/bffRoutes.server.ts
  - frontend-web/apps/web/src/server/bffError.server.ts
  - frontend-web/apps/web/src/server/originPolicy.server.ts
  - frontend-web/apps/web/src/server/bffTransport.server.ts
  - frontend-web/apps/web/src/server/sessionAuth.server.ts
  - frontend-web/apps/web/src/lib/api/requestTarget.ts
tanstack_start_bff_request_headers:
  - 'frontend-web/apps/web/src/routes/api/bff.$.ts -> idempotency-key'
tanstack_start_bff_request_cookies: []
tanstack_start_codegen_manifests: []
approval_required_for:
  - module_contract_change
  - profile_policy_change
  - rule_exception
  - frontend_app_activation
  - dependency_major_upgrade
  - destructive_browser_action
  - production_operation
---

# MyWebTemplate HWI Work Profile

## 1. Purpose

이 프로필은 전역 호스트 지침과 공용 HWI 스킬을 MyWebTemplate에 연결하는 thin adapter다. 호스트 실행 정책은 이 문서가 소유하거나 재정의하지 않는다. 실행 범위는 `frontend-web/**`·`backend/**`(TanStack Start + FastAPI Async/Alembic/PostgreSQL 17 단일 스토어, Redis/Valkey 미사용)와 별도 도구 체인을 쓰는 `frontend-app/**`다. 기존 Next.js v1 스냅샷은 git 태그 `archive/v1-next`로만 보존한다.

끝난 단계의 전환 절차와 실험 기록은 [로드맵](spec/1-plan/roadmap-ops.html)과 [QA 기준](spec/1-plan/qa-prove.html)이 소유한다. 이 프로필에는 지금 적용하는 규칙과, 구현 전임을 밝힌 목표 계약만 둔다.

<a id="column-identity"></a>
### 물리 이름을 유지하는 수기 업무 개발

- [컬럼 정체성 검사](spec/2-tech/dev-guide.html#core-rules)는 로컬과 호스팅 CI가 같은 버전으로 실행하는 필수 차단 검사다. 물리 열을 lower camelCase로만 표기한다(`TASK_AMT → taskAmt`, `TASK_NM → taskNm`). 의미상 개명·일괄 누락은 실패, 분석 불능은 차단한다. 봉투·실제 집계·표시 라벨은 원본 값과 구분한다. 진단 누락·검사 생략·억제는 허용하지 않는다.
- 업무(`T_TASK`) 여섯 작업은 SQL부터 Web·App 소비자까지 실제 동일 키를 검사한다. 검사기 자체 시험과 제품 판정은 따로 기록한다.
- Web은 세 가지 `Api` 호출, 비공개 등록, 입력 전용 Zod, 필드별 문구·순서·ref, 확인창 종료 후 포커스를 유지한다. `backend/dto/`와 `response_model`은 두지 않으며 [V2-030 계약](spec/1-plan/v2-030.html)의 공용 입력 경계를 쓴다.

<a id="v2-032-target"></a>
### V2-032 백엔드 전면 정상화 계약 (U0–U11 완료)

[V2-032 계약](spec/1-plan/v2-032.html)은 2026-12-24 감사에 따른 전환 계약이며 U0–U10 구현·수용 검증(`ffa1593`)과 U11 라이브 컷오버(`1826584`)를 2026-12-25에 마쳤다. 활성 프리셋은 그대로 유지한다. U1은 컬럼 검사기 2.1.0과 그 `column_identity_sha256`, 호스트 FastAPI 경로 깊이 검출 제거를 반영했고, U2는 소비자 없는 Sample·Transaction 공개 API·데모 테이블 5개 제거와 `0004_drop_demo_tables`를 반영했다. U3은 단일 `ServiceError` 레지스트리·ko/en 카탈로그·단일 응답 빌더(D5), `lib/OriginPolicy.py`(D6), 레이트리밋 reserve/refund, 인증 버전 조회 실패 503, Hop `verifyRequestHop`/`consumeHopNonce` 분리를 반영했다. U4는 서비스 `@transaction()` 단일화(D3)와 커밋 전 출력 검사·멱등 재생 `accept()`(D4)를 반영했다. U5는 SQLite 지원·다중 DB 등록부·타입 기준선 파일을 제거하고(D7), 생성·수정 `RETURNING` 전체 행과 `column_identity` authority를 다시 고정했으며(D4), `lib`를 역할별로 나누고 세션 모듈을 `service/BffSessionService.py`·`internal/BffSessionServer.py`로 옮겼다. U6은 `0005_runtime_ledgers`로 `T_TOKEN_REVOCATION`·`T_PASSWORD_RESET_TOKEN`·`T_REQUEST_IDEMPOTENCY`·`T_USER_LOG`의 이름과 시각 타입을 정리하고 `T_PASSWORD_RESET_TOKEN` FK를 삭제했으며, 본문과 검색어의 NUL 문자를 422로 거절한다. U7은 `0006_user_axis`로 `T_USER`의 기본키를 `USER_ID`로 바꾸고 이름·BOOLEAN·시각 컬럼을 정리했으며, 가입(`userNm`, `emailTxt`)과 프로필(7키) 공개 이름을 Web·App과 함께 전환했다. U8은 `0007_task_axis`로 업무 테이블을 `T_TASK`로 옮기고 `/api/v1/task`와 업무 8키 공개 이름을 Web·App·컬럼 검사기와 함께 전환했다. U9는 런타임 Python의 헤더·docstring을 한국어 계약 설명으로, SQL 배치와 테스트 이름을 한 가지 형식으로 통일하고 이전 이름을 모두 없앴다. U10은 전체 시스템 수용 검증을 통과했다(G-LINT 0 diagnostics, G-BE0 `877 passed·100 skipped`, G-DB 격리 PG17 `977 passed·0 skipped`·`alembic check` 0·오류 코드 29개, G-RULE·G-COL·G-HOST 9/9·298·82·389, G-MAN·G-CLI·G-WEB Core 337·Core OFF artifact·SBOM·Showcase 105·G-APP 36+`expo install --check`+3플랫폼 export·G-SPEC, 네이티브 `:0` Chrome 19장; `output/prove/20261225-v2-032/prove-report.md`). G-ART는 U10에서 `NOT_RUN`(포트 4000–4002 라이브 점유), U11 중지 창에서 실행했으나 기존 ESM 오류로 실패(후속 수정), 호스팅 CI는 `1826584`에서 통과(backend `51754494365`, frontend-web `51754494361`), App Android/iOS 실기기 QA는 `BLOCKED`다. U11은 라이브 DB를 `0003_bff_session_store`에서 `0007_task_axis`로 올려 4개 서비스를 다시 열고, 마이그레이션 7개를 `0007_task_axis.py` 하나(`down_revision=None`)로 합치며 `column_identity_sha256`과 migration authority를 다시 고정했다(G-BE0 `878 passed·94 skipped`, 격리 PG17 `972 passed·0 skipped`). 상세는 [V2-032 단계 로드맵](spec/1-plan/v2-032.html#roadmap)에 있다. `TASK` 소유 축(D1), 40→18 공개 작업(D2), 서비스 `@transaction()` 커밋-전 검증(D3–D4), 단일 `ServiceError`(D5), `lib/OriginPolicy.py`(D6), SQLite 제거(D7), 전방 마이그레이션 `0004`–`0007`(D8), `INSERT_DT`/`UPDATE_DT` 정책(D9), `JsonPayloadRoute.py` 이름 유지(D10), 인증 프로토콜 경계(D11), 경로 깊이 검사기 제거(D12), `test`+camelCase(D13)가 구현된 목표 결정이다.

<a id="v2-033-target"></a>
### V2-033 프론트엔드 전면 정상화 목표 계약 (U0–U9 완료 · U10 로컬 수용 · 호스팅 CI PASS · 라이브 반영 완료, 2026-12-26)

[V2-033 계약](spec/1-plan/v2-033.html)과 [결정 F1–F12](spec/2-tech/decisions.html#v2-033)는 2026-12-25 감사(기준 HEAD `3be92f2`)에 따른 전환 계약이며, U0–U9를 구현했고 U10은 로컬 수용(자동 게이트 PASS · 호스팅 CI PASS · 라이브 반영 완료 · 네이티브 `:0` QA 부분 실행 16장)을 2026-12-26 로컬 수용 커밋 `c75bb3b`·CI/라이브 `0c392bf`에서 마쳤다. 누적 독립 리뷰(`3be92f2..c75bb3b`)는 조건부 `READY_FOR_U10_ACCEPTANCE: YES`(P0 0 / P1 0, 조건: 전체 자동 게이트 PASS·`FRONT-PROVE` 네이티브 실행·Lighthouse 기준 충족·관측 사실만 기록)이고 문서 전용 P2 2건은 이 동기화에서 닫았다. `FRONT-PROVE-01–06`은 부분 실행 `PARTIAL`, 07/08/09/10은 `api`/`mixed`/`command` 행이며 Lighthouse는 headless Chrome 측정이다. 활성 규칙·경로 목록·프리셋·`column_identity_sha256`은 그대로다. 호스팅 GitHub Actions CI는 `0c392bf`에서 PASS(`backend` Run `51845818982`, `frontend-web` Run `51845819049`, `artifact` 포함), 라이브 반영은 `FRONT-PROVE-01–06` 부분 실행(`PARTIAL`) 상태를 보고받은 사용자의 명시 승인(부분 QA 예외 포함) 아래 별도 24시간 쓰기 중지 대신 사전 `alembic_version = 0007_task_axis`·`t_request_idempotency = 0건` 확인으로 구 원장 부재를 검증한 뒤 `0c392bf`에서 완료했고 4개 systemd 서비스 `active (running)`·라이브 DB `t_user=1`·`t_task=0`·`t_request_idempotency=0`·스펙 포털 발행 HTTP/2 200을 확인했다. App Android/iOS 실기기 QA는 `BLOCKED`, V2-024~028 전체 QA는 `NOT_RUN`이다.

U10 로컬 수용 실측(`c75bb3b`, 2026-12-26): `G-HOST` unittest 303·fixture 173 negative-fixture-coverage·Node AST 402, `G-RULE` 416파일·111파일 0/0/0, `G-UI` 67(S 94.04 / B 88.10 / F 96.96 / L 97.31%), `G-WEB` 477(S 91.47 / B 87.60 / F 91.64 / L 93.51%, Compiler 8/8·41 reached·0 bailouts, `tools/*.test.mjs` 9), `G-SHOW` 224(네 지표 모두 70% 이상: S 95.92 / B 88.27 / F 98.05 / L 98.21%, Compiler 9/9·66 reached·0 bailouts). Artifact·SBOM·예산: Core OFF css/budget 192,807B(`showcaseLinks: 0`, `offRoutes404: 8`, `valtio: 0` — `frontend-web/pnpm-lock.yaml`에 `valtio` 없음 및 `check_ui_artifact.py ssr --retired valtio` PASS, `core-off-sbom.log`), Core ON 192,795B, Showcase 195,407B. `G-DB` 격리 PG17 단일 `0007_task_axis`·`alembic check` 0·`seed_demo_user`·1,013 passed·0 skipped, `G-ART` 8모드 PASS(`a11y` 106상태·0 위반은 headless Playwright `axe-core`·`liveListenersUnchanged: 4`), `G-APP` 40 tests+3플랫폼 export PASS, `G-COL` 388/388·57파일 0 findings, `G-MAN`·`G-CLI`·`G-SPEC` PASS(49페이지), Lighthouse(headless Chrome Desktop; 네이티브 `:0` QA 아님) Core `/` 100/100(LCP 322ms·CLS 0)와 Showcase `/component` 100/100(LCP 478ms·CLS 0), 네이티브 `DISPLAY=:0` Chrome은 16장 캡처로 `FRONT-PROVE-01–06`만 부분 실행 `PARTIAL`(07 `api`, 08 `mixed`, 09·10 `command`; 09 호스팅 CI PASS: `backend` Run `51845818982`, `frontend-web` Run `51845819049`). U9 검출기 `3be92f2` 60건 vs `c75bb3b` 0건은 [U9 검증 기록](spec/1-plan/v2-033.html#u9-evidence) 기준이다. 호스팅 CI·라이브 반영은 `0c392bf`에서 완료(백업 `/var/backups/mywebtemplate/20261226-pre-v2-033/` 139항목, 4개 서비스 `active`, 라이브 DB `t_user=1`·`t_task=0`·`t_request_idempotency=0`, 포털 발행 HTTP/2 200). 증거: `output/prove/20261226-v2-033/prove-report.md`·`output/prove/20261226-v2-033/verify.log`·`output/prove/20261226-v2-033/verify-details.log`·`output/prove/20261226-v2-033/core-off-sbom.log`.

U1에서 커버리지·라우트 JS·접근성·G-ART 게이트를 [§6](#6-commands--gates)에 추가하고 `srvx`를 제거했다. 호스트 프리셋은 `RC-08`의 유니온·함수 타입 `type` 별칭, 작업 상수의 리터럴 사실(`access`·`query`·`idempotent`·`bodyless`), 선택 키 `tanstack_start_form_context_files`를 허용한다. 작업 상수의 사실은 U4, 폼 문맥 키는 U7, `type` 별칭은 U8에서 쓰기 시작했다. U2에서 금액을 BE·Web·App 모두 10진수 문자열로 바꾸고, 업무 수정은 바뀐 항목만 보내며, 비밀번호를 유니코드 문자 8–256자로 통일했다. U3에서 오류 표시를 중앙 알람 기본으로 되돌리고 선택 항목을 `inlineError` 하나로 통일했다. 호스트 `RC-20`은 이 이름을 허용한다(기존 프로젝트의 `silentError`도 유지). U4에서 파사드를 `src/api/`로 옮겨 `lib`가 업무 모듈을 가져오지 않게 하고, 작업 상수 하나에서 파사드 등록과 BFF 허용 경로(`server/bffRoutes.server.ts`)를 함께 얻는다. 화면(`.tsx`)은 `queryClient`를 직접 쓰지 않는다. frontmatter의 경로 6종과 `column_identity_sha256`은 이 구조를 가리킨다. U5에서 BFF 안전 오류 판정을 `server/bffError.server.ts` 하나로 모으고 공개 API 호출에 본문 수신까지 10초 제한을 두었으며, 재설정 링크는 `#token=`, 로그인 복귀 주소는 `returnTo`만 읽는다. 설정의 보안 탭에서 모든 기기 로그아웃을 실행할 수 있다. U6에서 업무 화면을 `features/tasks/`의 네 조각으로 나누고, 범위를 벗어난 쪽은 로더가 옮기며, 화면 이동과 파생 상태를 맞추던 effect를 없앴다. U7에서 폼 문맥을 `packages/ui/src/form/formContexts.ts`로 옮겨 순환을 없애고, 공용 UI 시험과 커버리지를 `packages/ui`에서 따로 판정한다. U8에서 값 하나를 감싼 `interface`, 중복된 상태 목록과 Compiler 계측, 거짓 `@throws`, Showcase v1 문구를 정리하고 Showcase 커버리지 하한을 네 지표 모두 70으로 올렸다. 소스의 `@/` 별칭은 없앴다. frontmatter의 `@/api`는 규칙 게이트가 요구하는 앱 기준 표기이며 실제 import는 상대 경로다. U9에서 호스트 검출기 5종과 선택 키 2개를 활성으로 바꿨다. `react_common_layers`는 Core의 의존 방향을 두 줄로 적는다. 앞 줄은 화면, 뒤 줄은 서버 쪽이며 `<`의 왼쪽이 아래층이다. 파일은 자기 층과 아래층만 가져올 수 있고, 두 줄 가운데 하나라도 허용하면 통과한다. `tanstack_start_inline_error_operations`는 중앙 알람 대신 화면이 오류를 표시하는 파일과 작업이다. 적지 않은 사용과 쓰지 않는 행이 모두 실패하므로 호출을 바꾸는 커밋에서 함께 고친다. 두 키를 모르는 호스트는 프로필을 거절하므로 호스트 규칙 게이트를 먼저 반영한다.

<a id="v2-034-target"></a>
### V2-034 Expo 앱 전면 정상화 목표 계약 (Stage 1 승인 · U0–U6 완료 · 호스팅 CI PASS · D3 라이브 반영 완료, 2026-12-26)

[V2-034 계약](spec/1-plan/v2-034.html)과 [결정 D1–D9](spec/2-tech/decisions.html#v2-034)는 2026-12-26 감사(기준 `aa12d22`)에 따른 계약이다. U1(카탈로그·전용 의존성 제거), U2(오류·404·갱신·입력 계약), U3(초안·복귀 배너·오류 경계·안내·Keychain), U4(단방향 구조·Biome/ESLint·코드 스타일), U5(커버리지·크기 예산·CI)를 코드에 반영했고, U6은 단일 커밋 `32ddc75`에서 로컬 수용 PASS를 마쳤고 호스팅 CI는 `1ded585`에서 PASS했다(`backend` Run `51930772698`·`frontend-web` Run `51930772691`). 2026-12-26 19:20 KST 사용자 명시 승인 아래 D3 라이브 반영을 완료했고, `69f8872` 스펙 포털 발행은 HTTP/2 200, `69f8872` 호스팅 CI는 `backend` Run `51931908191`·`frontend-web` Run `51931908371` 모두 `success`다. 스펙 포털은 이 문서 커밋으로 재발행한다. App 검사는 [§6](#6-commands--gates)의 명령으로 실행한다.

- **프리셋 경계:** 세 활성 프리셋과 `react_common_*`·`tanstack_start_*` 키는 Web·Backend만 판정한다. App에 적용하거나 App 결과를 Web·Backend 증거로 쓰지 않으며 반대도 같다. V2-034는 프리셋·예외·검사 핀을 바꾸지 않는다. 유일한 예외는 U4에서 고친 `column_identity_sha256`이다.
- **U1 결과:** [`src/` JS/JSX 0, HBC Android 2,749,140·iOS 2,750,405바이트, 네이티브 폰트 `Feather` 1종 55,596바이트](spec/1-plan/v2-034.html#u1-evidence). `babel-preset-expo`는 `58.0.32` 하나다. 앱 아이콘은 `@expo/vector-icons/Feather`에서만 가져온다.
- **U2 결과:** [격리 PG17 1,018개 통과·건너뜀 0, App Jest 54개 통과, HBC Android 2,750,307·iOS 2,751,571바이트](spec/1-plan/v2-034.html#u2-evidence).
- **U3 결과:** [App Jest 72개 통과, 커버리지 lines 92.6·statements 91.5·functions 86.4·branches 91.0%, HBC Android 2,755,308·iOS 2,757,126바이트](spec/1-plan/v2-034.html#u3-evidence).
- **U4 결과:** [App Jest 72개 통과, 타입 포함 순환 0·역방향 import 0을 `lint`가 차단, HBC Android 2,765,001·iOS 2,766,737바이트](spec/1-plan/v2-034.html#u4-evidence). Biome `2.6.10`·ESLint `9.39.4`는 Web과 같은 버전이다.
- **U5 결과:** [App Jest 84개 통과, 커버리지 lines 98.4·statements 97.2·functions 95.7·branches 94.9%, HBC `local` Android 2,765,030·iOS 2,766,683바이트, `live` Android 2,765,030·iOS 2,766,682바이트](spec/1-plan/v2-034.html#u5-evidence). 바뀐 CI 작업의 호스팅 실행은 `1ded585`에서 PASS했다(`backend` Run `51930772698`·`frontend-web` Run `51930772691`).
- **U6 결과:** [로컬 수용 32ddc75 PASS · 호스팅 CI 1ded585 PASS · D3 라이브 반영 완료](spec/1-plan/v2-034.html#u6-evidence): G-APP 8 suites/84 passed(Statements 97.15·Branch 94.94·Functions 95.73·Lines 98.43%), `local` Android HBC 2,764,998·iOS 2,766,649·Feather 55,596·Web JS 1,493,963, `live` Android 2,764,967·iOS 2,766,707·Feather 55,596·Web JS 1,493,966; G-BE0 917 passed·101 skipped·CLI 11파일 ruff/ty 0; G-DB 격리 PG17 1,018 passed·0 skipped·`alembic check` clean; G-UI 67·G-WEB 477(192,795 B)·G-SHOW 224(195,407 B); G-ART 8/8 PASS·coreCsp 0 violations·cleanup PASS(`liveListenersUnchanged: 4`); G-CLI 54 tests OK·G-COL 67 files 0 findings/blocked·G-RULE 416파일 0/0/0; 누적 독립 리뷰 `READY_FOR_U6_ACCEPTANCE: YES`(P0 0 / P1 0 / P2 1 비차단: `frontend-app/tests/submission.test.tsx` 45→3 목록 축소 시험을 45→25 중간 단계로 나누면 `page: 1`과 마지막 쪽 구분이 더 강해짐, 제품 코드 정상). 호스팅 CI는 `1ded585`(`1ded585f096d86c38276674a788556e5e1345615`)에서 PASS: `backend` Run `51930772698`(`column-identity`·`test (3.15)`·`test (3.14)` `success`), `frontend-web` Run `51930772691`(`app` 1m35s·`test` 1m30s·`column-identity` 1m12s·`artifact` 3m15s·`manual-api` 26s `success`). 2026-12-26 19:20 KST 사용자 명시 승인 아래 D3 라이브 반영을 완료했고([컷오버 기록](spec/1-plan/v2-034.html#cutover)), `69f8872` 호스팅 CI `backend` Run `51931908191`·`frontend-web` Run `51931908371` 모두 `success`, `69f8872` 스펙 포털 발행 HTTP/2 200이다. 스펙 포털은 이 문서 커밋으로 재발행한다. 증거: `output/prove/20261226-v2-034/prove-report.md`·`u6-d3-cutover.log`·`u6-verify.log`·`u6-verify-details.log`·`u6-app-be0-cli.log`·`u6-g-db.log`·`u6-g-art.log`.
- **App 게이트:** `src/` JS/JSX 0(`check_manual_api.py`), 타입 포함 순환 0과 [단방향 레이어](spec/2-tech/structure.html#app-target)(`lint`), 커버리지 네 지표 70% 이상(`test`), HBC 3.0 MB·네이티브 폰트 100 KB 이하와 `local`·`live` API 주소(`check_app_bundle.py`). [명령](spec/2-tech/dev-guide.html#app-gates-target)을 바꿀 때는 CI와 `scripts/cli/check_manual_api.py`, §6을 같은 커밋에서 고친다.
- **컬럼 검사:** `scope.json`이 App의 `api/session.ts`와 `features/tasks`·`features/workspace` 폴더를 지정한다. 업무 데이터를 다루는 코드를 이 밖에 두면 `scope.json`과 이 프로필의 `column_identity_sha256`을 같은 커밋에서 고친다.
- **Backend:** U2에서 재생 유예 기본값 30초와 로그아웃 시 이전 회전 유예 정리(`runtimeState.sql` `deleteRefreshGrace`)만 바꿨다. 이후 유닛은 Backend를 바꾸지 않는다. D3 라이브 반영은 2026-12-26 19:20 KST [사용자 명시 승인 아래 완료](spec/1-plan/v2-034.html#cutover)했다.
- **QA:** `APP-OVERHAUL-PROVE-01~06`은 `PASS`, `07`과 `APP-PROVE-02~09`(Android/iOS 실기기)는 `BLOCKED`다. D3 라이브 반영은 2026-12-26 19:20 KST 완료했고, 스펙 포털은 이 문서 커밋으로 재발행한다. V2-024~028 `NOT_RUN`, `FRONT-PROVE-01–06` `PARTIAL`, `TC-RESET-004` `SKIPPED_BY_USER_SCOPE_DECISION`은 그대로다.

<a id="retirement"></a>
### V2-024 · 기존 계약을 유지한 생성기 폐기 (2026-12-16)

[생성기 폐기 결정](spec/2-tech/decisions.html)과 수기 호출 규칙은 유지한다.

- **현행:** Web은 수기 작업 모드다. TypeScript 6은 ESLint 실행기와 별도 App 도구에만 남는다. 공통 CI 검사는 `python3 -B scripts/cli/check_manual_api.py .`이며, 제품의 HTTP 계약은 서버와 실제 소비자 시험으로 대조한다.
- **작업 상수:** `RC-01`은 수기 모드의 작업 전용 모듈에서만 이름 있는 불변 작업 상수 export를 허용한다. 일반 모듈·혼합 export·기본 export·가변 객체는 허용하지 않는다. 잘못된 모드·혼합 설정은 거절한다.
- **설정:** frontmatter는 `tanstack_start_api_mode: manual`, `tanstack_start_generated_api_roots: []`, `tanstack_start_codegen_manifests: []`를 유지한다. 세 preset과 스캔 범위를 줄이지 않는다. 우회·예외 등록은 금지한다.
- 작업 파일은 `const GET_STATS = Object.freeze({ method: 'GET', path: '/api/v1/task/stats', access: 'user' });` 선언과 파일 끝 `export { GET_STATS };`를 분리한다. `access`(`'session'`·`'public'`·`'user'`)와 선택 사실 `query`·`idempotent`·`bodyless`는 BFF 허용 경로와 전달 규칙을 정한다. 파사드와 호출부가 직접 명명 import한다. `TS-03`은 비공개 `const OPERATION_POLICIES = [{ operation: GET_STATS, input: parseEmpty, accept: acceptStats }] as const;`에 등록한 객체와 호출 메서드의 일치를 요구한다. loader와 `useGet`은 GET, `usePost`는 POST만 받는다. 조회 옵션 `enabled/select/inlineError/onFailure`와 RC-20 쓰기 옵션 `inlineError/showLoading/invalidateKeys/successMessage`를 유지한다. `TS-04` 폼 규칙은 그대로다.
- `TS-10`은 생성 비교 대신 등록 작업·실제 서버 HTTP 계약·소비자 시험·CI 연결과 폐기물 차단을 확인한다. 네이티브 개발 문서와 운영 차단, 상태·키·주소를 유지한다. Web 16쌍·App 15쌍과 Showcase 업무 통신 0을 구분한다. GitHub 호스팅 러너에서도 **저장소 자체의 공통 차단 검사**와 실제 계약 시험을 필수 실행한다. 호스트 HWI 도구의 유무에 의존하지 않는다. `frontend-app/**` 단독 변경도 App 필수 작업(동결 설치·lint·tsc·시험)을 기동한다.
- [키·복원 계약](spec/5-screen-impl/web-runtime.html#web-query-keys): `src/lib/api/queryKey.ts` 한 곳에서 GET 작업과 선택적 query 또는 path로 키를 만든다. 이 함수는 업무 이름을 모르며, 목록 조건은 등록한 입력 선택(`parseTaskList`)이 먼저 정리한다. 실행 권한은 객체 참조로, 캐시는 직렬화 가능한 값의 구조로 대조한다. `Api` 메서드를 추가하지 않는다.
- Zod는 필요한 사용자 입력(기존 폼·URL 검색 조건·BFF `loginCredentials`)에만 쓴다. `TS-04`는 유지한다. Web·App 응답, 캐시 스냅샷, BFF 로그인·인가 결과는 Zod나 스키마 복제 없이 필요한 값만 직접 확인한다. 기존 거절·투영과 비정상 세션 응답 503을 유지한다.
- 업무 코드의 Zod 식별자는 `z` 대신 `zod`다. Core와 Showcase의 중앙 schema 모듈은 각각 `import { z as zod } from 'zod'`, `import { z as zod } from 'zod/mini'`로 가져와 `export { zod };`로 내보낸다. App의 사용자 입력 코드는 `import { z as zod } from 'zod'`를 직접 사용한다. CSP용 `jitless` 설정·Showcase 경량판·검증 동작은 바꾸지 않는다.
- **검증 오류 표시 변경:** Web 폼은 화면 밖의 입력 모듈을 `validators.onSubmit`에 연결하고 저장할 때 같은 규칙으로 `parse(value)`한다. `useValidation`에 이미 판정한 오류와 안내 문구, 선택한 필드 ref를 화면 순서대로 전달한다. 첫 실패만 공용 `ValidationHost`의 단일 확인창으로 안내하고 확인·Escape 후 해당 입력으로 돌아간다. 같은 오류를 인라인이나 토스트로 다시 알리지 않는다. 서버 오류·네트워크 알림은 기존 경로를 유지한다.

<a id="plain-json"></a>
### 사람이 읽는 일반 JSON 업무 코드

**짧은 코드보다 처음 읽는 사람이 한 필드와 한 작업을 끝까지 설명할 수 있는 코드를 택한다.** 명부마다 같은 순서로 직접 쓴다. 화면의 메서드·경로와 `query`·`body`, Router의 인증·검증, Service의 업무 판단, SQL과 반환값이 보여야 한다. `MEMO_TXT AS "memoTxt"` → JSON `memoTxt` → `name="memoTxt"` → `:memoTxt`처럼 같은 값은 같은 이름으로 쓴다. [코드 예와 판정법](spec/2-tech/dev-guide.html)을 따른다. 업무 DTO, 수기 JSON Schema·OpenAPI·SDK·그림자 전송 타입, 리소스 팩토리, 필드 등록부, 자체 문법, 선택형을 포함한 업무 코드 생성기는 두지 않는다. 프레임워크가 빌드 중 만드는 라우트 트리·번들은 업무 코드 생성기가 아니다.

### App 실행 범위

- [앱 실행 범위](spec/1-plan/app.html) · [App QA](spec/1-plan/qa-prove.html) · [화면설계](spec/4-screen/app.html). 기존 세 preset은 Web·Backend용이다. App을 Web 게이트가 검사했다고 표시하지 않는다. SDK 호환, 앱 타입·린트(경고 0)·수기 API 계약 시험·회귀·3플랫폼 Expo export와 앱별 직접 검토를 적용한다. React Native App용 별도 자동 preset이 없는 상태에서 브라우저 CSS·SSR 규칙을 이식하지 않는다.
- 도구·패키지 명령은 루트 `source ./env.sh` 후 `frontend-app`에서 [개발 가이드의 App 항목](spec/2-tech/dev-guide.html)을 따른다. Expo Web 보조 검사는 전용 로컬 API 4101과 허용된 `http://127.0.0.1:4100`을 사용하며 Core와 포트를 중복 점유하지 않는다. Android/iOS 실기기에서 수행하지 못한 전체 시나리오는 환경 BLOCKED다. App 기능 범위 확장은 별도 사용자 요청이 필요하다. 현재 승인된 범위는 [V2-034](#v2-034-target)다.

### 소비자 도입과 격리 DB

- 루트 어댑터의 기본 범위에는 도입용 `env.sh`·`setup.sh`·`dev.sh`·`.gitignore`, README, `deploy`, `scripts/cli`, CI가 포함된다. 기본 8/9개 뷰의 정확한 신원을 유지하고 승인된 추가 기능은 그 집합과 별도로 빠짐없이 대조한다.
- 로컬 및 CI 기준은 Node 26.15.0 LTS와 pnpm 11.5.1이다. `./setup.sh`, `./dev.sh`와 소비자 실험은 새 전용 PostgreSQL 17 `mywebtemplate_test`에만 연결한다. 전용 데이터 디렉터리와 생성 시점의 system identifier, loopback 포트(≠5432), 17 버전, 분리된 DDL/DML 역할이 모두 일치할 때만 동작하고 기존 클러스터와 운영 DB는 대상이 아니다.
- 기존 운영 도메인·제품명은 이 배포의 기본값이다. 신규 소비자는 비밀 없는 단일 설정(`frontend-web/project.json`)으로 표시명과 명시적으로 허용할 공개 호스트를 교체한다. Core ON·Showcase 상호 링크와 빌드·기동·검사·배포 템플릿은 동일 설정과 일치해야 한다. 자동 Host 추론은 금지한다.

## 2. Project Layout & Runtime Environment

- Repository root: `/data/workspace/My/MyWebTemplate`
- Docs root: `docs/spec/`
- Current docs archive: `docs_old/`
- Older CU archive: `docs_old_legacy_cu_20260306/`
- Frontend web workspace root: `frontend-web/`
- Frontend web app root: `frontend-web/apps/web/`
- Frontend web route root: `frontend-web/apps/web/src/routes/`
- Frontend web component roots: `frontend-web/packages/ui/src/components/` (공통 UI), `frontend-web/apps/showcase/src/components/` 및 `frontend-web/apps/showcase/src/components/controls/` (Showcase 전용·raw control)
- Frontend web shared form roots: `frontend-web/packages/ui/src/form/` (`useAppForm` factory·어댑터·`focusInvalidField`), `frontend-web/apps/showcase/src/lib/form/` (`extendForm` 확장 어댑터)
- Frontend web API: `frontend-web/apps/web/src/api/` (manual: 세 메서드·등록 표·경로 변수·전송), `frontend-web/apps/web/src/lib/api/` (업무를 모르는 요청·조회 키·오류)
- Frontend web showcase app (separate host, required for this release): `frontend-web/apps/showcase/`
- Backend root: `backend/`
- Backend entrypoint: `backend/server.py`
- Backend router/service/query/internal roots: `backend/router/`, `backend/service/`, `backend/query/`, `backend/internal/`
- HTTP contracts: `backend/tests/test_openapi_contract.py`와 `frontend-web/apps/web/tests/api/apiFacade.test.tsx`, App 소비자 시험
- Hop Signature v1 shared test vectors: `docs/contracts/hop-signature-v1-vectors.json`
- Frontend app root: `frontend-app/` (V2-016, Expo SDK 58)
- Automation scripts: `scripts/cli/`
- Runtime/output artifacts: `output/`, `logs/`; historical artifacts: `codex-state/`
- Environment setup: `source ./env.sh`
- VCS: `git`

### Execution, Isolation & Production Policy

- **격리 시험 포트와 호스트 (nginx로 노출하지 않는다):**
  - Core Web (`PUBLIC_ORIGIN`): `http://127.0.0.1:4100` (local HTTPS QA proxy: `https://web.localhost:4443`, loopback-only, self-signed CA는 격리된 QA Chrome 프로필만 신뢰)
  - Public Backend API (`BACKEND_ORIGIN`): `http://127.0.0.1:4101` (`127.0.0.1` loopback만; `config.test.ini` `[SERVER] port = 4101`)
  - Private Internal BFF Session Listener (`BFF_SESSION_STORE_ORIGIN`): `http://127.0.0.1:4102` (loopback-only; never exposed via nginx/public ASGI/OpenAPI)
  - Showcase App (`SHOWCASE_ORIGIN`): 로컬 `http://showcase.localhost:4110`, 운영 `https://showcase.hwiserver.duckdns.org` (`127.0.0.1:4010`). static/client fixtures only; zero backend calls across all APP_ENV. Showcase는 로컬과 운영 모두 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·세션 키를 주입하지 않는다. Core 공개 랜딩에는 빌드 시 공개 설정 `VITE_SHOWCASE_URL`에서 읽은 Showcase 링크 하나만 둔다(자격·SID·쿼리·return URL 미첨부). 이 릴리스 ON은 로컬 `http://showcase.localhost:4110`, 운영 `https://showcase.hwiserver.duckdns.org`와 정확히 일치해야 하며 불일치/누락은 릴리스 실패다. 별도 소비자용 OFF 빌드는 미설정/빈 값으로 링크와 데모 라우트·rich 번들이 없는 Core 단독 빌드를 검증한다. 실행 중인 필수 Showcase를 끄는 검사가 아니다. Core/Showcase는 운영에서 same-site지만 다른 origin이다. host-only SID와 Core의 정확한 Origin 검증을 각각 유지한다.
- **격리 DB 가드 (PostgreSQL 17 단일 스토어):**
  - 운영이 아닌 모든 Backend 실행·Alembic·pytest는 `BACKEND_CONFIG=config.test.ini`(`database = mywebtemplate_test`)를 쓴다. `APP_ENV=prod` 동작을 시험할 때도 같은 설정을 넘긴다.
  - Backend startup and Alembic refuse non-_test targets in every APP_ENV before connection. MYWEB_ALLOW_NON_TEST_DB=1 is restricted to approved production DB consumer units and the one-shot migrator unit; never set it globally or in isolated tests.
  - Redis/Valkey는 2026-12-08 사용자 결정으로 제거했다(스타터 템플릿의 외부 데몬 최소화). 멀티 워커 rate-limit(`T_RATE_LIMIT`), Hop Signature v1 일회성 nonce(`T_HOP_NONCE`), 멱등성(`T_REQUEST_IDEMPOTENCY`), refresh grace(`T_REFRESH_GRACE`), `__Host-sid` AEAD 암호화 세션·폐기 원장(`T_BFF_SESSION`, `T_BFF_SESSION_REVOCATION`)은 모두 PostgreSQL 17 단일 스토어(Alembic `0007_task_axis`)로 원자적 공유하며, DB 장애 시 인메모리 우회 없이 `503` fail-closed로 응답한다. HMAC 버킷 키 태그는 환경별 `MYWEB_STATE_TAG_SECRET`을 사용한다. 장애 시험은 격리된 풀 고갈/연결 단절 주입으로만 수행하며 운영 PG 클러스터를 중단하지 않는다.
- **운영 정책 ([배포·운영 기술 기준](spec/2-tech/ops-deploy.html)):**
  - 운영 반영은 전체 QA PASS, 독립 `reviewer` PASS와 명시적 컷오버 승인 뒤 메인만 실행한다. 직전에 라이브 DB를 `pg_dump`로 백업하고(`chmod 600`, `pg_restore --list` 확인) systemd 유닛과 nginx 설정을 함께 보관한다.
  - `mywebtemplate-web.service` 4000, `mywebtemplate-api.service` 4001, `mywebtemplate-session.service` 4002, `mywebtemplate-showcase.service` 4010은 모두 `127.0.0.1` loopback에만 바인드한다. 운영 환경값과 서명·암호화 키는 그 값을 쓰는 서비스에만 제공한다. nginx는 예약 헤더를 제거하고 세 제품 vhost와 dev/catch-all을 구분한다.
  - `myweb_app`에는 DDL 권한을 주지 않는다. Showcase에는 DB 자격을 주지 않는다. `MYWEB_ALLOW_NON_TEST_DB=1`은 승인된 운영 소비 유닛과 일회성 migrator에만 설정하고 전역에 두지 않는다.
  - **복구:** v1 병행이나 in-place 스키마 다운그레이드 경로는 없다. 실패 시 직전 `pg_dump` 백업과 함께 보관한 릴리스·유닛·nginx 설정으로 되돌린다.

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
- API mode: `manual`; GET·POST 작업은 업무 모듈에서 직접 가져온다.
- Start entry file: `frontend-web/apps/web/src/start.ts`
- Test roots: `frontend-web/apps/web/tests`, `frontend-web/apps/showcase/tests`
- Framework output: `frontend-web/apps/web/src/routeTree.gen.ts`, `frontend-web/apps/showcase/src/routeTree.gen.ts`
- Runtime language policy: typescript
- Runtime file extensions allowed: `.ts`, `.tsx`

### 2. Enabled Rule Presets
- `tanstack-start-rule-preset` only. 이 아이는 `react-common-rule-preset`(Base v1.1, `RC-00`–`RC-29`)의 유일한 자식이며 Base를 부모로 함께 선택하지 않는다.
- Effective contract: 40 IDs = 자동 1 + 부분 37 + 수동 2(`RC-13`, `RC-29`), checklist 39개. TanStack Start Extension v1.0(`TS-01`–`TS-10`).
- `tanstack-start-frontend-rule-preset`은 2026-12-12에 대체된 Legacy pack이며 활성 선택지가 아니다.

### 3. Route / Loader / State Structure

- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 `await Api.loadData(...)`로만 preload하고 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). `(context, LIST_TASKS, { query })`처럼 작업을 직접 넘긴다. loader와 뷰가 같은 조회 대상과 정규화된 키를 공유한다. 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- 병렬 preload는 `Promise.all`에 facade 호출을 인라인하지 않는다. loader-local async 함수 두 개가 각각 직접 `await Api.loadData(...)`하고 `Promise<void>`를 반환한 뒤 둘을 await한다(`TS-03`).
- `-view.tsx`는 `./index`를 import하지 않는다. 모든 컴포넌트 본문은 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 7개 마커를 **항상** 두고, 빈 섹션도 남긴다. 마커는 번호·철자·순서가 정확해야 하며 8~10은 없다(`RC-04`).
- SSR/브라우저 API transport 분기는 `src/api/transport.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- 단일 프로필: 양 앱의 앱·라우트 루트, `packages/ui`의 공통 컴포넌트·스타일·form, Showcase 전용 컴포넌트·form을 모두 스캔한다. 별도 프로필이나 Core-only 결과는 인정하지 않는다. `ui-quality`·`ui-test`, 두 앱 각각의 quality·test·compiler-check 및 단일 프로필 `rule_gate --all --fail-on-warn`을 통과해야 한다. 두 앱과 공유 루트의 스캔 파일/건수 및 39개 RC/TS 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 루트 누락이나 `--changed`의 `not_run`은 PASS가 아니다.
- SSR 기본 true(생략); `_protected` 및 인증 페이지는 `ssr: false` 금지. 브라우저 전용 rich widget에만 명시적으로 허용하고 `pendingComponent`를 둔다. 페이지 3파일 예외가 아니다.
- Root entry file: `frontend-web/apps/web/src/routes/__root.tsx`
- Approved server route roots: `frontend-web/apps/web/src/routes/api/**`

### 4. State / Component Model
- Server state: TanStack Query. `QueryClient`는 router/request 단위로 생성하며 module singleton을 두지 않는다. `QueryCache`와 `MutationCache`의 직접 `onError`가 `extractApiError`로 `{code,message,requestId}`를 읽어 취소를 뺀 모든 오류를 중앙 알람으로 알린다. `inlineError: true`인 호출은 통신 실패까지 화면이 표시하며 frontmatter의 `tanstack_start_inline_error_operations`에 적은 파일과 작업에서만 쓴다. `Api.loadData`의 오류는 라우트 오류 화면이 표시한다. 한 오류를 두 곳에서 알리지 않으며 서버 문구를 바꾸지 않는다. 작업별 표시 자리는 [V2-033 §4](spec/1-plan/v2-033.html#alarm)가 소유한다.
- Applied URL state: TanStack Router `validateSearch` (Zod 4, jitless).
- Submitted forms: `@myweb/ui/form`의 단일 `useAppForm` factory를 공유한다. `createFormHookContexts`는 `form/formContexts.ts`에서, `createFormHook`은 `form/useAppForm.ts`에서 한 번씩만 부른다. Showcase는 같은 factory를 `extendForm`으로 한 번 확장한다. 제출 경계는 `schema.parse()` 결과를 그대로 보낸다. 첫 무효 필드 포커스와 한글 IME `229` 가드를 유지한다.
- Query는 서버 결과, Form은 편집 초안을 소유한다. `AppField`로 이름을 연결한 입력이 변경과 blur를 처리한다. 화면별 구독·단순 setter·복제 저장소·프록시를 만들지 않는다. 구독은 편집기 또는 행에 한정하며 전체 목록에 값을 전파하지 않는다.
- Local UI state: 스칼라는 `useState`, 중첩·목록·dialog/expansion 상태는 `useImmer`. 화면을 넘는 클라이언트 상태만 Zustand `createStore` + Provider로 SSR 요청마다 격리한다(`TS-05`). Valtio `useEasyObjRef`/`useEasyListRef`/`bind`는 2026-12-12에 제거됐다.
- Shared component priority: `frontend-web/packages/ui/src/components/`의 공통 UI를 두 앱에서 `@myweb/ui/<Name>`으로 소비한다. Showcase 전용 컴포넌트는 `frontend-web/apps/showcase/src/components/`에, raw form control은 `frontend-web/apps/showcase/src/components/controls/`에 둔다.
- Approved form/control roots: `frontend-web/packages/ui/src/components`, `frontend-web/packages/ui/src/form`, `frontend-web/apps/showcase/src/components/controls`, `frontend-web/apps/showcase/src/lib/form`

### 5. API / BFF / Auth Contracts
- 수동 등록 순서: [수동 확장 순서](spec/2-tech/dev-guide.html#add-page)
- Approved public facade: `frontend-web/apps/web/src/api/index.ts`의 `Api.loadData`(loader 전용) / `Api.useGet` / `Api.usePost` **3개 메서드만**. 동결한 업무 상수를 직접 가져와 비공개 `OPERATION_POLICIES`에서 객체 동일성과 HTTP 방식을 확인한다. router client는 facade가 실제 실행 시점에 주입하며 호출자가 client·queryFn·queryKey를 바꾸지 못한다.
- 수기 계약은 작업마다 메서드·경로를 상수로 직접 쓰고 인자에 `path`·`query`·`body`를 드러낸다. `Api`는 등록된 조합만 허용하며 고정 BFF, 요청별 캐시·인증, 오류, 생성 재시도의 동일 키를 맡는다. 임의 URL·메서드·헤더·client·queryFn·queryKey 재정의, 직접 `fetch`와 별도 전송 계층을 금지한다. 응답은 검증 전 `unknown`이다. 읽기 전용 키를 포함해 소비할 값을 검사한 결과에서 타입을 추론한다. 입력과 응답의 의미가 같은 검사만 공유하며 단언·`any`로 대신하지 않는다.
- Public HTTP contract: 업무 operation은 `GET`/`POST`만. 갱신은 `/{id}/update`, 삭제는 bodyless `/{id}/delete` POST다. `PUT`/`PATCH`/`DELETE` 업무 operation은 0개이며, BFF는 허용 목록 밖 메서드를 upstream 호출 없이 405로 거절한다.
- Error contract: backend `{status:false, code, message, requestId}`를 정본으로 두고 BFF는 승인된 code·message·requestId만 새 응답으로 투영한다(private, no-store). 비JSON·비정상·리디렉션·사설 진단은 원문을 버리고 공통 `BFF_<status>`로 대체한다. 공개 API 응답을 본문까지 10초 안에 받지 못하면 504 `BFF_504`이며, 연결 실패와 성공 응답의 본문 중단·깨진 JSON은 502다. 오류 응답은 본문이 깨져도 원래 상태를 유지한다. raw 500 본문(`PRIVATE_FIXTURE_BODY`)은 절대 노출하지 않는다.

- Approved API/BFF paths: frontend-web/apps/web/src/routes/api/bff.$.ts, frontend-web/apps/web/src/api/index.ts, frontend-web/apps/web/src/api/transport.ts, frontend-web/apps/web/src/lib/api/client.ts, frontend-web/apps/web/src/lib/api/requestTarget.ts, frontend-web/apps/web/src/server/bffRoutes.server.ts, frontend-web/apps/web/src/server/bffError.server.ts, frontend-web/apps/web/src/server/bffTransport.server.ts, frontend-web/apps/web/src/server/sessionAuth.server.ts, frontend-web/apps/web/src/server/originPolicy.server.ts
- Approved server-boundary paths: frontend-web/apps/web/src/api/transport.ts, frontend-web/apps/web/src/lib/theme.ts, frontend-web/apps/showcase/src/lib/theme.ts
- Auth mode: bff-session (`__Host-sid` references the private BFF session store)
- Public origin for CSRF middleware (`PUBLIC_ORIGIN`): local `http://127.0.0.1:4100`, local TLS QA `https://web.localhost:4443`, production `https://hwiserver.duckdns.org`
- Fixed backend origin (`BACKEND_ORIGIN`): local `http://127.0.0.1:4101`, production `http://127.0.0.1:4001`
- Internal BFF session store origin (`BFF_SESSION_STORE_ORIGIN`): local `http://127.0.0.1:4102`, production `http://127.0.0.1:4002` (loopback-only private listener)
- Separate showcase origin (`SHOWCASE_ORIGIN`): 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 두 앱 각각 `createServerFn` 0개(deny-by-default, 같은 origin도 예외 없음). CSRF 등록은 함수 노출 허가가 아니다.
- **Hop Signature v1 Contract (shared FE/BE vectors in `docs/contracts/hop-signature-v1-vectors.json`):**
  - Headers: `X-Request-Id` (canonical lowercase UUIDv4; preserved as-is by `Middleware.py`), `X-MyWeb-Client-Ip`, `X-MyWeb-Hop-Kid`, `X-MyWeb-Hop-Ts`, `X-MyWeb-Hop-Nonce`, `X-MyWeb-Hop-Sig`
  - Canonical string (UTF-8): `v1\n{aud}\n{method}\n{pathWithQuery}\n{clientIp}\n{requestId}\n{tsUnixSec}\n{nonceHex}`
  - Fields: `aud` = `"public-api"` (4101/4001) or `"bff-session"` (4102/4002); `method` = uppercase `GET` 또는 `POST`만; `pathWithQuery` = raw percent-encoded path sent upstream + (`?` + raw query, or empty if no query); `clientIp` = canonical IPv4 dotted-quad or RFC 5952 canonical IPv6 (`::ffff:a.b.c.d` unwrapped to IPv4 `a.b.c.d`); `requestId` = lowercase UUIDv4 matching `X-Request-Id`; `tsUnixSec` UTC integer seconds (±30s skew); `nonceHex` 16-byte CSPRNG lowercase hex (32 chars, PostgreSQL `T_HOP_NONCE` PK `(KID, NONCE)` TTL 90s one-time); `Sig` = unpadded base64url(HMAC-SHA256(keyBytes, canonicalUtf8)).
  - Keys env: `MYWEB_INTERNAL_HOP_KID`, `MYWEB_INTERNAL_HOP_KEYS_JSON` (`{"<kid>":"<unpadded-base64url-secret>"}` decoded to ≥32 raw bytes; single-key fallback `MYWEB_INTERNAL_HOP_SECRET` also unpadded base64url → raw bytes), `MYWEB_TRUST_LOOPBACK_PROXY` (`1` when fronted by the trusted loopback nginx in production; unset/`0` in direct-loopback tests).
  - Trusted proxy & spoofed header precedence: nginx strips all incoming external `X-MyWeb-*` headers at the edge (tested explicit reserved-header list or inbound allowlist; no wildcard proxy_set_header assumption). BFF derives `clientIp` from trusted loopback nginx `X-Real-IP` (or rightmost trusted proxy `X-Forwarded-For`, else peer IP) and canonicalizes it. Backend: if **any** `X-MyWeb-*` header (including standalone `X-MyWeb-Client-Ip` without `X-MyWeb-Hop-*`) is present, strictly require full Hop Signature v1 verification (loopback peer + HMAC + skew + nonce; reject incomplete/invalid with `403`); if no `X-MyWeb-*` header is present on public API (App traffic), trust `X-Real-IP`/XFF **only** when peer is loopback nginx (`127.0.0.1`/`::1`), else use raw peer IP. Private session port (`4102`/`4002`) **always requires** valid `aud="bff-session"` Hop Signature v1.
- Session AEAD encryption env (separated from JWT signing key): `MYWEB_SESSION_AEAD_KID`, `MYWEB_SESSION_AEAD_KEY`
- Runtime state store key/tag env (PostgreSQL 17 single store): `MYWEB_STATE_TAG_SECRET` (HMAC key for hashing raw IP/user identifiers into `T_RATE_LIMIT.BUCKET_ID` and `T_BFF_SESSION` tags; Redis/Valkey removed 2026-12-08).
- Approved logger paths: `frontend-web/apps/web/src/server/logger.server.ts`
- Public routes & redirect allowlist modules: `frontend-web/apps/web/src/server/bffRoutes.server.ts` (작업 상수에서 도출), `frontend-web/apps/web/src/server/originPolicy.server.ts` (Origin·원본 요청 대상)

### 6. Styling / Design System / Comments
- Styling baseline: Tailwind v4 utilities only, **`rem` 단위만** 사용하고 숫자 `px`는 1–2px hairline border/outline/ring, 허용된 shadow 위치 오프셋, DPR canvas geometry로 한정한다. `@theme` breakpoints는 768px / 1280px / 1468px이며, 인라인 스타일·런타임 SVG·data URI는 0개다. 공통 셸 헤더는 최소 `4rem`이며 좁은 폭에서 내용에 맞춰 줄바꿈된다. 320 / 768 / 1280 / 1468 CSS px 너비에서 검수한다.
- Visual direction & theme (User Confirmed 2026-12-07): Tailwind v4 `app.css`의 배경·표면·본문·경계·포커스 semantic tokens로 모던 클린 대시보드의 두 테마를 그린다. 공통 셸 `ThemeToggle`에서 자동(OS)·라이트·다크를 키보드로 선택한다. 라이트·다크만 `<html data-theme>`와 비인증 host-only 선호 쿠키 `mw-theme`에 기록한다(`Path=/; SameSite=Lax; Max-Age=31536000`, `Domain` 없음, HTTPS에서는 `Secure`). 자동을 선택하면 이미 자동이어도 `data-theme`을 제거하고 같은 호스트·경로·플래그로 쿠키를 즉시 만료시킨다(`Max-Age=0`). 자동 자체는 저장하지 않는다. 각 호스트가 별도 저장한다. mw-theme은 인증·DB·localStorage 정본이 아니다. 브라우저가 같은 호스트 BFF에 쿠키를 실을 수 있지만 BFF는 이를 Backend/내부 세션으로 재전달하지 않는다. SSR은 매 요청 쿠키를 검증해 첫 HTML과 hydration 초기 상태에 같은 값만 사용하고 HTML은 `Cache-Control: private, no-store`. 미설정·잘못된 값은 속성을 생략해 외부 CSS `prefers-color-scheme`(미지원 기본 light)이 첫 페인트부터 고른다. JS 차단 시에도 같은 색이며, 유효 쿠키가 없으면 자동 버튼이 첫 HTML부터 눌림(`aria-pressed="true"`) 상태다. mount 후 테마 교정·인라인 부트스트랩·`style=`·CSP `'unsafe-inline'` 금지. Start hydration 스크립트는 응답마다 새 CSP nonce와 일치한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출하고, 같은 분기에서 `../server/theme.server`로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 정적·동적 import 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이고 `bffTransport.server` 등 다른 모듈·재수출·우회 import는 0건이다.
- Global CSS entrypoint: 두 앱 각각 `src/routes/__root.tsx`에서 자기 `src/styles/app.css?url`만 import하고, `styles/app.css`는 `@source "../../../../packages/ui/src/form";`로 공유 form 어댑터를 스캔한다. 공통 토큰·기본 룰의 빌드타임 원본은 `frontend-web/packages/ui/src/styles/base.css`; Showcase의 히어로·툴팁 토큰은 Showcase 진입점에만 둔다. CSS 산출물과 런타임 상태·배포는 호스트별로 분리한다.
- File header required: yes (default author: `LSH`)
- JSDoc policy: 명사형 종결 `@description` / `@param` / `@returns` / `@throws`(없으면 `없음`)를 runtime 함수·컴포넌트·effect에 붙인다.
- Component marker policy: 모든 컴포넌트는 7개 섹션 마커를 본문에 직접 두며, 예외는 `React Common Rule Exceptions`의 승인된 예외만 인정한다.
- `/` entry UX (User Confirmed 2026-12-07): `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다.

### 7. Gates / Evidence
- Shared UI quality: `pnpm -C frontend-web --filter @myweb/ui run quality` (Biome `--error-on-warnings`, 타입 인식 ESLint, TS 7)와 `pnpm -C frontend-web --filter @myweb/ui run test`.
- Format/Lint: `biome check . --error-on-warnings`(상대 import의 파일 확장자 필수) + `eslint src tests --max-warnings 0` (`eslint-plugin-react-hooks` 7.x + `@tanstack/eslint-plugin-query` + `@tanstack/eslint-plugin-router`)
- Typecheck: `tsgo --noEmit` (TS 7.0.2); 수기 API 경계와 소비자 회귀 시험은 별도 필수다.
- Compiler build gate: 원본 Core 8뷰·Showcase 9뷰와 소비자가 명시적으로 추가한 페이지 전체를 대상으로 승인 목록·실제 파일·성공한 뷰의 식별자가 정확히 일치해야 한다. 클라이언트 번들에 도달한 `packages/ui/src/{components,form}` 및 `apps/showcase/src/lib/form` 어댑터의 성공도 1:1 확인한다. 계측은 `frontend-web/tools/compilerTelemetry.ts` 하나가 맡고, Showcase 폼 어댑터는 폴더의 모든 파일이 도달해야 한다. 빈 도달 집합, 중복, `CompileError`, 예상 밖 bailout은 실패다.
- UI artifact gate: LIVE·로컬 빌드의 CSS 및 체크아웃 밖 단독 Nitro 기동/SSR·CSS 응답을 검사한다. `rem` 사용과 금지 px 값은 선언 문맥으로 판정한다. Showcase 물리 제거 후 Core OFF 클린 빌드에서 링크 0개·데모 경로 404·프로덕션 의존 트리 및 산출물의 Showcase/rich 자산 부재, 그리고 `--retired valtio` SBOM 부재를 검증한다.
- Coverage gate: Core `src`, Showcase `src`, 공용 UI `src`는 각자의 시험으로 lines·statements·functions·branches 70 이상이다.
- Route JS gate: 화면마다 처음 받는 JS와 그 정적 import의 gzip 합계는 200,000바이트 이하다. 지연 로드 파일은 따로 기록한다.
- Artifact gate(G-ART): 운영 Nitro 산출물 두 개를 격리 PG17·TLS·Chrome으로 실행한다. 시험 포트 4100·4101·4102·4110·4443이 비어 있어야 하며 운영 포트 4000·4001·4002·4010은 접속하지 않고 수신 소켓이 그대로인지만 확인한다. `a11y` 모드는 WCAG 2.2 A·AA 자동 규칙 위반 0을 요구한다.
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
- Private internal listener root: `backend/internal` (excluded from public ASGI auto-registration and OpenAPI)
- Test root: `backend/tests`
- Generated/ignored paths: `backend/__pycache__`, `backend/logs`, `backend/.venv`

### 2. Enabled Rule Presets
- `fastapi-backend-rule-preset`
- `db-naming-rule-preset`

### 3. Request / Response / Error Contracts
- Layer template: `router / service / query` (비공개 BFF 세션 리스너는 `backend/internal`)
- API version prefix: `/api/v1`
- Request validation helper/schema pattern: 공통 요청 처리와 작업별 검증 → 검증된 일반 `dict`. [적용 대상](#plain-json)과 아래 §4를 따른다.
- Request payload reader/helper names: `readJsonObject`
- 현재 구현: `BE-PLATFORM-010`의 `backend/lib/JsonPayloadRoute.py`. Router는 `readJsonObject` 바로 다음 줄에서 `checkKeys`로 키를 확인하고 `readText` 등으로 타입을 검사한 `dict`만 Service에 넘긴다. 이 이름을 참조했다는 사실만으로 필드 검증을 증명하지 않는다.
- Response schema: 현재 공개 JSON 성공은 `{status:true, message, result, requestId?}`(목록 합계는 `listMetaObj.totalCount`), 실패는 `{status:false, code, message, requestId?, result?}`. `result`는 객체이며 오류에서는 명시된 경우만 허용한다. `204`에는 본문이 없다.
- `requestId`: `backend/lib/Response.py`는 요청 문맥이 있을 때만 값을 넣는다. 신규 표준 JSON API는 서버가 요청 ID를 부여하고 성공·실패 JSON 모두에 필수로 반환한다. 공개 명세 대상이면 OpenAPI에도 필수다. 기존 API에서 필수로 바꾸는 작업은 공개 계약 변경이다.
- Success helper: `successResponse`
- Error helper: `errorResponse` plus `ServiceError`
- SQL style: PostgreSQL 17, `backend/query/*.sql` with `-- name: <key>`, named bind parameters, zero runtime DDL, one Alembic baseline (`0007_task_axis`, `down_revision = None`) plus later forward revisions
- V2-015: [플랫폼 구현 계약](spec/3-api-impl/platform.html)을 적용한다. 원본에는 실험 테이블이 없다. 생성한 소비자에서만 Alembic의 현재 단일 head 뒤에 명부별 revision이 추가된다. 새 명부 결과의 `<entity>List`와 `listMetaObj`, 테이블·SQL 별칭·마이그레이션의 명명과 앱 역할의 실제 권한은 자동 검사와 별도로 대조한다.
- Warning policy: yes

### 4. MyWebTemplate FastAPI 작성·검토 기준 (2026-12-15)

**업무 하나를 위에서 아래로 읽을 수 있어야 한다. 같은 값에는 한 이름을, 같은 판단에는 한 책임자를 둔다.** [새 업무와 명시적 전환 대상](#plain-json)에 적용한다. 공용 `FASTAPI-BE-*`·`DB-NAME-*`의 프로젝트 선택 사항과 수동 판정을 여기서 정한다.

[기존 HTTP 계약](spec/3-api-impl/index.html)과 FastAPI 네이티브 개발 문서 정책을 유지한다. 기존 API의 결함 수정이 공개 키 변경을 허가하지 않는다. 과거 검증 결과를 소급 변경하지 않는다. 공통 처리기가 아직 지원하지 않는 기능은 그 경계를 먼저 구현·검증한다. 개별 Router에 임시 파서를 만들거나 구 규격의 생성물을 그대로 채택하지 않는다.

새 공통 검증 함수를 도입할 때는 같은 변경에서 §3의 `Request payload reader/helper names`에 실제 함수명을 반영하고, 폐기된 이름은 뺀다. `FASTAPI-BE-048`에 따라 정상 호출과 직접 파싱 위반을 대조한다. 검증 함수와 직접 파싱을 섞은 경우는 자동 검출 여부와 무관하게 반려한다.

#### 책임과 읽는 순서

옛 백엔드 규칙(`BE-R-100`, `110`, `210`~`230`, `600`, `700`, `810`, `900`, `1300`~`1330`)에서 한 곳에서 흐름을 읽고 필요한 만큼만 분리하는 원칙을 가져왔다. 웹의 역할 분리와 검증된 값 제출 원칙(`RC-01`, `RC-10`~`13`, `TS-01`, `TS-04`)도 함께 적용한다. 파일 수나 빈 주석 구획을 맞추는 것이 목적이 아니다.

| 위치 | 여기에서 결정한다 | 여기에는 두지 않는다 |
|---|---|---|
| `router` | 메서드·경로, 인증 의존성, 입력·공개 출력 규격, 공통 검증 호출, 서비스 호출, 상태·헤더·쿠키 | 업무 계산, 직접 본문 파싱, SQL, 커밋 |
| `service` | 업무 조건·소유권, 변경할 값, 실행 순서, 트랜잭션, 공개할 결과 | HTTP 객체·헤더, 구조 재검사, 응답 래퍼, SQL 본문 |
| `query` | `-- name:` 단위 SQL, 소유자·검색 조건, 정렬·범위, 명시적 바인드 | 문자열 보간, 화면용 개명, 런타임 스키마 탐색 |
| `lib` | 검증·오류·인증·DB 실행·정책 해석처럼 한 곳에서 강제할 공통 동작 | 특정 업무를 대신 판단하는 범용 CRUD 계층 |

- **흐름** (`FASTAPI-BE-001`~`005`, `040`, `049`): 실패 조건은 먼저 반환하거나 예외로 끝낸다. 한 단계가 끝나면 한 줄 띄운다. 중첩 조건식, `and`/`or`에 숨긴 쓰기, 그대로 전달만 하는 래퍼, 불필요한 사본을 금지한다. `build*` 안에서 조회·저장하지 않는다. 실패 순서는 HTTP 계약을 따른다.
- **분리** (`RC-11`): 짧고 안전한 일회성 별칭은 사용처에 쓴다. 두 번 이상 쓰는 값, 복잡한 판단, 타입 좁히기, `await` 전의 스냅샷은 이름을 유지한다. 인라인으로 평가 시점·횟수가 달라지면 옮기지 않는다. 의미 있는 파싱·분기는 같은 파일에 둘 수 있다. 새 공유 추상화는 같은 정책을 실제 세 곳 이상에서 쓰고 역할이 명확할 때만 만든다. 기존 공통 경계를 세 번 복제하라는 뜻이 아니다.
- **명명·설명** (`FASTAPI-BE-006`~`009`, `039`, `RC-05`~`07`, `RC-26`): Python 함수·변수는 `camelCase`, 클래스는 `PascalCase`, 상수는 `UPPER_SNAKE_CASE`. `getTask`, `updateTask`, `canEditTask`, `taskList`, `taskByIdMap`처럼 대상과 역할을 드러낸다. `tmp`, `res`, `:u` 같은 축약과 폐기한 동작을 감추는 이름을 피한다. 런타임 파일에는 파일명·작성자·갱신일·책임, 함수에는 한국어 명사형 설명·갱신일과 제약·실패·부작용·반환 의미 중 하나 이상을 남긴다. 경계의 인자·반환 타입을 명시한다. 테스트는 `test` + `camelCase`로 쓰되 강제된 훅 이름은 유지한다.

#### JSON을 한 번 읽고 검증한 값으로 처리한다

1. **업무 DTO를 만들지 않는다** (`FASTAPI-BE-010`~`012`, `037`, `047`). 요청·검색·수정·응답 운반용 `BaseModel`, `dataclass`, `TypedDict`, 동적 모델을 만들지 않는다. 위치나 이름을 바꿔도 같다. FastAPI 내부 타입, 동작을 가진 인프라 객체, OpenAPI에서 생성한 SDK 타입은 업무 DTO가 아니다.
2. **실제 판단만 작성한다.** [일반 JSON 업무](#plain-json)는 공통 처리기가 한 번 읽은 값에 작업별 허용 키·필수 여부와 필요한 값 검사를 적용한다. 형식·범위·중첩·정규화 규칙은 실제 사용하는 함수에 한 번 둔다. 조회·등록·수정의 허용 범위는 분리한다. 필드 정의표·전송 모델·자체 검증 문법·수기 JSON Schema로 같은 내용을 다시 쓰지 않는다. 기존 명세 소비 계약은 별도로 유지하고 문서에만 규칙을 덧붙이지 않는다.
3. **검증한 값이 실제로 흘러야 한다.** 웹은 Zod 파싱 결과를 제출하고 서버는 이를 신뢰하지 않고 독립 검증한다. 공통 처리기가 본문 필수·선택·금지, 크기·매체형, 디코딩, 미등록 키와 타입을 검사한다. URL 문자열 해석과 JSON 검증을 구분한다. 숫자 자리에 `true`, 숫자 문자열, 비유한 수는 거절한다. 검증한 일반 `dict` 대신 원문을 넘기거나 모델로 왕복하지 않는다. Service는 권한·저장 상태·업무 제약을 판단한다.
4. **생략은 값이 아니다.** 필수값은 `payload["taskNm"]`, 부분 수정은 `"taskAmt" in payload`처럼 존재 여부로 판단한다. 생략·`null`·`""`의 효과를 작업별로 정하고 유효한 `0`·`false`를 `or` 기본값으로 덮지 않는다. 공백 제거 전후 길이와 상태값 보정처럼 구조 검사와 다른 조건은 적용 순서까지 명시한다.
5. **출력도 검증한다.** 공개할 열을 SQL에서 명시하고 결과 키와 값이 해당 작업의 공개 범위를 만족하는지 확인한다. 미등록 결과·필수값 누락을 조용히 버리지 않는다. 쓰기는 재생 결과를 포함한 출력 검증을 모두 통과한 뒤에만 커밋한다. 위반 시 안전한 500과 관련 쓰기·원장 롤백을 검증한다.

#### 같은 값은 SQL부터 폼과 저장까지 같은 키로 쓴다

`FASTAPI-BE-015`, `018`~`020`, `038`, `046` 및 `DB-NAME-005`·`006` 적용. 이 프로젝트에서 `019`의 대문자 규칙은 SQL 키워드·함수·객체명·테이블 별칭에 적용한다. **반환 열 별칭에는 `DB-NAME-005`가 우선**한다. 원본 컬럼을 한 번만 `camelCase`로 바꾸고 PostgreSQL에서는 큰따옴표로 감싼다. 약어와 업무 접두사도 유지한다. SQL은 절마다 줄을 나누고 두 번째 열부터 쉼표를 앞에 둔다. 다음은 현재 적용하는 기준이다.

| SQL 조회 | 서비스·JSON·웹에서 쓰는 키(공개 명세·SDK가 있으면 동일) | 저장·조건 | 금지 예 |
|---|---|---|---|
| `TASK_NM AS "taskNm"` | `taskNm` (화면 라벨은 ‘제목’) | `TASK_NM = :taskNm` | `title`, `:title` |
| `TASK_ID AS "taskId"` | `taskId` (상세·수정·삭제 경로 포함) | `WHERE TASK_ID = :taskId` | `id → dataId → :id` |
| `TASK_ST AS "taskSt"` | `taskSt` (목록 필터 포함) | `TASK_ST = :taskSt` | `status`로 바꿔 전송 |
| `TASK_AMT AS "taskAmt"` | `taskAmt` (편집·JSON 모두 10진수 문자열, 저장은 `Decimal`) | `TASK_AMT = :taskAmt` | `amount` |
| `INSERT_DT AS "insertDt"` | `insertDt` (읽기 전용) | 클라이언트 수정 불가 | `createdAt` |
| `EMAIL_TXT AS "emailTxt"` | `emailTxt` (가입·프로필) | `EMAIL_TXT = :emailTxt` | 제출할 때 `email`로 교체 |

- **금지:** `row.get("title", row.get("taskNm"))`, 응답 직전 일괄 키 변환, 웹 제출 직전 매퍼, 기존 키와 새 키 동시 허용. 내부 계약이 깨졌을 때 빈 문자열·빈 목록·가짜 성공으로 감추지 않는다.
- **구분:** 표시 라벨·형식과 저장 필드는 다르다. 집계 `SUM(TASK_AMT) AS "taskAmtSum"`는 새 값이다. 조인의 동명 열은 `creatorObj.userNm`·`approverObj.userNm`처럼 역할을 구분한다. 제3자가 고정한 규격만 연동 지점에서 변환하고 원본·방향을 기록한다. 우리 웹과 생성기는 외부 규격이 아니다.
- **범위:** 같은 키여도 입력 전체를 SQL에 넘기거나 조회 행 전체를 반환하지 않는다. 인증에서 얻은 `userId`를 목록·건수·상세·변경·집계에 일관되게 바인딩한다. 생성일·권한·소유자는 본문으로 선택하지 않는다. 새 테이블은 `DB-NAME-003`·`004`의 `TASK_ID`, `TASK_ST`, `INSERT_DT` 등을 사용한다. 이 예시가 기존 테이블 개명이나 새 FK 추가를 허용하지 않는다.

#### 웹과 함께 판정하는 완료 조건

아래는 해당 작업에 적용하는 **수동 차단 기준**이다. 표에서 세 자리 숫자는 `FASTAPI-BE-`의 뒷번호다. 자동 검사 결과와 별도로 규칙 ID, 대상 작업, 판정과 근거를 남긴다. `011`의 직접 파싱 검출만으로 DTO 부재나 실제 검증 경로를, `DB-NAME-005`만으로 웹까지의 이름 일치를 증명할 수 없다. `REVIEW` 후보 자체는 실패가 아니다.

| 대상 | 통과 조건 | 실패 사례 |
|---|---|---|
| 구조·필드 (`011`, `037`, `046`, `DB-NAME-006`, `TS-04`) | 업무 DTO 없이 검증된 사전 전달. 변경 필드마다 실제 조회 → 응답 → 폼 → 제출 → 바인드 → 재조회 추적. `taskAmt: "0"`만 수정하면 나머지 값 유지 | DTO를 다른 폴더로 이동, 검증한 뒤 원문 저장, 전환 후 `title` 단독 또는 `taskNm`과 함께 전송해도 수락 |
| 입력·권한 (`016`, `017`, `042`, `045`, `TS-08`) | 보호 JSON 쓰기의 미인증·잘못된 JSON 입력이 겹칠 때 기존 401·Bearer 우선순위 유지, 인증 후 구조 오류는 마스킹한 422. 본문 금지 삭제는 BFF와 직접 API 각각 정상 빈 요청은 허용하고 `{}`는 저장 전 거절 | 타인 행 수정·삭제, 실패 후 저장값 변경, 본문 파라미터가 없다는 이유만으로 빈 본문 검증 인정 |
| 결과·오류 (`013`, `014`, `031`, `033`, `036`, `RC-20`~`21`) | 공개 출력 검증 후 한 번만 응답 구성. 출력 계약 위반은 안전한 500. 목록은 업무명 `*List`와 `listMetaObj`. 업무 실패는 `ServiceError`로 전달하고 웹은 안전한 서버 문구를 한 번만 표시. 통신 실패·세션 제어와 구분 | DB 장애를 0건으로 반환, 미등록 출력이나 필수값 누락을 정상 처리, 내부 진단 노출 |
| 저장·재시도 (`021`, `022`, `041`) | 정규화한 값을 멱등성 판정과 실제 쓰기에 함께 사용. 관련 쓰기는 한 트랜잭션. 같은 사용자·작업·키·입력 재시도 시 한 번만 저장. 신규 저장 상세는 `RETURNING` 또는 재조회로 확인 | 중간 실패 시 일부만 저장, 이전 입력을 저장 결과로 반환, 같은 키의 다른 입력까지 성공 |
| 목록·상태 (`024`, `032`, `035`, `TS-05`) | 요청 범위 거절과 서버 상한 적용을 구분. 실제 크기로 `LIMIT`·오프셋·메타 일치. 같은 필터·소유자로 조회와 건수를 계산하고 요청·계정별 상태 격리 | 2쪽에 적용 크기 20인데 오프셋 50, 다른 계정의 캐시·목록 노출 |
| 전환·호환 (`028`, `030`, `048`, `TS-10`) | 신규 업무 작성부터 재조회까지 생성 명령 0회. 공개 계약을 바꿀 때는 이전 기준과 실제 HTTP·등록 경로·메서드·BFF·SSR·폼·전 소비자·멱등 응답을 비교하고 승인한 목록 밖 차이 0 | 수기 SDK 복제, 경로·잘못된 요청 검사 누락, 옛 응답 재생·중복 저장 또는 미전환 소비자가 남은 채 완료 판정 |

## 3. Source Of Truth Order

1. Current user instruction.
2. `AGENTS.md` and this profile.
3. `docs/spec/` (5-tab portal; `docs/spec/index.html`).
4. Existing code, tests, logs, browser/API evidence, and archived docs (`archive/v1-next`, `docs_old/`).

Design source policy:

- Figma URL/node-id is first-class when provided. No Figma source exists today; use the 4-screen spec.
- If no prepared design exists, apply the v2 fallback in [4-screen 화면설계](spec/4-screen/index.html) (모던 클린, 자동(OS)·라이트·다크, 명시된 UI 상태); v1은 동작 참고이지 시각 정본이 아니다.
- Visual QA must state whether it compared against a prepared design source or a no-design fallback.

## 4. Workflow Roles

- Plan: primary codebase inventory via host scout route (`research` / `scout-cli`), architecture/contract drafting via `planner`, plan review by main (gaps return to `planner`), user decisions and final acceptance owned by the main task.
- Implement: one implementation writer (`coder` / OMP `task`) per checkout at a time; main task owns scope boundaries, service stop/disable, DB/VCS approvals, live cutover, and handback verification.
- Review: independent read-only `reviewer` performs findings-first review of every implementation handback.
- Full QA: execute approved QA scenarios (`native_screen` and live cutover owned directly by main task via `hwiserver-computer-use` on native `DISPLAY=:0` Chrome + `api` + `db` + `command`).

Shared delegation boundary:

- Follow the host approval boundaries in global instructions. This profile does not add separate CLI/model adapters.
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
| spec-portal-dry-run | `python3 /home/hwi/.omp/agent/skills/hwi-spec-portal/scripts/publish_spec.py --source docs/spec --slug mywebtemplate --dry-run` (status가 `draft`인 동안 `--allow-draft`) |
| column-identity-install | `python3 -m pip install --no-deps --only-binary=:all: --require-hashes --target scripts/cli/column_identity/sql_parser_vendor -r scripts/cli/column_identity/requirements.txt` 후 `npm ci --prefix scripts/cli/column_identity --ignore-scripts --no-audit --no-fund` (독립 검사기 전용) |
| column-identity-self-test | `python3 -B scripts/cli/check_column_identity.py . --self-test` (양쪽 호스팅 작업에서 필수) |
| column-identity-host | `python3 -B /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --column-identity --all --fail-on-warn --json` |
| column-identity-portable | `python3 -B scripts/cli/check_column_identity.py . --all` 또는 `--changed` (호스트도 동일한 두 범위 지원). `--column-identity` 없는 기존 게이트도 함께 유지한다. |
| rule-gate-changed | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn` |
| rule-gate-start-all | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-rule-preset --all --fail-on-warn` |
| rule-gate-backend-all | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn` |
| rule-gate-baseline | `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn` |
| ui-quality | `pnpm -C frontend-web --filter @myweb/ui run quality` |
| ui-test / ui-coverage | `pnpm -C frontend-web --filter @myweb/ui run test` |
| web-quality | `(cd frontend-web/apps/web && pnpm exec biome check . ../../project.ts ../../tools --error-on-warnings) && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit` |
| web-test / web-coverage | `pnpm -C frontend-web --filter @myweb/web exec vitest run --coverage` |
| web-tools-test | `node --test frontend-web/tools/*.test.mjs` |
| web-compiler-check | `pnpm -C frontend-web --filter @myweb/web run compiler:check` |
| showcase-quality | `pnpm -C frontend-web --filter @myweb/showcase exec biome check . --error-on-warnings && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit` |
| showcase-test / showcase-coverage | `pnpm -C frontend-web --filter @myweb/showcase exec vitest run --coverage` |
| showcase-compiler-check | `pnpm -C frontend-web --filter @myweb/showcase run compiler:check` |
| ui-artifact-css | `python3 -B scripts/cli/check_ui_artifact.py css NITRO_DIR --app web\|showcase` |
| ui-artifact-ssr / consumer OFF | `python3 -B scripts/cli/check_ui_artifact.py ssr NITRO_DIR --app web\|showcase --showcase-url URL` (격리 복사본; Core OFF는 `--showcase-url '' --sbom FILE --retired valtio`) |
| route-js-budget | `python3 -B scripts/cli/check_ui_artifact.py budget NITRO_DIR --app web\|showcase` |
| artifact-test | 격리 사본에서 두 앱 `build:prod`, PG17 초기화·시드 뒤 `pnpm -C frontend-web --filter @myweb/web run artifact:test -- headers isolation trust dashboard ime adapters a11y showcase` (호스팅 작업 `artifact`와 같은 명령) |
| manual-api | `python3 -B scripts/cli/check_manual_api.py .` |
| app-deps | `pnpm -C frontend-app exec expo install --check` |
| app-quality | `pnpm -C frontend-app run lint && pnpm -C frontend-app run typecheck` (Biome + ESLint + `tsc`. 서식 수정은 `pnpm -C frontend-app exec biome check --write .`) |
| app-test / app-coverage | `pnpm -C frontend-app test` (네 지표 70 미만이면 실패) |
| app-export | `MYWEB_APP_TARGET=local pnpm -C frontend-app exec expo export --platform all --clear --output-dir dist/local && MYWEB_APP_TARGET=live pnpm -C frontend-app exec expo export --platform all --clear --output-dir dist/live` (3플랫폼 번들. 네이티브 실기기 증거 아님. `live`는 주소 확인용이며 배포가 아님) |
| app-bundle-budget | `python3 -B scripts/cli/check_app_bundle.py frontend-app/dist/local frontend-app/dist/live` |
| backend-test-safe | `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest` |
| backend-test-db | `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest` (explicit DB-mutation approval required) |

GitHub-hosted `ubuntu-latest`는 호스트 전용 `~/.omp/agent/skills`를 포함하지 않는다. CI/runner의 공용 HWI 검사는 `hwi-rule-gate`만 수행하며, 그 환경에서 `hwi-rule-gate`는 `not_applicable_hosted_runner`이고 PASS가 아니다. hwiServer 로컬 구현·리뷰·전체 QA 또는 `HWI_REQUIRE_HOST_HARNESS=1`이 설정된 러너의 `hwi-rule-gate` 검사가 정본 차단 게이트다. 해당 러너에서는 `rule_gate.py`가 없으면 검사가 실패한다.

## 7. Approval Policy

Require explicit user approval before:

- changing long-lived module contracts after plan approval;
- changing profile policy;
- creating or widening rule exceptions;
- expanding the `frontend-app/**` feature scope;
- running major dependency upgrades outside the approved v2 units;
- running destructive or user-data-changing browser QA;
- production operations, live service cutover, or DB mutation;
- commit, branch, stash, revert, or push (including pushing `archive/v1-next` to remote).

## 8. Evidence Policy

- PASS: expected behavior observed with named evidence.
- FAIL: product behavior diverges from module/unit/QA scenario.
- BLOCKED: environment, credentials, fixture, dependency, or tooling prevents a product verdict.
- NOT_RUN: a required smoke without evidence blocks unit completion; full-run-only rows block final QA, not the preceding smoke.
- Portal dry-run verification and completion reports are planning evidence. They are not QA execution evidence.
- Unit completion requires a smoke execution matrix with every required row marked PASS, FAIL, or BLOCKED.

Evidence roots:

- QA 기준: `docs/spec/1-plan/qa-prove.html`
- Spec portal: `docs/spec/`
- Raw runtime output: `output/`, `logs/`; historical output: `codex-state/`

## 9. Document Paths

- Project index: `docs/spec/index.html`
- Profile: `docs/hwi-work-profile.md`
- Framework decision: `docs/spec/2-tech/decisions.html`
- Frontend web · Backend · App specs: `docs/spec/`
- QA 기준: `docs/spec/1-plan/qa-prove.html`
- Spec portal: `docs/spec/`

## 10. Exceptions / Open Profile Questions

- Legacy Next.js v1 (`fcbccb0`) is archived at local annotated git tag `archive/v1-next` (remote push requires explicit VCS approval) and excluded from active v2 rewrite scope.
- Rule-gate baseline: `tanstack-start-rule-preset` + `fastapi-backend-rule-preset` + `db-naming-rule-preset` 세 preset의 `--all`은 `error=0, warning=0, blocked=0`이어야 한다.
- Web 프로덕션 어댑터는 Nitro다. Vite·Nitro·TanStack Start를 올릴 때는 [어댑터 ADR](spec/2-tech/decisions.html#nitro-adr)의 하드 게이트를 다시 통과해야 한다.

## 11. Rule-Gate Exceptions

These exceptions are narrow profile-owned boundaries. They do not waive the same rule outside the listed paths/evidence.

| Exception ID | Preset | Rule ID | Path Glob | Evidence Pattern | Reason | Owner | Review Date | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `MYWEB-BE-AUTH-001` | `fastapi-backend-rule-preset` | `FASTAPI-BE-045` | `backend/router/AuthRouter.py,backend/service/AuthService.py,backend/service/BffSessionService.py` | `accessToken,refreshToken` | Backend auth router/service is the token issuance, rotation, and revocation boundary (App JSON auth + internal BFF session issuance). Private internal listener lives under `backend/internal/` outside `backend/router/`. | `hwi` | `2027-06-07` | `active` |

RC/TS 규칙의 승인된 예외만 `## React Common Rule Exceptions` 표에 둔다. 표가 비어 있으면 예외 0건이며, `MYWEB-BE-AUTH-001`은 FastAPI preset 소유이므로 위 표에만 남긴다.

## React Common Rule Exceptions

| Exception ID | Preset | Rule ID | Check ID | Scope | Owner | Reason | Expiry | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

## 12. Decision Records

확정된 기술 결정과 대체 이력은 [버전·어댑터 결정](spec/2-tech/decisions.html)이 소유한다. 이 프로필과 다르면 [정본 순서](#3-source-of-truth-order)에 따라 드리프트로 보고한다.
