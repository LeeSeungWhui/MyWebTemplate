---
schema_version: hwi.decision/v0
id: FRAMEWORK-VERSION-DECISION-20261207
type: decision
domain: architecture
name: Framework Version Baseline and v2 Clean Rewrite Decision
status: active
owner: hwi
updated_at: 2026-12-12
source_of_truth: mixed
links:
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# Framework Version Baseline and v2 Clean Rewrite Decision

## 1. Decision Summary (2026-12-07)

2026-12 기술평가(NO-GO, 5.3/10, 5 P0) 후 Option 1 클린 교체를 채택했다. Next v1은 `archive/v1-next`(`fcbccb0`) 보존, Web은 TanStack Start/Vite 8/React 19.3/Compiler/Tailwind v4 + `useState`·`useImmer`·`Zustand`, Backend는 uv/Python 3.15(3.14 CI)/async FastAPI·SQLAlchemy/Alembic·PostgreSQL 17 단일 스토어(2026-12-08 사용자 결정으로 Redis/Valkey 제거)·Argon2id·PyJWT, App은 보류한다. Stage 1 프로덕션 PoC G1~G7 PASS 전 Stage 2 진입 금지. 2026-12-12에 FE 규칙 정본을 `tanstack-start-rule-preset`(React Common Base v1.1 + TanStack Start Extension v1.0)으로 전환하고 2026-12-07의 Valtio/Easy·`px`-only·부분 마커 결정을 superseded로 기록했다. 상세 계약은 `## 7. 2026-12-12 React Common & TanStack Start 표준`을 따른다.

- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 `await Api.loadData(context, optionsFactory, params?)`로 preload하고 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 생성 factory와 뷰 Query는 같은 key를 공유한다. 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `RC-04`: 모든 컴포넌트 본문에 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 7개 마커를 항상 두고 빈 섹션도 남긴다(형식 예: `/* 7. 렌더링 ==== */`). 번호·철자·오름차순이 정확해야 하며 8~10과 부분 마커 예외는 없다. 선언 종류·가독성은 `TC-RCTS-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- 표시 상태는 `useState`(스칼라)와 `useImmer`(중첩·목록·dialog/expansion)로, 화면 간 클라이언트 상태는 Zustand `createStore` + Provider로 SSR 요청마다 격리한다(`TS-05`). Valtio `useEasyObjRef`/`useEasyListRef`/`bind`는 2026-12-12 제거됐다. 안정 id 기반 수정·IME 바인딩·비관련 뷰 재렌더 억제는 TC-RCTS-001·006 수동/AST 및 상호작용 증거로 확인한다.
- Tailwind v4 `app.css`의 배경·표면·본문·경계·포커스 semantic tokens로 모던 클린 대시보드의 두 테마를 그린다. 공통 셸 `ThemeToggle`에서 자동(OS)·라이트·다크를 키보드로 선택한다. 라이트·다크만 `<html data-theme>`와 비인증 host-only 선호 쿠키 `mw-theme`에 기록한다(`Path=/; SameSite=Lax; Max-Age=31536000`, `Domain` 없음, HTTPS에서는 `Secure`). 자동을 선택하면 이미 자동이어도 `data-theme`을 제거하고 같은 호스트·경로·플래그로 쿠키를 즉시 만료시킨다(`Max-Age=0`). 자동 자체는 저장하지 않는다. 각 호스트가 별도 저장한다. mw-theme은 인증·DB·localStorage 정본이 아니다. 브라우저가 같은 호스트 BFF에 쿠키를 실을 수 있지만 BFF는 이를 Backend/내부 세션으로 재전달하지 않는다. SSR은 매 요청 쿠키를 검증해 첫 HTML과 hydration 초기 상태에 같은 값만 사용하고 HTML은 `Cache-Control: private, no-store`. 미설정·잘못된 값은 속성을 생략해 외부 CSS `prefers-color-scheme`(미지원 기본 light)이 첫 페인트부터 고른다. JS 차단 시에도 같은 색이며, 유효 쿠키가 없으면 자동 버튼이 첫 HTML부터 눌림(`aria-pressed="true"`) 상태다. mount 후 테마 교정·인라인 부트스트랩·`style=`·CSP `'unsafe-inline'` 금지. Start hydration 스크립트는 응답마다 새 CSP nonce와 일치한다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다.
- Stage 3 `http://showcase.localhost:4110`, Stage 4 `https://showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`. Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·세션 키를 주입하지 않는다. 운영 절차는 프로필과 TC-PROVE-004.

