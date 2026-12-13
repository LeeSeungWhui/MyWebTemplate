---
schema_version: hwi.qa-scenario/v0
id: QA-FE-WEB-START-002
unit_id: FE-WEB-START-002
type: qa_scenario
domain: frontend-web
name: QA Scenario for FE-WEB-START-002
status: executed
owner: myweb-template
updated_at: 2026-12-08
links:
  - FE-WEB-START-002
  - FE-WEB-START
  - COMMON-INDEX
---

# QA Scenario: FE-WEB-START-002

- 2026-12-12 supersede: Valtio `useEasyObjRef`/`useEasyListRef`/`bind`와 raw `ensureQueryData` loader는 폐기됐다. 실행 당시 기록은 역사 증거로 유지하고, 현행 계약은 [QA-FE-WEB-START-004](QA-FE-WEB-START-004.md)(`TC-RCTS-*`)를 따른다.

- Unit: `docs/frontend-web/units/FE-WEB-START-002_start-security-easyobjref-and-core-flow.md` · Stage 1 / `V2-002`
- [QA master](../ops/qa-master-test-cases.md) · TC-START-003, TC-START-004, TC-START-005, TC-START-006, TC-ROUTE-001, TC-ROUTE-002
- 대상: Core 4100, API 4101, BACKEND_CONFIG=config.test.ini / mywebtemplate_test; 4000/4001/3000 미바인드. Stage 1은 Redis 설치를 요구하지 않는다. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-002-AC-01-go-smoke-mixed | AC-01 | TC-START-003 | go-smoke | mixed | AC-01(G1): 프로덕션 빌드(`127.0.0.1:4100`) 연속 2회 문서 응답의 CSP nonce가 상이하고 헤더·모든 script nonce가 일치하며 `'unsafe-inline'` 없이 hydration 완료. | PASS |
| <a id="ac-02"></a>V2-002-AC-02-go-smoke-mixed | AC-02 | TC-START-004 | go-smoke | mixed | AC-02(G2): 격리 테스트 DB(`mywebtemplate_test`) 계정 A/B 동시 SSR 요청 시 HTML·stream·dehydrated cache 타 사용자 표식 0, 로그아웃 후 잔존 0. | PASS |
| <a id="ac-03"></a>V2-002-AC-03-go-smoke-api | AC-03 | TC-START-005 | go-smoke | api | AC-03(G3): 비정상 경로/점 세그먼트/userinfo/비허용 method/외부 Origin 및 모든 server function 요청 거부 시 upstream 호출 및 자격 전달 0; `docs/contracts/hop-signature-v1-vectors.json` 서명 테스트 벡터 100% 통과. | PASS |
| <a id="ac-04"></a>V2-002-AC-04-go-smoke-mixed | AC-04 | TC-START-006 | go-smoke | mixed | AC-04(G4): core 뷰에서 React Compiler `CompileSuccess > 0`, `CompileError = 0`, 예상 밖 bailout 0, 번들에 `react/compiler-runtime` 포함. | PASS |
| <a id="ac-05"></a>V2-002-AC-05-go-smoke-mixed | AC-05 | TC-START-006 | go-smoke | mixed | AC-05(G5): `biome`, `eslint --max-warnings 0`(rules disable 0), `tsgo`, `vitest tests/easy`(중첩 쓰기·비관련 미재렌더·`id` 수정), 한글 IME 테스트, `hwi-rule-gate --preset tanstack-start-frontend-rule-preset --all --fail-on-warn` 전부 PASS. | PASS |
| <a id="ac-06"></a>V2-002-AC-06-go-smoke-mixed | AC-06 | TC-START-006 | go-smoke | mixed | AC-06: Stage 1 PoC 대표 흐름(로그인→`/dashboard/tasks`→필터→새 탭/새로고침→로그아웃→재진입 거부)이 프로덕션 빌드(`127.0.0.1:4100`)에서 동작. | PASS |
| <a id="ac-07"></a>V2-002-AC-07-go-smoke-mixed | AC-07 | TC-ROUTE-001, TC-ROUTE-002, TC-START-006 | go-smoke | mixed | AC-07: 로그인·보호 tasks의 페이지 규격, 클라이언트 안전 loader·void 반환, 단일 isomorphic transport, 서버 import 빌드 거부, EasyObj/EasyList 명명·snapshot/변경 경계를 파일별로 판정한다. | PASS |
| FE-WEB-START-002-PROVE-1 | 위 AC 전체 | TC-START-003, TC-START-004, TC-START-005, TC-START-006, TC-ROUTE-001, TC-ROUTE-002 | full-run | mixed | 프로덕션 빌드(`127.0.0.1:4100`) 기준 G1–G5 전 항목 자동 증거 및 콘솔/규칙 경고 0건. | NOT_RUN |

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-START-003 | P0 | VT/PW | mixed | Stage 1 Core 격리 프로덕션 빌드(이 단계는 Core만 검증) | Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. 동시 두 SSR 응답의 CSP와 모든 script nonce·보안 헤더를 비교하고 hydration한다. | 매 요청 nonce가 다르고 헤더와 일치, unsafe-inline 없음, HSTS·frame-ancestors·nosniff·private/no-store 및 콘솔 오류 0. | 값 마스킹한 헤더 비교·hydration 로그 |
| TC-START-004 | P0 | VT/PW | mixed | 격리 계정 A/B 및 프로덕션 빌드 | 같은 보호 URL을 두 계정으로 동시에 SSR한 뒤 A 로그아웃 후 다시 연다. | HTML·stream·dehydrated cache의 타 계정 표식 0, 로그아웃 잔존 0. | 교차 응답 비교와 로그아웃 기록 |
| TC-START-005 | P0 | VT/PY | api | Stage 1 허용 경계 회귀 fixture와 계측 가능한 격리 upstream | 정책 밖 요청·Origin과 모든 server function 요청(같은 origin 포함)이 거부되는지, Core start.ts의 명시 CSRF 등록·createServerFn 0개와 신뢰한 프록시의 PUBLIC_ORIGIN 정상 흐름, FE Hop Signature 공유 벡터를 확인한다. | 거부 요청 upstream·자격 전달 0, 정상 흐름과 공유 벡터 100% 통과. | 전송 건수·상태표·벡터 결과 |
| TC-START-006 | P0 | VT/PW | mixed | Stage 1 build:prod, 격리 계정, IME | compiler:check·Vitest easy·ESLint/tsgo를 실행한다. 객체/목록 factory, `ui/uiRef/uiObj`, `task/taskRef/taskList`, 중첩 쓰기·id 수정·비관련 뷰 재렌더를 검사하고 로그인→tasks→한글 필터→새 탭/새로고침→로그아웃→재진입을 조작한다. | CompileSuccess>0, CompileError·예상 밖 bailout·rules disable 0, compiler runtime 포함, IME 조기 submit 없음·Zod parse 변환 일치, 재진입 거부. | compiler JSON·도구 로그·필터/세션 기록 |
| TC-ROUTE-001 | P0 | VT/MANUAL | command | 해당 단계에 존재하는 앱의 route manifest와 Unit code_paths | 두 인벤토리를 대조해 페이지별 index.tsx/-loader.ts/-view.tsx, 단일 Route export, 래퍼 props/훅 많은 뷰만 형제 route ID, 빈 섹션 생략 가능·최소 1개 마커의 정확한 한글 라벨/번호·오름차순/유일성·역방향 import 금지, Easy snapshot/ref/Obj·List 별칭을 소스/AST로 점검한다. | / 포함 누락·플랫 페이지·실수로 등록된 헬퍼·순환·잘못된 ID/라벨/명명 0; infra와 -helpers만 제외. V2-010까지 그 시점 Core 페이지만, V2-011부터 Core 8페이지·Showcase 9페이지(각 / 포함)의 분모/결과가 있어야 한다. | 앱별 URL→3경로·ID/라벨/명명 원장(036은 선언된 alias 이름 자동 검사, 실제 alias 존재/사용은 수동·AST 대조)·단일 프로필 양쪽 스캔 |
| TC-ROUTE-002 | P0 | VT/MANUAL | command | 해당 Unit의 Vite build·클라이언트 그래프·국소 import fixture: Core nonce V2-002부터, Core 테마 V2-009부터, 두 앱 대조 V2-011부터 | 원격 loader SDK *Options()/await ensureQueryData/Promise<void>, 정적 무조회, API transport는 Core src/lib/api/client.ts의 createIsomorphicFn만 허용한다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. | 정상 build 성공, importProtection behavior:error·서버 전용 client 패턴 2개·server-only 적용, loader/view 역방향·서버 import는 실패. 두 요청에서 헤더와 첫 스크립트 nonce 일치·요청 간 값 다름·router 사후 변경 0. 동일 origin 포함 server function 허용 0개·테마 RPC 0건, 교차 origin 변경 요청 거부·Showcase 백엔드 egress 0. 도입 전 항목은 해당 Unit에서 별도 검증하며 앞 단계 PASS로 대신하지 않는다. | 앱/시점별 build·허용 import 실목록/거부 건수·src 경로 인벤토리·fetch AST 0·두 앱 CSRF 미들웨어 등록 위치·각 origin/`createServerFn` 0개·요청 거부 원장·값을 가린 nonce 대조 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && listening=$(ss -ltnH) && ! grep -Eq ':(4000|4001|3000)\b' <<< "$listening" && pnpm -C frontend-web --filter @myweb/web run build:prod && pnpm -C frontend-web --filter @myweb/web run compiler:check && pnpm -C frontend-web --filter @myweb/web exec vitest run tests/easy && pnpm -C frontend-web --filter @myweb/web run artifact:test headers isolation trust ime
```

- Go 증거: `output/go-check/fe-web-start-002/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- G1~G7은 Stage 1 산출물과 해당 시점의 격리 backend로 Stage 2 *전* Go에서 닫는다. V2-001 clean-clone 재현은 V2-012에서, 최종 스택의 회귀는 Stage 4에서 수행한다. 퇴역한 v1 쿠키 발급을 최종 운영 스택에 요구하지 않는다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
