---
id: FE-WEB-AUTH-004
type: unit
domain: frontend-web
name: v2 __Host-sid BFF Auth Cutover, Signed IP E2E, 5 Auth Routes & Lean Core UI
status: set
spec_status: set
build_status: implemented
verification_status: check_passed
priority: P0
source_of_truth: docs
owner: myweb-template
updated_at: 2026-12-08
last_verified_at: 2026-12-08
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/apps/web/src/server/**
  - frontend-web/apps/web/src/routes/api/bff.$.ts
  - frontend-web/apps/web/src/routes/index.tsx
  - frontend-web/apps/web/src/routes/-loader.ts
  - frontend-web/apps/web/src/routes/-view.tsx
  - frontend-web/apps/web/src/routes/login/index.tsx
  - frontend-web/apps/web/src/routes/login/-loader.ts
  - frontend-web/apps/web/src/routes/login/-view.tsx
  - frontend-web/apps/web/src/routes/signup/index.tsx
  - frontend-web/apps/web/src/routes/signup/-loader.ts
  - frontend-web/apps/web/src/routes/signup/-view.tsx
  - frontend-web/apps/web/src/routes/forgot-password/index.tsx
  - frontend-web/apps/web/src/routes/forgot-password/-loader.ts
  - frontend-web/apps/web/src/routes/forgot-password/-view.tsx
  - frontend-web/apps/web/src/routes/reset-password/index.tsx
  - frontend-web/apps/web/src/routes/reset-password/-loader.ts
  - frontend-web/apps/web/src/routes/reset-password/-view.tsx
  - frontend-web/apps/web/src/routes/__root.tsx
  - frontend-web/apps/web/src/styles/app.css
  - frontend-web/packages/ui/src/styles/base.css
  - frontend-web/apps/web/src/start.ts
  - frontend-web/apps/web/src/lib/api/client.ts
  - frontend-web/apps/web/src/lib/theme.ts
  - frontend-web/apps/web/src/server/theme.server.ts
  - frontend-web/apps/web/src/features/auth/**
  - frontend-web/packages/ui/src/components/**
entrypoints:
  - /
  - /login
  - /signup
  - /forgot-password
  - /reset-password
  - /api/bff/$
interfaces:
  - ALL /api/bff/$
  - 'INTERNAL http://127.0.0.1:4102/internal/bff-session/* (prod: 4002)'
verification:
  - docs/qa/QA-FE-WEB-AUTH-004.md
  - TC-BFFSID-003, TC-VAUTH-003, TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004, TC-BFFSID-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-002, TC-ROUTE-001
links:
  - FE-WEB-AUTH
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# FE-WEB-AUTH-004: v2 __Host-sid BFF Auth Cutover, Signed IP E2E, 5 Auth Routes & Lean Core UI

## 1. 목적

TanStack Start 서버를 Backend의 내부 `BffSessionStore` 포트(`BFF_SESSION_STORE_ORIGIN`, 4102/4002)로 전환하고 임시 `webCookieAuth.server.ts`를 제거하며, BFF→BE Hop Signature v1(`X-MyWeb-Hop-*`) E2E 연동, 공개 랜딩·인증 5개 라우트(`/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`), Lean Core 입력 6종·UI 16종을 구현한다.

## 2. 사용자 시나리오 한 줄 요약

게스트와 로그인 사용자가 `/`에 머물며 로그인·대시보드 CTA를 선택한다. 가입·로그인·재설정·로그아웃에서 유일한 인증 쿠키는 `__Host-sid`이고 비인증 테마 선호는 분리한다. 보호 접근·서명 IP·4102/4101 rate-limit 계약은 유지한다.

## 3. 현재 상태

Stage 1 PoC(`FE-WEB-START-003`)가 임시 `webCookieAuth.server.ts` 쿠키 어댑터와 최소 컴포넌트만 보유하고 있다.

## 4. 목표 상태

`__Host-sid` BFF 전환 완료, `webCookieAuth.server.ts` 삭제, BFF→BE Hop Signature v1 E2E 연동, 구 raw 쿠키 BFF 경로 제거, 인증 5개 라우트, Core 입력 6종 + Core UI 16종, G1–G3 재검증 PASS.

## 5. 포함 범위

- `src/server/sessionAuth.server.ts`: 내부 `BFF_SESSION_STORE_ORIGIN`(4102/4002)에 `aud='bff-session'` Hop Signature v1으로 호출, `__Host-sid; Path=/; Secure; HttpOnly; SameSite=Lax` (`Domain` 없음; 로컬 TLS `https://web.localhost:4443` `Secure` 검증 포함), 세션 스토어(DB) 장애 `503` 시 기존 쿠키 삭제 금지 및 안전 에러 표시
- 임시 `src/server/webCookieAuth.server.ts` 삭제 및 `src/routes/api/bff.$.ts` allowlist에서 폐쇄된 `/api/v1/auth/{login,refresh,logout}` 제거; `bffTransport.server.ts`에 `aud='public-api'` Hop Signature v1 E2E 적용
- 라우트 `/`(공개 템플릿 소개 랜딩, 로그인·대시보드 CTA 제공 — 인증 시 강제 리다이렉트 없음), `/login`, `/signup`, `/forgot-password`, `/reset-password`(`#token=` fragment 우선 소비 + history scrub) 전부 예외 없는 디렉터리 3파일 규격(`index.tsx` + `-loader.ts` + `-view.tsx`) 준수 + 비인증 `/dashboard/tasks` 안전 리다이렉트(`TC-VAUTH-004`)
- v2 모던 클린 대시보드 톤 디자인 시스템(Tailwind v4 semantic tokens, **자동(OS)·라이트·다크 선호**, 별도 공통 셸 `ThemeToggle`, CSP nonce 준수/FOUC 없는 테마 저장) + Lean Core 입력 6종(`Input`, `Textarea`, `NumberInput`, `Select`, `Checkbox`, `Switch`) + Core UI 16종(`Button`, `Icon`, `Loading`, `Alert`, `Confirm`, `Modal`, `Tab`, `Card`, `Badge`, `Toast`, `Drawer`, `Skeleton`, `Empty`, `Pagination`, `Dropdown`, `Stat`)
- 인증 화면은 셸 안에 최대 440px 카드를 중앙 정렬하고 좁은 폭에서는 가용 너비에 맞춘다. 셸 `ThemeToggle`은 AC-08에서 검증하며 AC-04의 입력 6종·Core UI 16종에는 더하지 않는다.
- 전 뷰 최소 1개 마커, 빈 섹션 생략 가능·존재하는 7종 한글 섹션의 번호/철자/순서, 명사형 JSDoc, 상태·폼이 있는 화면에서만 `useEasyObjRef`/`bind` 및 TanStack Form Zod `schema.parse()` 적용(정적 뷰에 불필요한 상태를 만들지 않음)

## 6. 제외 범위

- 대시보드 인덱스(`/dashboard`)·업무 CRUD·보호 설정 (`FE-WEB-DASHBOARD-002` 담당)
- Showcase 확장/rich 위젯 (`FE-WEB-PUBLIC-002` 담당)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `frontend-web/apps/web/src/server/**`
- `frontend-web/apps/web/src/routes/api/bff.$.ts`
- `frontend-web/apps/web/src/routes/index.tsx`
- `frontend-web/apps/web/src/routes/-loader.ts`
- `frontend-web/apps/web/src/routes/-view.tsx`
- `frontend-web/apps/web/src/routes/login/index.tsx`
- `frontend-web/apps/web/src/routes/login/-loader.ts`
- `frontend-web/apps/web/src/routes/login/-view.tsx`
- `frontend-web/apps/web/src/routes/signup/index.tsx`
- `frontend-web/apps/web/src/routes/signup/-loader.ts`
- `frontend-web/apps/web/src/routes/signup/-view.tsx`
- `frontend-web/apps/web/src/routes/forgot-password/index.tsx`
- `frontend-web/apps/web/src/routes/forgot-password/-loader.ts`
- `frontend-web/apps/web/src/routes/forgot-password/-view.tsx`
- `frontend-web/apps/web/src/routes/reset-password/index.tsx`
- `frontend-web/apps/web/src/routes/reset-password/-loader.ts`
- `frontend-web/apps/web/src/routes/reset-password/-view.tsx`
- `frontend-web/apps/web/src/routes/__root.tsx`
- `frontend-web/apps/web/src/styles/app.css`
- `frontend-web/packages/ui/src/styles/base.css`
- `frontend-web/apps/web/src/start.ts`
- `frontend-web/apps/web/src/lib/api/client.ts`
- `frontend-web/apps/web/src/lib/theme.ts`
- `frontend-web/apps/web/src/server/theme.server.ts`
- `frontend-web/apps/web/src/features/auth/**`
- `frontend-web/packages/ui/src/components/**`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-AUTH-004.md`

## 10. 인터페이스

- `ALL /api/bff/$`
- `INTERNAL http://127.0.0.1:4102/internal/bff-session/* (prod: 4002)`

## 11. 데이터 / 상태 규칙

- 유일한 인증 쿠키는 `__Host-sid`다. 별도의 `mw-theme`은 비인증 선호값이며 access/refresh token은 클라이언트 응답/번들/스토리지에 포함하지 않는다.
- `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다.
- Tailwind v4 `app.css`의 배경·표면·본문·경계·포커스 semantic tokens로 모던 클린 대시보드의 두 테마를 그린다. 공통 셸 `ThemeToggle`에서 자동(OS)·라이트·다크를 키보드로 선택한다. 라이트·다크만 `<html data-theme>`와 비인증 host-only 선호 쿠키 `mw-theme`에 기록한다(`Path=/; SameSite=Lax; Max-Age=31536000`, `Domain` 없음, HTTPS에서는 `Secure`). 자동을 선택하면 이미 자동이어도 `data-theme`을 제거하고 같은 호스트·경로·플래그로 쿠키를 즉시 만료시킨다(`Max-Age=0`). 자동 자체는 저장하지 않는다. 각 호스트가 별도 저장한다. mw-theme은 인증·DB·localStorage 정본이 아니다. 브라우저가 같은 호스트 BFF에 쿠키를 실을 수 있지만 BFF는 이를 Backend/내부 세션으로 재전달하지 않는다. SSR은 매 요청 쿠키를 검증해 첫 HTML과 hydration 초기 상태에 같은 값만 사용하고 HTML은 `Cache-Control: private, no-store`. 미설정·잘못된 값은 속성을 생략해 외부 CSS `prefers-color-scheme`(미지원 기본 light)이 첫 페인트부터 고른다. JS 차단 시에도 같은 색이며, 유효 쿠키가 없으면 자동 버튼이 첫 HTML부터 눌림(`aria-pressed="true"`) 상태다. mount 후 테마 교정·인라인 부트스트랩·`style=`·CSP `'unsafe-inline'` 금지. Start hydration 스크립트는 응답마다 새 CSP nonce와 일치한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- Core 입력 컨트롤은 한글 IME 조합 안정성(`sync: true`)과 키보드 포커스/ARIA 레이블을 기본 내장한다.
- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 생성 SDK `*Options()`를 뷰의 Query와 공유하고 `await context.queryClient.ensureQueryData(...)` 후 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `TSTART-FE-032`: 빈 섹션은 생략 가능하지만 뷰에 번호·한글 라벨 마커가 최소 1개 있어야 한다(형식 예: `/* 7. 렌더링 ==== */`). 존재하는 마커는 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 중 정확한 번호·철자·오름차순·중복 없음(8~10 금지). 선언 종류·가독성은 `TC-ROUTE-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- `TSTART-FE-036`: `const [<base>, <base>Ref] = useEasyObjRef(...)` + `const <base>Obj = <base>Ref.current` (`ui`, `uiRef`, `uiObj`); `const [<base>, <base>Ref] = useEasyListRef(...)` + `const <base>List = <base>Ref.current` (`task`, `taskRef`, `taskList`). 렌더는 snapshot, 이벤트 쓰기는 mutable alias, 초기값 factory·1단계 keyof 바인딩·안정 id 기반 수정. 호스트 036은 튜플과 선언된 ref.current alias의 이름을 판정한다. alias 선언의 존재·실제 쓰기·IME 바인딩은 TC-ROUTE-001 수동/AST 및 상호작용 증거로 확인한다.