## 2. Target Toolchain Baseline

| Layer | Component | Target Baseline | Notes |
| --- | --- | --- | --- |
| Runtime | Node.js | 26 LTS | Active LTS as of 2026-10-28 |
| Package Manager | pnpm | 11.x | Single workspace at `frontend-web/` |
| Python Runtime | Python | 3.15 default (`>=3.14,<3.16`) | Single `uv.lock`, CI 3.14 & 3.15 matrix |
| Python Packaging | uv | latest stable | Replaces raw `requirements.txt` workflow |
| Database & Runtime State Store | PostgreSQL | 17.x | Async via `asyncpg` + `sqlalchemy[asyncio]` + Alembic; rate-limit, hop nonce, idempotency, refresh grace, and `__Host-sid` AEAD BFF session store unified in PostgreSQL 17 (Redis/Valkey removed 2026-12-08 for zero-extra-daemon starter template simplicity) |

## 3. Target Web v2 Baseline (`frontend-web/`)

| Package | Target | Role / Compatibility Rule |
| --- | --- | --- |
| TanStack Start / Router / Query / Form | latest stable v1/v5/v1 | File-based SSR routes, per-request `QueryClient`, Zod 4 `validateSearch` & `schema.parse()` |
| React / React DOM | 19.3.x | Paired with `babel-plugin-react-compiler@1.0.x` |
| Vite / `@vitejs/plugin-react` / `@rolldown/plugin-babel` | Vite 8 + plugin-react 6.x | `@rolldown/plugin-babel` + `reactCompilerPreset()` placed **before** `react()` |
| TypeScript (App) | 7.0.2 (`tsgo`) | `frontend-web/apps/web` 및 `frontend-web/apps/showcase` 각각 타입검사. |
| TypeScript (Codegen) | 6.0.3 (`tsc`) | Isolated inside `frontend-web/packages/api-codegen` for `@hey-api/openapi-ts` (`ts.factory` compatibility) |
| Immer / use-immer / Zustand | 11.2.14 / 0.11.0 / 5.1.0 | `useState`(스칼라) · `useImmer`(중첩·목록·dialog/expansion) · 화면 간 클라이언트 상태는 `createStore` + Provider로 SSR 요청 격리. Valtio 2.3.2 `useEasyObjRef`/`useEasyListRef`/`bind`는 2026-12-12 제거 |
| Tailwind CSS | 4.x | `@tailwindcss/vite`, `rem`-only 정본, `@theme` breakpoints 768px / 1280px / 1468px, visual QA widths 320 / 768 / 1280 / 1468 CSS px. 1–2px hairline·`box-shadow` 위치 오프셋(절댓값 1~2px, blur/spread 제외)·DPR canvas geometry만 px 허용 |
| Biome + Minimal ESLint | Biome 2.x + ESLint (`react-hooks@7.x`, `@tanstack/eslint-plugin-query/-router`) | Biome for formatting/general lint; ESLint blocking (`--max-warnings 0`) for React Compiler/Hooks + TanStack rules |
| Vitest | 4.x | Unit/component/form/state/artifact tests |
| Server Adapter | Nitro (primary) vs srvx (fallback) | Decided empirically by Stage 1 Gate `G7` |
| Legacy PDF Viewer | **Removed** | 구 PDF/상용 의존 제거, 허용 라이선스의 대체재는 분리된 Showcase에만 포함. 이번 Stage 3/4 공개는 필수. |

## 4. Target Backend v2 Baseline (`backend/`)

