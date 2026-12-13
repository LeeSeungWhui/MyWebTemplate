# Common Rules

These rules apply to active MyWebTemplate v2 Web + Backend work.

## Scope

- Active implementation and QA scope: `frontend-web/**`, `backend/**`, `docs/**`.
- Deferred scope: `frontend-app/**`, except for preservation notes.
- Legacy Next.js v1 is preserved at git tag `archive/v1-next`; do not reintroduce Next.js v1 runtime code or coexistence layers.
- Do not mix unapproved dependency upgrades with feature implementation.

## Coding Rules

- Web와 Showcase는 TS 7(tsgo), SDK 생성 전용 packages/api-codegen만 TS 6. 규칙 정본: `tanstack-start-rule-preset`.
- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 `await Api.loadData(context, optionsFactory, params?)`로 preload하고 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 생성 factory와 뷰 Query는 같은 key를 공유한다. 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `RC-04`: 모든 컴포넌트 본문에 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 7개 마커를 항상 두고 빈 섹션도 남긴다(형식 예: `/* 7. 렌더링 ==== */`). 번호·철자·오름차순이 정확해야 하며 8~10과 부분 마커 예외는 없다. 선언 종류·가독성은 `TC-RCTS-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- 표시 상태는 `useState`(스칼라)와 `useImmer`(중첩·목록·dialog/expansion)로, 화면 간 클라이언트 상태는 Zustand `createStore` + Provider로 SSR 요청마다 격리한다(`TS-05`). Valtio `useEasyObjRef`/`useEasyListRef`/`bind`는 2026-12-12 제거됐다. 안정 id 기반 수정·IME 바인딩·비관련 뷰 재렌더 억제는 TC-RCTS-001·006 수동/AST 및 상호작용 증거로 확인한다.
- 서버 데이터=요청별 QueryClient, 적용 URL 상태=Router validateSearch, 제출=`@myweb/ui/form` `useAppForm` + Zod 4 schema.parse().
- 공개 업무 HTTP는 `GET`/`POST`만이다. 갱신은 `/{id}/update`, 삭제는 bodyless `/{id}/delete` POST이며 그 밖의 메서드는 BFF가 upstream 호출 없이 405로 거절한다.
- API는 `Api.loadData`(loader 전용)·`Api.useGet`·`Api.usePost` 3개만 공개한다. 오류는 backend `{code,message,requestId}`를 BFF가 안전하게 투영하고 `QueryCache`/`MutationCache` 중앙 알람으로 한 번만 표시한다.
- Backend: fastapi-backend/db-naming presets, Pydantic v2 DTO, SQLAlchemy 2.1 async, Alembic, runtime DDL 0, named bind. UTF-8, imports first.

## Security / Privacy

- Do not print or log secrets, cookies, tokens, passwords, or personal data.
- Final Web auth uses opaque `__Host-sid` BFF session cookies backed by AEAD-encrypted PostgreSQL 17 session rows (`T_BFF_SESSION`) via Backend's private internal `BffSessionStore` listener; raw access/refresh tokens never reach browser JS or storage.
- BFF parses the raw request-target against fixed BACKEND_ORIGIN allowlists with manual redirect handling. Core registers `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })` and enforces exact allowed Origin on state-changing BFF requests. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TS-07 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다.
- SQL uses parameter binding; string interpolation for query values is forbidden.
- Production disables FastAPI `/docs`, `/redoc`, `/openapi.json`, and sample write/real-data routes.

## Accessibility / UX

- `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다.
- Tailwind v4 `app.css`의 배경·표면·본문·경계·포커스 semantic tokens로 모던 클린 대시보드의 두 테마를 그린다. 공통 셸 `ThemeToggle`에서 자동(OS)·라이트·다크를 키보드로 선택한다. 라이트·다크만 `<html data-theme>`와 비인증 host-only 선호 쿠키 `mw-theme`에 기록한다(`Path=/; SameSite=Lax; Max-Age=31536000`, `Domain` 없음, HTTPS에서는 `Secure`). 자동을 선택하면 이미 자동이어도 `data-theme`을 제거하고 같은 호스트·경로·플래그로 쿠키를 즉시 만료시킨다(`Max-Age=0`). 자동 자체는 저장하지 않는다. 각 호스트가 별도 저장한다. mw-theme은 인증·DB·localStorage 정본이 아니다. 브라우저가 같은 호스트 BFF에 쿠키를 실을 수 있지만 BFF는 이를 Backend/내부 세션으로 재전달하지 않는다. SSR은 매 요청 쿠키를 검증해 첫 HTML과 hydration 초기 상태에 같은 값만 사용하고 HTML은 `Cache-Control: private, no-store`. 미설정·잘못된 값은 속성을 생략해 외부 CSS `prefers-color-scheme`(미지원 기본 light)이 첫 페인트부터 고른다. JS 차단 시에도 같은 색이며, 유효 쿠키가 없으면 자동 버튼이 첫 HTML부터 눌림(`aria-pressed="true"`) 상태다. mount 후 테마 교정·인라인 부트스트랩·`style=`·CSP `'unsafe-inline'` 금지. Start hydration 스크립트는 응답마다 새 CSP nonce와 일치한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. TS-06/TS-07 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(`RC-20`)나 `accessToken`/`refreshToken`(`RC-22`) 예외가 없다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- 키보드·이름 있는 토글·가시 포커스·IME·접근 가능한 상태 피드백. 디자인/QA 기준: `docs/frontend-web/page-design-spec.md`.

## Verification

- Use focused tests first, then wider gates (`biome check . --error-on-warnings`, `eslint --max-warnings 0`, `tsgo`, `vitest`, `pytest`, `hwi-rule-gate --fail-on-warn`).
- Core OFF SBOM은 `check_ui_artifact.py ssr ... --sbom FILE --retired valtio`로 `valtio` 부재를 확인한다. Rule gate는 `tanstack-start-rule-preset` + `fastapi-backend-rule-preset` + `db-naming-rule-preset` 세 preset이 정본이다.
- Warnings are treated as incomplete unless a unit/profile records a narrower exception.
- Separate product failures from environment blockers.
