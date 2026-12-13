---
schema_version: hwi.qa-scenario/v0
id: QA-FE-WEB-AUTH-004
unit_id: FE-WEB-AUTH-004
type: qa_scenario
domain: frontend-web
name: QA Scenario for FE-WEB-AUTH-004
status: executed
owner: myweb-template
updated_at: 2026-12-08
links:
  - FE-WEB-AUTH-004
  - FE-WEB-AUTH
  - COMMON-INDEX
---

# QA Scenario: FE-WEB-AUTH-004

- 2026-12-12 갱신: 인증 폼은 `@myweb/ui/form` `useAppForm` 공유 factory, 상태는 `useState`/`useImmer`, 단위는 `rem`, 마커는 7섹션 필수로 대체됐다. 실행 당시 Easy/부분 마커 `PASS` 기록은 역사 증거로 유지하며 현행 계약은 [QA-FE-WEB-START-004](QA-FE-WEB-START-004.md)(`TC-RCTS-*`)를 따른다.

- Unit: `docs/frontend-web/units/FE-WEB-AUTH-004_host-sid-bff-auth-and-lean-core-ui.md` · Stage 3 / `V2-009`
- [QA master](../ops/qa-master-test-cases.md) · TC-BFFSID-003, TC-VAUTH-003, TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004, TC-BFFSID-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-002, TC-ROUTE-001
- 대상: Core 4100 / https://web.localhost:4443, API 4101, 내부 4102(도입 이후), http://showcase.localhost:4110(V2-011부터). BACKEND_CONFIG=config.test.ini / mywebtemplate_test (PostgreSQL 17 단일 스토어; Redis/Valkey 미사용). 운영 접근은 승인된 TC-PROVE-004만. `frontend-app/**` 제외.
- 수행 경계: main-owned native `DISPLAY=:0` Chrome (`hwiserver-computer-use`) for screen/mixed visual Prove; Playwright is Go smoke only. UI 디자인 기준: [v2 no-design fallback](../frontend-web/page-design-spec.md). 비시각 행에는 화면 증거 대신 지정한 command/API/DB 근거를 쓴다.

## 실행 행: AC ↔ TC ↔ 단계