| Package | Target | Role / Security Rule |
| --- | --- | --- |
| FastAPI / Starlette | Latest security patch (e.g., 0.165+ / Starlette 1.x compatible line) | `lifespan` context manager; PROD disables `/docs`, `/redoc`, `/openapi.json` |
| Pydantic | 2.x | Route request/response DTOs; replaces hand-written `OpenAPI.py` |
| SQLAlchemy + `asyncpg` + `greenlet` | 2.1.x async | Transaction-scoped `AsyncConnection`/`AsyncSession`; zero runtime DDL |
| Alembic | latest stable | `0001_v2_initial`, `alembic check`, DDL-free app DB role verified |
| `pwdlib` (Argon2id) + `PyJWT` | latest stable | Replaces PBKDF2-only / custom JWT code |
| PostgreSQL 17 Single Runtime Store (`asyncpg` / SQLAlchemy) | `0002_runtime_state_store` & `0003_bff_session_store` | Multi-worker atomic rate-limit (`T_RATE_LIMIT`), Hop Signature v1 one-time nonce (`T_HOP_NONCE`), idempotency (`T_REQUEST_IDEMPOTENCY`), refresh grace (`T_REFRESH_GRACE`), and `__Host-sid` AEAD encrypted sessions + revocation (`T_BFF_SESSION`, `T_BFF_SESSION_REVOCATION`); DB outage fail-closed `503` (Redis/Valkey excluded) |
| Quality Tools | `ruff`, `ty`, `mypy`, `pytest` | Zero lint/type/rule-gate warnings |

## 5. Deferred App Baseline (`frontend-app/`)

| Package | Preserved Baseline | Decision |
| --- | --- | --- |
| Expo / React Native / React / NativeWind | Expo 54 / RN 0.81 | Deferred until Web + Backend v2 pass final Prove |

## 6. Historical v1 Archive

- Previous 2026-06-04 Next.js 16.2.7 / FastAPI 0.136.3 baseline is preserved at git tag `archive/v1-next` (`fcbccb0`) and `docs/set/READY-SET-COMPLETION-20260604_web-backend-reset.md`.

## 7. 2026-12-12 React Common & TanStack Start 표준

2026-12-07의 v2 골격은 유지하되, FE 계약을 React Common Base v1.1(`RC-00`–`RC-29`) + TanStack Start Extension v1.0(`TS-01`–`TS-10`) 자식 preset(`tanstack-start-rule-preset`)으로 고정한다. 유효 규칙은 40개 ID(자동 1 / 부분 37 / 수동 2), checklist 39개이며 `tanstack-start-frontend-rule-preset`(`TSTART-FE-001`–`050`)은 Legacy다.

- HTTP: 공개 업무 operation은 `GET`/`POST`만. 갱신 `/{id}/update`, 삭제 bodyless `/{id}/delete`, 그 밖 메서드는 BFF에서 upstream 호출 없이 405. OpenAPI·생성 SDK가 단일 정본이다.
- API runtime: `Api.loadData`(loader 전용) / `Api.useGet` / `Api.usePost` 3-method facade. router client는 실행 시점 주입이며 호출자가 client·queryFn·queryKey를 바꾸지 못한다.
- 오류: backend `{status:false,code,message,requestId}` 정본 + BFF safe projection(private, no-store) + `QueryCache`/`MutationCache` 중앙 알람 1회. raw 500 본문·사설 진단·임의 detail은 노출하지 않는다.
- 폼: `@myweb/ui/form`의 단일 `useAppForm` factory(`createFormHookContexts` + `createFormHook`), Showcase는 `extendForm` 1회 확장. 제출은 `schema.parse()` 결과, 첫 무효 필드 포커스, 한글 IME `229` 가드.
- 상태: `useState`(스칼라) / `useImmer`(중첩·목록) / SSR 요청 격리 Zustand(`createStore` + Provider). Valtio Easy 계열은 제거.
- 스타일: `rem`-only, `@theme` breakpoints 768/1280/1468px, 1–2px hairline·`box-shadow` 위치 오프셋(절댓값 1~2px, blur/spread 제외)·DPR canvas geometry만 px. 모든 컴포넌트는 7섹션 마커 필수.
- Superseded 기록: 2026-12-07 결정 중 Valtio `useEasyObjRef`/`useEasyListRef`/`bind`, `px`-only 스타일, 부분 7섹션 마커 예외, raw `ensureQueryData` loader 호출, `tanstack-start-frontend-rule-preset` 선택은 **2026-12-12자로 대체**됐다. 역사 서술은 지우지 않고 `superseded`로 표기한다.
