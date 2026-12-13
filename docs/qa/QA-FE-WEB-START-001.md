---
schema_version: hwi.qa-scenario/v0
id: QA-FE-WEB-START-001
unit_id: FE-WEB-START-001
type: qa_scenario
domain: frontend-web
name: QA Scenario for FE-WEB-START-001
status: executed
owner: myweb-template
updated_at: 2026-12-08
links:
  - FE-WEB-START-001
  - FE-WEB-START
  - COMMON-INDEX
---

# QA Scenario: FE-WEB-START-001

- 2026-12-12 supersede: 실행 당시 기록(Easy/px/구 preset 계약)은 역사 증거로 유지한다. 현행 계약은 `tanstack-start-rule-preset`, `Api.loadData`, 7섹션 마커 필수, `rem` 전용이며 [QA-FE-WEB-START-004](QA-FE-WEB-START-004.md)(`TC-RCTS-*`)가 후속 정본이다.

- Unit: `docs/frontend-web/units/FE-WEB-START-001_start-workspace-and-codegen-isolation.md` · Stage 1 / `V2-001`
- [QA master](../ops/qa-master-test-cases.md) · TC-START-001, TC-START-002, TC-ROUTE-001, TC-ROUTE-002
- 대상: Core 4100, API 4101, BACKEND_CONFIG=config.test.ini / mywebtemplate_test; 4000/4001/3000 미바인드. Stage 1은 Redis 설치를 요구하지 않는다. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-001-AC-01-go-smoke-command | AC-01 | TC-START-001 | go-smoke | command | AC-01: `frontend-web/`에서 구 Next.js·`@react-pdf-viewer`·`pdfjs-dist@3.x`가 완전히 제거되고 pnpm workspace frozen install이 성공하며, install/build 후 `git ls-files --others --exclude-standard -- frontend-web`에서 의존성/빌드 산출물이 0건이고 `doc_sync_check_pst.py`/`validate_project_adapter.py`가 `IsADirectoryError` 없이 실행된다. | PASS |
| <a id="ac-02"></a>V2-001-AC-02-go-smoke-command | AC-02 | TC-START-001 | go-smoke | command | AC-02: `apps/web`의 `tsgo --version`(7.0.2)과 `api-codegen`의 `tsc --version`(6.0.3)이 격리 동작하며 `tsgo --noEmit`이 0 error로 통과한다. | PASS |
| <a id="ac-03"></a>V2-001-AC-03-go-smoke-command | AC-03 | TC-START-002 | go-smoke | command | AC-03: `BACKEND_CONFIG=config.test.ini` + `attachOpenAPI(app, getConfig())`로 추출한 `docs/contracts/api-v1.openapi.json`이 `components.schemas >= 50` 및 `/api/v1/auth/login`·`/api/v1/dashboard` POST `requestBody`를 포함하며, `verify-generated` 2회 실행 diff 0 및 계약 변경 fixture 실패를 통과한다(G6). | PASS |
| <a id="ac-04"></a>V2-001-AC-04-go-smoke-command | AC-04 | TC-START-001 | go-smoke | command | AC-04: `biome check .`, `eslint src tests --max-warnings 0`, `hwi-rule-gate --preset tanstack-start-frontend-rule-preset --all --fail-on-warn`이 모두 0 error / 0 warning으로 통과한다. | PASS |
| <a id="ac-05"></a>V2-001-AC-05-go-smoke-command | AC-05 | TC-ROUTE-001, TC-ROUTE-002 | go-smoke | command | AC-05: `/`의 3파일, 단일 Route export, props 래퍼, 정적 void loader와 지정 7종 중 존재하는 정확한 한글 섹션 마커(최소 1개·순서 일치)을 route manifest와 소스 대조로 확인한다. Vite importProtection의 두 경로 패턴과 error 설정을 프로덕션 빌드로 검증한다. | PASS |
| FE-WEB-START-001-PROVE-1 | 위 AC 전체 | TC-START-001, TC-START-002, TC-ROUTE-001, TC-ROUTE-002 | full-run | command | Stage 3(`BE-PLATFORM-005`) 추적 편입 완료 후 클린 체크아웃에서 frozen install, TS 7/6 격리, SDK 재생성 diff 0, Start rule-gate 0/0/0 PASS. | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-START-001 | P0 | VT | command | v1 서비스 중지·백업 완료, Node 26/pnpm 워크스페이스 | frozen install 후 앱 TS 7.0.2·codegen TS 6.0.3 버전, tsgo·Biome·ESLint·Start --all, untracked 산출물/심볼릭링크와 두 문서 검사기 실행을 확인한다. | Next/구 PDF 의존성·untracked 빌드/의존성 0, 검사기 crash 0, lint/type/preset 0/0. | 버전·install/검사 로그·gate JSON |
| TC-START-002 | P0 | VT | command | BACKEND_CONFIG=config.test.ini; Stage 1은 attachOpenAPI(app, getConfig()) 적용 | 스키마를 추출하고 SDK 두 번 생성, 별도 변경 fixture로 verify-generated의 실패를 확인한다. | ≥50 schemas, /api/v1/dashboard 및 현행 login POST requestBody(Stage 1 /api/v1/auth/login, BE-AUTH-005 이후 /api/v1/auth/app/login), 재생성 diff 0, 변경 fixture 비영 종료. | 스키마 개수·requestBody·diff·exit |
| TC-ROUTE-001 | P0 | VT/MANUAL | command | 해당 단계에 존재하는 앱의 route manifest와 Unit code_paths | 두 인벤토리를 대조해 페이지별 index.tsx/-loader.ts/-view.tsx, 단일 Route export, 래퍼 props/훅 많은 뷰만 형제 route ID, 빈 섹션 생략 가능·최소 1개 마커의 정확한 한글 라벨/번호·오름차순/유일성·역방향 import 금지, Easy snapshot/ref/Obj·List 별칭을 소스/AST로 점검한다. | / 포함 누락·플랫 페이지·실수로 등록된 헬퍼·순환·잘못된 ID/라벨/명명 0; infra와 -helpers만 제외. V2-010까지 그 시점 Core 페이지만, V2-011부터 Core 8페이지·Showcase 9페이지(각 / 포함)의 분모/결과가 있어야 한다. | 앱별 URL→3경로·ID/라벨/명명 원장(036은 선언된 alias 이름 자동 검사, 실제 alias 존재/사용은 수동·AST 대조)·단일 프로필 양쪽 스캔 |
| TC-ROUTE-002 | P0 | VT/MANUAL | command | 해당 Unit의 Vite build·클라이언트 그래프·국소 import fixture: Core nonce V2-002부터, Core 테마 V2-009부터, 두 앱 대조 V2-011부터 | 원격 loader SDK *Options()/await ensureQueryData/Promise<void>, 정적 무조회, API transport는 Core src/lib/api/client.ts의 createIsomorphicFn만 허용한다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. | 정상 build 성공, importProtection behavior:error·서버 전용 client 패턴 2개·server-only 적용, loader/view 역방향·서버 import는 실패. 두 요청에서 헤더와 첫 스크립트 nonce 일치·요청 간 값 다름·router 사후 변경 0. 동일 origin 포함 server function 허용 0개·테마 RPC 0건, 교차 origin 변경 요청 거부·Showcase 백엔드 egress 0. 도입 전 항목은 해당 Unit에서 별도 검증하며 앞 단계 PASS로 대신하지 않는다. | 앱/시점별 build·허용 import 실목록/거부 건수·src 경로 인벤토리·fetch AST 0·두 앱 CSRF 미들웨어 등록 위치·각 origin/`createServerFn` 0개·요청 거부 원장·값을 가린 nonce 대조 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web exec biome check . && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-frontend-rule-preset --all --fail-on-warn
```

- Go 증거: `output/go-check/fe-web-start-001/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- G1~G7은 Stage 1 산출물과 해당 시점의 격리 backend로 Stage 2 *전* Go에서 닫는다. V2-001 clean-clone 재현은 V2-012에서, 최종 스택의 회귀는 Stage 4에서 수행한다. 퇴역한 v1 쿠키 발급을 최종 운영 스택에 요구하지 않는다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
