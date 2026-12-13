---
id: FE-WEB-AUTH
type: module
domain: frontend-web
name: Web Auth Boundary (v2 __Host-sid BFF)
spec_status: set
build_status: planned
verification_status: ready_for_go_check
priority: P0
source_of_truth: docs
owner: myweb-template
updated_at: 2026-12-07
last_verified_at: 2026-12-07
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
  - INTERNAL POST /internal/bff-session/login
  - INTERNAL POST /internal/bff-session/authorize
  - INTERNAL POST /internal/bff-session/logout
  - POST /api/v1/auth/signup
  - POST /api/v1/auth/password-reset/request
  - POST /api/v1/auth/password-reset/complete
verification:
  - docs/qa/QA-FE-WEB-AUTH-004.md
  - TC-BFFSID-003
  - TC-VAUTH-003
  - TC-VAUTH-001
  - TC-VAUTH-002
  - TC-VAUTH-004
  - TC-BFFSID-004
  - TC-VAUTH-005
  - TC-THEME-001
  - TC-ROUTE-002
  - TC-ROUTE-001
links:
  - FE-WEB-AUTH-001
  - FE-WEB-AUTH-002
  - FE-WEB-AUTH-003
  - FE-WEB-AUTH-004
---

# Web Auth Boundary (v2 `__Host-sid` BFF)

Owns `__Host-sid`, signed BFF transport, allowlisted redirects, reset fragment scrub and Core 6+16 controls. `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다. Tailwind v4 `app.css`의 배경·표면·본문·경계·포커스 semantic tokens로 모던 클린 대시보드의 두 테마를 그린다. 공통 셸 `ThemeToggle`에서 자동(OS)·라이트·다크를 키보드로 선택한다. 라이트·다크만 `<html data-theme>`와 비인증 host-only 선호 쿠키 `mw-theme`에 기록한다(`Path=/; SameSite=Lax; Max-Age=31536000`, `Domain` 없음, HTTPS에서는 `Secure`). 자동을 선택하면 이미 자동이어도 `data-theme`을 제거하고 같은 호스트·경로·플래그로 쿠키를 즉시 만료시킨다(`Max-Age=0`). 자동 자체는 저장하지 않는다. 각 호스트가 별도 저장한다. mw-theme은 인증·DB·localStorage 정본이 아니다. 브라우저가 같은 호스트 BFF에 쿠키를 실을 수 있지만 BFF는 이를 Backend/내부 세션으로 재전달하지 않는다. SSR은 매 요청 쿠키를 검증해 첫 HTML과 hydration 초기 상태에 같은 값만 사용하고 HTML은 `Cache-Control: private, no-store`. 미설정·잘못된 값은 속성을 생략해 외부 CSS `prefers-color-scheme`(미지원 기본 light)이 첫 페인트부터 고른다. JS 차단 시에도 같은 색이며, 유효 쿠키가 없으면 자동 버튼이 첫 HTML부터 눌림(`aria-pressed="true"`) 상태다. mount 후 테마 교정·인라인 부트스트랩·`style=`·CSP `'unsafe-inline'` 금지. Start hydration 스크립트는 응답마다 새 CSP nonce와 일치한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다. 페이지 규격·명명은 `TC-ROUTE-001/002`, 테마는 `TC-THEME-001`.

인증 화면은 셸 안에 최대 27.5rem 카드를 중앙 정렬하고 좁은 폭에서는 가용 너비에 맞춘다. 셸 `ThemeToggle`은 AUTH-004의 입력 6종·UI 16종과 별도로 검증한다.

Historical Next.js v1 proofs (`FE-WEB-AUTH-001`~`003`) are archived at `archive/v1-next` and `docs/set/READY-SET-COMPLETION-20260604_web-backend-reset.md`. `frontend-app/**` remains deferred.

2026-12-12 표준: 인증 4페이지+랜딩의 폼은 `@myweb/ui/form` 단일 `useAppForm` factory를 쓰고 제출 경계는 Zod `parse()` 결과다. 오류는 backend `{code,message,requestId}`를 BFF가 안전하게 투영한 값만 표시하며, 첫 무효 필드 포커스·한글 IME `229` 가드·제출 중 중복 방지를 유지한다. 스타일은 `rem` 전용이다.

Included units:

- `FE-WEB-AUTH-001`: v1 auth boundary and session UX (historical `archive/v1-next`).
- `FE-WEB-AUTH-002`: v1 password-reset completion (historical `archive/v1-next`).
- `FE-WEB-AUTH-003`: v1 authenticated password change (historical `archive/v1-next`).
- `FE-WEB-AUTH-004`: v2 `__Host-sid` BFF session adapter cutover, signed client-IP forwarding, 5 auth routes, and Lean Core 6 inputs + 16 UI primitives.