| row_id | AC | tc_id | run_mode | execution_mode | verification_expectation | initial_status |
| --- | --- | --- | --- | --- | --- | --- |
| <a id="ac-01"></a>V2-009-AC-01-go-smoke-mixed | AC-01 | TC-BFFSID-003 | go-smoke | mixed | AC-01: 로그인 응답 `Set-Cookie`가 `__Host-sid; Path=/; Secure; HttpOnly; SameSite=Lax`(Domain 없음) 규격을 만족하며 `webCookieAuth.server.ts`가 완전히 삭제된다. | PASS |
| <a id="ac-02"></a>V2-009-AC-02-go-smoke-mixed | AC-02 | TC-BFFSID-003, TC-VAUTH-003 | go-smoke | mixed | AC-02: 브라우저 네트워크/HTML/dehydrated cache/localStorage 어디에도 access/refresh 토큰이 노출되지 않으며, BFF→BE Hop Signature v1이 4101/4102 BE rate-limit에 E2E로 전달된다. | PASS |
| <a id="ac-03"></a>V2-009-AC-03-go-smoke-mixed | AC-03 | TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004 | go-smoke | mixed | AC-03: `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password` 전 화면과 비인증 `/dashboard/tasks` 안전 리다이렉트(`open redirect` 차단)/`#token=` scrub이 통과한다. | PASS |
| <a id="ac-04"></a>V2-009-AC-04-go-smoke-mixed | AC-04 | TC-BFFSID-004 | go-smoke | mixed | AC-04: Core 입력 6종 + Core UI 16종 단위/상호작용 테스트 및 오버레이(Modal/Confirm/Drawer/Dropdown/Toast) cleanup이 통과한다. | PASS |
| <a id="ac-05"></a>V2-009-AC-05-go-smoke-mixed | AC-05 | TC-BFFSID-003 | go-smoke | mixed | AC-05: 세션 스토어(DB) 장애 `503` 응답 시 `__Host-sid` 쿠키를 임의로 삭제하지 않고 사용자 안전 오류를 표시한다. | PASS |
| <a id="ac-06"></a>V2-009-AC-06-go-smoke-mixed | AC-06 | TC-BFFSID-004 | go-smoke | mixed | AC-06: `biome`, `eslint --max-warnings 0`, `tsgo`, `compiler:check`, `hwi-rule-gate --changed --fail-on-warn` 0/0/0. | PASS |
| <a id="ac-07"></a>V2-009-AC-07-go-smoke-mixed | AC-07 | TC-VAUTH-005 | go-smoke | mixed | AC-07: 게스트와 로그인 세션의 `/` 직접 진입·새로고침은 모두 200, 소개와 `/login`·`/dashboard` CTA가 보이고 자동 이동하지 않는다. 이 Unit은 링크와 보호 정책까지, 완성된 `/dashboard` 도착은 다음 대시보드 Unit에서 확인한다. | PASS |
| <a id="ac-08"></a>V2-009-AC-08-go-smoke-mixed | AC-08 | TC-THEME-001, TC-ROUTE-002 | go-smoke | mixed | AC-08: 토글을 양방향으로 조작해 host-only `mw-theme`과 SSR의 첫 HTML·첫 페인트·hydration이 일치한다. `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기에서만 읽고, 테마 읽기 RPC·`createServerFn`은 0개다. 새 탭, 쿠키 없음/오염, OS light/dark, JS 차단, 서로 다른 두 요청에서 FOUC·CSP 위반·hydration 경고가 0건이다. | PASS |
| <a id="ac-09"></a>V2-009-AC-09-go-smoke-command | AC-09 | TC-ROUTE-001, TC-ROUTE-002 | go-smoke | command | AC-09: `/`와 인증 4페이지 각각의 3파일·props·빈 섹션 생략 가능·최소 1개 한글 섹션 마커의 번호/순서·클라이언트/서버 import·Easy 명명 계약을 파일별로 확인한다. | PASS |
| FE-WEB-AUTH-004-PROVE-1 | 위 AC 전체 | TC-BFFSID-003, TC-VAUTH-003, TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004, TC-BFFSID-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-002, TC-ROUTE-001 | full-run | mixed | 로컬 TLS Core에서 실제 게스트·로그인 랜딩, 다섯 페이지, 자동(OS)/라이트/다크 첫 페인트·재방문, Secure 세션·서명 IP·로그아웃 차단을 main-owned Computer Use/API로 확인한다. | NOT_RUN |

## 현재 수용 기준

- AC-08: 셸 `ThemeToggle`의 자동(OS)·라이트·다크를 키보드로 선택하고 눌림 상태를 확인한다. 라이트·다크만 host-only `mw-theme`과 `data-theme`에 반영되며, 이미 자동이어도 자동 선택은 속성 제거 및 동일 플래그의 쿠키 만료를 수행한다. 유효 쿠키가 없으면 SSR에 `data-theme`이 없고 자동이 눌린 상태로 OS 색이 첫 페인트부터 적용된다. `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기에서만 쿠키를 읽으며 테마 읽기 RPC·`createServerFn`은 0개다. 새 탭, 쿠키 없음/오염, OS light/dark, JS 차단, 서로 다른 두 요청에서 FOUC·CSP 위반·hydration 경고가 0건이다. 상세 검수는 아래 `TC-THEME-001`을 따른다. 위 단계별 PASS는 당시 계약의 이력이며 이 기준의 검수 결과를 뜻하지 않는다.

## 재현 절차와 증거

