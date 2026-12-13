---
schema_version: hwi.qa-scenario/v0
id: QA-BE-PLATFORM-004
unit_id: BE-PLATFORM-004
type: qa_scenario
domain: backend
name: QA Scenario for BE-PLATFORM-004
status: executed
owner: myweb-template
updated_at: 2026-12-08
links:
  - BE-PLATFORM-004
  - BE-PLATFORM
  - COMMON-INDEX
---

# QA Scenario: BE-PLATFORM-004

- 2026-12-12 갱신: 실행 당시 `PASS` 행은 역사 증거로 유지한다. 공개 GET/POST 전용(`/{id}/update`, bodyless `/{id}/delete`) 및 오류 봉투 정규화의 현행 계약은 [QA-FE-WEB-START-004](QA-FE-WEB-START-004.md)(`TC-RCTS-002`, `TC-RCTS-003`)를 따른다.

- Unit: `docs/backend/units/BE-PLATFORM-004_pydantic-v2-dto-and-openapi-ssot.md` · Stage 2 / `V2-007`
- [QA master](../ops/qa-master-test-cases.md) · TC-BEASYNC-008, TC-BEASYNC-009, TC-ROUTE-002
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test (PostgreSQL 17 단일 스토어; Redis/Valkey 미사용). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-007-AC-01-go-smoke-mixed | AC-01 | TC-BEASYNC-008 | go-smoke | mixed | AC-01: Profile/Dashboard/Auth/Sample/Platform 전 라우터가 Pydantic v2 요청·응답 모델과 `responses=` 정의를 사용한다. | PASS (Go+Check R2; 42 route decorators with response_model/responses) |
| <a id="ac-02"></a>V2-007-AC-02-go-smoke-command | AC-02 | TC-BEASYNC-009 | go-smoke | command | AC-02: `backend/lib/OpenAPI.py`가 제거되고 FastAPI 생성 스키마가 `docs/contracts/api-v1.openapi.json`에 저장된다. | PASS (Go+Check R2; OpenAPI.py/Helpers/Validator removed, 31 paths byte-identical, /servers 4101) |
| <a id="ac-03"></a>V2-007-AC-03-go-smoke-mixed | AC-03 | TC-BEASYNC-008 | go-smoke | mixed | AC-03: 응답 envelope·422 마스킹·비밀번호 reset alias·App JSON 계약 회귀 테스트와 `hwi-rule-gate --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn` 0/0/0이 모두 통과한다. | PASS (Go+Check R2; Starlette envelope, ResponseValidationError masking, StrictBool, BE+DB --all 0/0/0, PG pytest 749/749) |
| <a id="ac-04"></a>V2-007-AC-04-go-smoke-command | AC-04 | TC-BEASYNC-009, TC-ROUTE-002 | go-smoke | command | AC-04: FE `verify-generated` diff 0 및 `apps/web` `tsgo --noEmit` 0 error로 FE 사용처 호환성이 확인된다(G6). | PASS (Go+Check R2; 17 SDK files diff 0, Biome/ESLint 25/25/tsgo/Vitest 13/13/Compiler 0, FE --all 0/0/0) |
| BE-PLATFORM-004-PROVE-1 | 위 AC 전체 | TC-BEASYNC-008, TC-BEASYNC-009, TC-ROUTE-002 | full-run | api | OpenAPI 계약 테스트 + 422 마스킹 + BE+DB rule-gate `--all` 0/0/0 + FE SDK 생성 diff 0 + FE tsgo PASS. (Prove 전 `BE-AUTH-005` 인계 R2 `P2-A`/`P2-B` 해소) | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BEASYNC-008 | P0 | PY | mixed | Pydantic v2 DTO로 전환한 격리 API | Profile/Dashboard/Auth/Sample/Platform 요청·응답·responses, envelope/204, 422 input/ctx·비밀번호 마스킹, rememberMe strict bool, reset aliases·App JSON과 별도 command로 BE+DB --all을 검사한다. | 계약 보존, 422 코드 구분, BE+DB 전체 0/0/0. | API 마스킹 요약·pytest·command gate JSON |
| TC-BEASYNC-009 | P0 | PY/VT | command | 수동 OpenAPI.py 제거 후 격리 FastAPI·PoC 소비자 | app.openapi()와 계약 JSON 비교, verify-generated·tsgo 및 기존 PoC loader에서 생성 Options 사용을 확인한다. | DTO/OpenAPI가 단일 정본, diff·타입 오류 0, 소비자 호환. | 스키마 diff·codegen·tsgo |
| TC-ROUTE-002 | P0 | VT/MANUAL | command | 해당 Unit의 Vite build·클라이언트 그래프·국소 import fixture: Core nonce V2-002부터, Core 테마 V2-009부터, 두 앱 대조 V2-011부터 | 원격 loader SDK *Options()/await ensureQueryData/Promise<void>, 정적 무조회, API transport는 Core src/lib/api/client.ts의 createIsomorphicFn만 허용한다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. | 정상 build 성공, importProtection behavior:error·서버 전용 client 패턴 2개·server-only 적용, loader/view 역방향·서버 import는 실패. 두 요청에서 헤더와 첫 스크립트 nonce 일치·요청 간 값 다름·router 사후 변경 0. 동일 origin 포함 server function 허용 0개·테마 RPC 0건, 교차 origin 변경 요청 거부·Showcase 백엔드 egress 0. 도입 전 항목은 해당 Unit에서 별도 검증하며 앞 단계 PASS로 대신하지 않는다. | 앱/시점별 build·허용 import 실목록/거부 건수·src 경로 인벤토리·fetch AST 0·두 앱 CSRF 미들웨어 등록 위치·각 origin/`createServerFn` 0개·요청 거부 원장·값을 가린 nonce 대조 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_openapi_contract.py tests/test_response.py tests/test_dashboard_profile_hardening.py && cd .. && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn && pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit
```

- Go 증거: `output/go-check/be-platform-004/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