## 12. 완료 기준

- AC-01: 로그인 응답 `Set-Cookie`가 `__Host-sid; Path=/; Secure; HttpOnly; SameSite=Lax`(Domain 없음) 규격을 만족하며 `webCookieAuth.server.ts`가 완전히 삭제된다. → TC-BFFSID-003 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-01))
- AC-02: 브라우저 네트워크/HTML/dehydrated cache/localStorage 어디에도 access/refresh 토큰이 노출되지 않으며, BFF→BE Hop Signature v1이 4101/4102 BE rate-limit에 E2E로 전달된다. → TC-BFFSID-003, TC-VAUTH-003 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-02))
- AC-03: `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password` 전 화면과 비인증 `/dashboard/tasks` 안전 리다이렉트(`open redirect` 차단)/`#token=` scrub이 통과한다. → TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-03))
- AC-04: Core 입력 6종 + Core UI 16종 단위/상호작용 테스트 및 오버레이(Modal/Confirm/Drawer/Dropdown/Toast) cleanup이 통과한다. → TC-BFFSID-004 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-04))
- AC-05: 세션 스토어(DB) 장애 `503` 응답 시 `__Host-sid` 쿠키를 임의로 삭제하지 않고 사용자 안전 오류를 표시한다. → TC-BFFSID-003 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-05))
- AC-06: `biome`, `eslint --max-warnings 0`, `tsgo`, `compiler:check`, `hwi-rule-gate --changed --fail-on-warn` 0/0/0. → TC-BFFSID-004 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-06))
- AC-07: 게스트와 로그인 세션의 `/` 직접 진입·새로고침은 모두 200, 소개와 `/login`·`/dashboard` CTA가 보이고 자동 이동하지 않는다. 이 Unit은 링크와 보호 정책까지, 완성된 `/dashboard` 도착은 다음 대시보드 Unit에서 확인한다. → TC-VAUTH-005 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-07))
- AC-08: 셸 `ThemeToggle`의 자동(OS)·라이트·다크를 키보드로 선택하고 눌림 상태를 확인한다. 라이트·다크만 host-only `mw-theme`과 `data-theme`에 반영되며, 이미 자동이어도 자동 선택은 속성 제거 및 동일 플래그의 쿠키 만료를 수행한다. 유효 쿠키가 없으면 SSR에 `data-theme`이 없고 자동이 눌린 상태로 OS 색이 첫 페인트부터 적용된다. `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기에서만 쿠키를 읽으며 테마 읽기 RPC·`createServerFn`은 0개다. 새 탭, 쿠키 없음/오염, OS light/dark, JS 차단, 서로 다른 두 요청에서 FOUC·CSP 위반·hydration 경고가 0건이다. → TC-THEME-001, TC-ROUTE-002 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-08))
- AC-09: `/`와 인증 4페이지 각각의 3파일·props·빈 섹션 생략 가능·최소 1개 한글 섹션 마커의 번호/순서·클라이언트/서버 import·Easy 명명 계약을 파일별로 확인한다. → TC-ROUTE-001, TC-ROUTE-002 ([시나리오](../../qa/QA-FE-WEB-AUTH-004.md#ac-09))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web run build:prod && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run artifact:test headers isolation trust
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-AUTH-004.md` (TC-BFFSID-003, TC-VAUTH-003, TC-VAUTH-001, TC-VAUTH-002, TC-VAUTH-004, TC-BFFSID-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-002, TC-ROUTE-001)
- Prove 기대: 로컬 TLS Core에서 실제 게스트·로그인 랜딩, 다섯 페이지, 라이트/다크 첫 페인트·재방문, Secure 세션·서명 IP·로그아웃 차단을 main-owned Computer Use/API로 확인한다.

