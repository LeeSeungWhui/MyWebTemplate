---
schema_version: hwi.qa-scenario/v0
id: QA-BE-PLATFORM-005
unit_id: BE-PLATFORM-005
type: qa_scenario
domain: backend
name: QA Scenario for BE-PLATFORM-005
status: executed
owner: myweb-template
updated_at: 2026-12-08
links:
  - BE-PLATFORM-005
  - BE-PLATFORM
  - COMMON-INDEX
---

# QA Scenario: BE-PLATFORM-005

- 2026-12-12 갱신: 실행 당시 `PASS` 행은 역사 증거로 유지한다. 현행 3-preset rule gate(`tanstack-start-rule-preset`), `biome --error-on-warnings`, Core OFF `--retired valtio` CI 기준은 [QA-FE-WEB-START-004](QA-FE-WEB-START-004.md)(`TC-RCTS-001`, `TC-RCTS-009`)를 따른다.

- Unit: `docs/backend/units/BE-PLATFORM-005_vcs-ci-hwi-sync-and-clean-checkout.md` · Stage 3 / `V2-012`
- [QA master](../ops/qa-master-test-cases.md) · TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test (PostgreSQL 17 단일 스토어; Redis/Valkey 미사용). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-012-AC-01-go-smoke-command | AC-01 | TC-BEASYNC-010 | go-smoke | command | AC-01: 새 클론에서 `validate_project_adapter.py --policy-only`, `qa_case_sync_pst.py .`, `hwi-rule-gate --all --fail-on-warn`이 0/0/0이고, 활성 체크아웃 re-pin 후 `doc_sync_check_pst.py .` 및 `validate_project_adapter.py`가 0/0/0이다. | PASS |
| <a id="ac-02"></a>V2-012-AC-02-go-smoke-command | AC-02 | TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002 | go-smoke | command | AC-02: CI가 Web·Showcase 각각의 프로덕션 build/tsgo 및 manifest·3파일/importProtection 근거, codegen TS 6·Compiler·rule-gate와 BE Python 3.14/3.15·Alembic·PostgreSQL 17 게이트를 모두 검증한다. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. | PASS |
| <a id="ac-03"></a>V2-012-AC-03-go-smoke-command | AC-03 | TC-BEASYNC-010 | go-smoke | command | AC-03: 새 임시 클론 + 빈 테스트 PG 17(`mywebtemplate_test`) 환경에서 frozen install → `alembic upgrade head` → `/readyz` → 로그인 → 목록 조회가 skip 0으로 재현된다. | PASS |
| <a id="ac-04"></a>V2-012-AC-04-go-smoke-command | AC-04 | TC-BEASYNC-010 | go-smoke | command | AC-04: `git ls-files` 감사 결과 시크릿/실설정(`frontend-web/config_prod.ini`, `backend/config.ini`, `.env*`) 추적 0건 및 `.git/info/exclude` 제거 후 의도치 않은 비추적 파일 0건이다. 이 클린 클론/추적 감사는 유지한다. V2-013은 별도로 스테이징 전 deploy/** 작업 트리 내용까지 직접 검사하며 두 증거는 서로 대체하지 않는다. | PASS |
| BE-PLATFORM-005-PROVE-1 | 위 AC 전체 | TC-BEASYNC-010, TC-ROUTE-001, TC-ROUTE-002 | full-run | command | 새 클론 + 빈 `mywebtemplate_test` (PostgreSQL 17) + frozen install + 전 게이트 0/0/0 + 시크릿 추적 0건 재현 증거. | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEASYNC-010 | P0 | MANUAL/PY | command | 별도 깨끗한 clone, 승인된 빈 테스트 PG 17 | Quickstart frozen install→Alembic→ready/login/list, FE 두 앱 build 및 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check), 단일 프로필 rule_gate --all --fail-on-warn(양쪽 파일 포함)·BE Py3.14/3.15 CI·PG skip 0, policy-only/qa-sync를 확인한다. V2-012의 git 추적 시크릿·의도치 않은 파일(파일명 감사; V2-013의 작업 트리 내용 검사와 별개)과 활성 체크아웃 re-pin 뒤 doc-sync/adapter를 검사한다. | 새 clone 재현, 0 tracked 실제 설정/비밀, 0/0 정책·QA·rule-gate 및 활성 snapshot 일치. | clone/CI 로그·파일명만 감사·freshness |
| TC-ROUTE-001 | P0 | VT/MANUAL | command | 해당 단계에 존재하는 앱의 route manifest와 Unit code_paths | 두 인벤토리를 대조해 페이지별 index.tsx/-loader.ts/-view.tsx, 단일 Route export, 래퍼 props/훅 많은 뷰만 형제 route ID, 빈 섹션 생략 가능·최소 1개 마커의 정확한 한글 라벨/번호·오름차순/유일성·역방향 import 금지, Easy snapshot/ref/Obj·List 별칭을 소스/AST로 점검한다. | / 포함 누락·플랫 페이지·실수로 등록된 헬퍼·순환·잘못된 ID/라벨/명명 0; infra와 -helpers만 제외. V2-010까지 그 시점 Core 페이지만, V2-011부터 Core 8페이지·Showcase 9페이지(각 / 포함)의 분모/결과가 있어야 한다. | 앱별 URL→3경로·ID/라벨/명명 원장(036은 선언된 alias 이름 자동 검사, 실제 alias 존재/사용은 수동·AST 대조)·단일 프로필 양쪽 스캔 |
| TC-ROUTE-002 | P0 | VT/MANUAL | command | 해당 Unit의 Vite build·클라이언트 그래프·국소 import fixture: Core nonce V2-002부터, Core 테마 V2-009부터, 두 앱 대조 V2-011부터 | 원격 loader SDK *Options()/await ensureQueryData/Promise<void>, 정적 무조회, API transport는 Core src/lib/api/client.ts의 createIsomorphicFn만 허용한다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. | 정상 build 성공, importProtection behavior:error·서버 전용 client 패턴 2개·server-only 적용, loader/view 역방향·서버 import는 실패. 두 요청에서 헤더와 첫 스크립트 nonce 일치·요청 간 값 다름·router 사후 변경 0. 동일 origin 포함 server function 허용 0개·테마 RPC 0건, 교차 origin 변경 요청 거부·Showcase 백엔드 egress 0. 도입 전 항목은 해당 Unit에서 별도 검증하며 앞 단계 PASS로 대신하지 않는다. | 앱/시점별 build·허용 import 실목록/거부 건수·src 경로 인벤토리·fetch AST 0·두 앱 CSRF 미들웨어 등록 위치·각 origin/`createServerFn` 0개·요청 거부 원장·값을 가린 nonce 대조 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && python3 scripts/cli/qa_case_sync_pst.py . && /home/hwi/.hwi/runtimes/hwi-skills/bin/python /home/hwi/.omp/agent/skills/hwi-work-harness/scripts/validate_project_adapter.py . --profile docs/hwi-work-profile.md --policy-only && pnpm -C frontend-web --filter @myweb/web exec biome check . && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run compiler:check && pnpm -C frontend-web --filter @myweb/showcase exec biome check . && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/showcase exec vitest run && pnpm -C frontend-web --filter @myweb/showcase run compiler:check && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn
```

- Go 증거: `output/go-check/be-platform-005/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