| ID | Pri | Auto | execution_mode | Preconditions | Steps | Expected | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BFFSID-003 | P0 | VT/PW | mixed | Core https://web.localhost:4443, 내부 4102/공개 4101 | 로그인·저장소/HTML/cache·서명 IP E2E·격리 세션 스토어(DB) 503·로그아웃 후 재진입을 확인한다. | 인증 쿠키만 보면 __Host-sid 한 개(Path=/; Secure; HttpOnly; SameSite=Lax; Domain 없음); 비인증 mw-theme는 별도. raw token 0, IP 한도 429·503 시 쿠키 보존/안전 오류, logout 재차단. | 쿠키 이름/속성·상태표·화면(값 비기록) |
| TC-VAUTH-003 | P0 | VT/PY | api | v2 BFF와 내부 4102 | cookie-only 직접 4101 요청, BFF authorize·short Bearer, 폐쇄 Web login/refresh/logout allowlist 제외를 확인한다. | 직접 API 보호, App JSON 유지, 브라우저 raw token 0. | 경계별 상태·헤더 이름 |
| TC-VAUTH-001 | P0 | VT/PW | mixed | 격리 auth fixture·승인된 가입 | login/signup의 레이블, 빈 값/무효값·로그인 실패와 유일 계정 가입을 조작한다. | 접근 가능한 오류, 토큰 노출 0, 정상 가입 멱등. | URL·에러·마스킹 응답 |
| TC-VAUTH-002 | P0 | VT/PW | mixed | 격리 reset fixture·테스트 시계 | forgot/reset에서 안내·유무 동일 응답, #token 우선/구 query fallback·scrub, 재사용/만료·기존 세션 거부를 확인한다. | 계정 열거/토큰 URL·history 잔존 0, 1회 완료·기존 세션 폐기. | 마스킹 상태표·URL 형태·피드백 |
| TC-VAUTH-004 | P1 | PW | mixed | 로그아웃·Stage 1부터 존재하는 보호 tasks | /dashboard/tasks 직접 및 비허용 return 목적지로 진입해 로그인/복귀 URL을 본다. | 보호 UI 미노출, 내부 안전 경로로만 복귀. | 요청/최종 URL·콘솔 수 |
| TC-BFFSID-004 | P0 | VT/PW | mixed | Lean Core 입력 6종·UI 16종, 인증 4페이지+랜딩 | 모든 공개 컴포넌트 조작·바인딩·IME·키보드·overlay cleanup 및 Biome·ESLint·tsgo·Compiler·changed gate를 확인한다. | 행동 누락·예상 밖 경고·gate 오류 0, 상태/포커스 복구 정상. | 행동 원장·도구별 로그·콘솔 수 |
| TC-VAUTH-005 | P0 | PW | mixed | 게스트와 Core TLS 로그인 세션 | 두 세션으로 / 직접 진입·새로고침·소개/두 CTA와 href 확인. V2-009는 /login 이동과 기존 tasks 가드까지, V2-010부터 양쪽에서 대시보드 CTA를 눌러 최종 목적지도 확인한다. | 두 세션 모두 200·URL / 유지(자동 이동 0), V2-009는 두 href·/login·기존 보호 가드 확인, V2-010부터 회원 CTA→/dashboard·게스트 CTA→안전한 /login까지 실증. | 상태/URL·버튼명·두 세션 화면과 클릭 기록 |
| TC-THEME-001 | P0 | VT/PW | mixed | V2-009/010은 Core TLS, V2-011부터 별도 Showcase도 포함, 서로 격리한 쿠키·OS light/dark | 자동(OS)·라이트·다크를 키보드로 고르고 이미 자동일 때도 자동을 다시 선택한다. 개별 호스트에서 명시 선택과 반대 OS 설정을 교차하고 navigation/reload/새 탭, JS 차단 첫 페인트 및 별도 JS 지연·허용 실행의 hydration 전후를 비교한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 미설정·무효 mw-theme·명시 light/dark와 반대 OS를 교차시키고 동시 SSR 두 세션 및 V2-011부터 두 호스트 격리를 확인한다. | 라이트·다크만 SSR `data-theme`과 `mw-theme`에 반영된다(`Path=/; SameSite=Lax; Max-Age=31536000`, HTTPS에서 `Secure`, host-only로 `Domain` 없음). 자동은 이미 선택된 상태에서도 속성을 제거하고 동일 플래그로 선호 쿠키를 만료시킨다(`Max-Age=0`); 자동은 저장하지 않는다. 쿠키 없음·무효에서 SSR 속성 없음, OS `prefers-color-scheme` 첫 페인트(미지원 기본 light), 자동 `aria-pressed="true"`. 명시 선택도 해당 버튼만 눌림. 두 로컬 origin의 선호·세션은 격리되고 HTML private/no-store; nonce 요청별 일치·unsafe-inline/FOUC/hydration 경고·다른 세션 오염 0. | 원본 HTML 속성·CSP/캐시·첫 프레임/완료 캡처·콘솔·선택/눌림 상태·쿠키 저장/만료 속성·테마 RPC 0건(쿠키 원문 미기록) |
| TC-ROUTE-002 | P0 | VT/MANUAL | command | 해당 Unit의 Vite build·클라이언트 그래프·국소 import fixture: Core nonce V2-002부터, Core 테마 V2-009부터, 두 앱 대조 V2-011부터 | 원격 loader SDK *Options()/await ensureQueryData/Promise<void>, 정적 무조회, API transport는 Core src/lib/api/client.ts의 createIsomorphicFn만 허용한다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. | 정상 build 성공, importProtection behavior:error·서버 전용 client 패턴 2개·server-only 적용, loader/view 역방향·서버 import는 실패. 두 요청에서 헤더와 첫 스크립트 nonce 일치·요청 간 값 다름·router 사후 변경 0. 동일 origin 포함 server function 허용 0개·테마 RPC 0건, 교차 origin 변경 요청 거부·Showcase 백엔드 egress 0. 도입 전 항목은 해당 Unit에서 별도 검증하며 앞 단계 PASS로 대신하지 않는다. | 앱/시점별 build·허용 import 실목록/거부 건수·src 경로 인벤토리·fetch AST 0·두 앱 CSRF 미들웨어 등록 위치·각 origin/`createServerFn` 0개·요청 거부 원장·값을 가린 nonce 대조 |
| TC-ROUTE-001 | P0 | VT/MANUAL | command | 해당 단계에 존재하는 앱의 route manifest와 Unit code_paths | 두 인벤토리를 대조해 페이지별 index.tsx/-loader.ts/-view.tsx, 단일 Route export, 래퍼 props/훅 많은 뷰만 형제 route ID, 빈 섹션 생략 가능·최소 1개 마커의 정확한 한글 라벨/번호·오름차순/유일성·역방향 import 금지, Easy snapshot/ref/Obj·List 별칭을 소스/AST로 점검한다. | / 포함 누락·플랫 페이지·실수로 등록된 헬퍼·순환·잘못된 ID/라벨/명명 0; infra와 -helpers만 제외. V2-010까지 그 시점 Core 페이지만, V2-011부터 Core 8페이지·Showcase 9페이지(각 / 포함)의 분모/결과가 있어야 한다. | 앱별 URL→3경로·ID/라벨/명명 원장(036은 선언된 alias 이름 자동 검사, 실제 alias 존재/사용은 수동·AST 대조)·단일 프로필 양쪽 스캔 |

### 최소 smoke 명령 (전체 행의 PASS를 대신하지 않음)

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web run build:prod && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run artifact:test headers isolation trust
```

- Go 증거: `output/go-check/fe-web-auth-004/`. Prove: `output/prove/<run>/`의 screen/api/db/command/cutover 구분. 원문 쿠키·토큰·개인정보·비밀번호 기록 금지.
- 전제나 승인·도구가 없으면 BLOCKED(원인과 다음 조치 기록), 준비된 환경에서 기대 결과와 다르면 FAIL. PASS는 실제 행별 증거가 있을 때만 쓴다.
- Go의 필수 smoke가 하나라도 미실행이면 Check를 닫지 않는다. Prove 전용 행은 해당 단계 전까지 NOT_RUN이며 Go smoke와 별도 결과를 기록한다.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