## 14. 리뷰 중점

- 오픈 리다이렉트 방어(`originPolicy.server.ts` allowlist) 및 `/dashboard/tasks` 비인증 리다이렉트
- `webCookieAuth.server.ts` 삭제 및 BFF allowlist에서 폐쇄된 `/api/v1/auth/{login,refresh,logout}` 제거 여부
- Hop Signature v1(`aud='public-api'` vs `'bff-session'`) E2E 및 `TSTART-FE-001`~`050` 준수

## 15. 예외 / 에러 / 엣지 케이스

- 로그인 직후 뒤로가기/새 탭 복귀 시 `QueryClient` 신원 불일치 방지
- `/forgot-password`에서 계정 존재 여부 열거 차단 및 샘플 미발송 안내 유지

## 16. 실행 계약

- 단계: Stage 3 (`V2-009`, queue order `9`)
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/fe-web-auth-004/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: v1 역사 TC와의 충돌을 막기 위해 v2 인증 전용 `TC-VAUTH-001~004`로 분리하고 비인증 리다이렉트 대상을 `/dashboard/tasks`로 고정.
- 2026-12-08: `BE-AUTH-004` (`V2-006`) Check R2 `P2-1` 인계 — `frontend-web/apps/web/tools/artifact-test.mjs:225-240`의 테스트 백엔드 기동 env에 1회용 `MYWEB_STATE_TAG_SECRET`(UTF-8 ≥32B, 예: `randomBytes(32).toString('base64url')`)을 주입해 `/readyz` 503 설정 검사와 정합시킨다(FE `artifact:test` 재실행 및 본 Unit Go 시작 전 필수 반영).
- 2026-12-08: `BE-AUTH-005` (`V2-008`) Check R2 `P2-N1` 계약 고정 — `sessionAuth.server.ts` BFF는 브라우저/SSR 요청마다 `4102/4002 /internal/bff-session/authorize`를 호출해 단기 access Bearer를 해당 요청 메모리에서만 사용하고, `expiresIn`을 근거로 요청 간 Bearer 토큰을 캐싱하지 않는다(세션 만료/로그아웃 즉시 차단 보장). 또한 `4102`에서 `401` 수신 시에만 `__Host-sid`를 안전하게 정리하고 `503` 수신 시에는 쿠키를 절대 삭제하지 않는다(AC-05).
- 2026-12-08: `FE-WEB-AUTH-004` (`V2-009`) 독립 Check R1 PASS (`P0 0 / P1 0 / P2 9`, `output/review/20261208-v2-009-fe-web-auth-004-check-review.md`). ① **P2-7 수용:** `src/lib/theme.ts:22`의 `mw-theme` 쿠키 속성(`Max-Age=31536000` + HTTPS 조건부 `Secure`) 준수를 위한 1줄 Biome `noDocumentCookie` 제외를 본 Unit 공식 예외로 기록(HWI 룰게이트 예외 0건). ② **P2-1 이관:** 오버레이 실브라우저 Escape/포커스 검증은 Core 오버레이 소비 라우트가 도입되는 `FE-WEB-DASHBOARD-002` (`V2-010`, Confirm/Modal/Toast)와 `FE-WEB-PUBLIC-002` (`V2-011`, 전체 오버레이 갤러리)에서 수행. ③ `P2-2`/`P2-3`/`P2-4`/`P2-5`/`P2-6`/`P2-9`는 `V2-010`으로, `P2-8`(`docs/hwi-work-profile.md` `webCookieAuth.server.ts` 잔존 참조)은 `V2-011`/`V2-012` 프로필 정비로 이관.

- 2026-12-12: 인증 4페이지+랜딩의 폼은 `@myweb/ui/form` `useAppForm` 공유 factory로, 상태는 `useState`/`useImmer`로, 스타일은 `rem`으로 전환됐다. Valtio Easy 계약과 부분 섹션 마커 예외는 superseded이며 활성 계약은 `FE-WEB-START-004`다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-AUTH-004.md`
