---
id: FE-WEB-PUBLIC-002
type: unit
domain: frontend-web
name: 'Separate-Host Showcase: Stage 3 Local Demo & Stage 4 Production Surface'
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
  - frontend-web/apps/showcase/package.json
  - frontend-web/apps/showcase/vite.config.ts
  - frontend-web/apps/showcase/tsconfig.json
  - frontend-web/apps/showcase/biome.json
  - frontend-web/apps/showcase/eslint.config.mjs
  - frontend-web/apps/showcase/vitest.config.ts
  - frontend-web/apps/showcase/src/router.tsx
  - frontend-web/apps/showcase/src/vite-env.d.ts
  - frontend-web/apps/showcase/src/server/nitroBoundary.ts
  - frontend-web/apps/showcase/src/server/origin.server.ts
  - frontend-web/apps/showcase/src/server/securityHeaders.server.ts
  - frontend-web/apps/showcase/src/server/theme.server.ts
  - frontend-web/apps/showcase/src/lib/easy/**
  - frontend-web/apps/showcase/src/lib/reservedRoutes.ts
  - frontend-web/apps/showcase/src/lib/schema.ts
  - frontend-web/apps/showcase/src/lib/showcaseOrigins.ts
  - frontend-web/apps/showcase/tools/**
  - frontend-web/apps/showcase/src/routes/__root.tsx
  - frontend-web/apps/showcase/src/routes/index.tsx
  - frontend-web/apps/showcase/src/routes/-loader.ts
  - frontend-web/apps/showcase/src/routes/-view.tsx
  - frontend-web/apps/showcase/src/routes/sample/index.tsx
  - frontend-web/apps/showcase/src/routes/sample/-loader.ts
  - frontend-web/apps/showcase/src/routes/sample/-view.tsx
  - frontend-web/apps/showcase/src/routes/sample/dashboard/index.tsx
  - frontend-web/apps/showcase/src/routes/sample/dashboard/-loader.ts
  - frontend-web/apps/showcase/src/routes/sample/dashboard/-view.tsx
  - frontend-web/apps/showcase/src/routes/sample/crud/index.tsx
  - frontend-web/apps/showcase/src/routes/sample/crud/-loader.ts
  - frontend-web/apps/showcase/src/routes/sample/crud/-view.tsx
  - frontend-web/apps/showcase/src/routes/sample/form/index.tsx
  - frontend-web/apps/showcase/src/routes/sample/form/-loader.ts
  - frontend-web/apps/showcase/src/routes/sample/form/-view.tsx
  - frontend-web/apps/showcase/src/routes/sample/admin/index.tsx
  - frontend-web/apps/showcase/src/routes/sample/admin/-loader.ts
  - frontend-web/apps/showcase/src/routes/sample/admin/-view.tsx
  - frontend-web/apps/showcase/src/routes/sample/portfolio/index.tsx
  - frontend-web/apps/showcase/src/routes/sample/portfolio/-loader.ts
  - frontend-web/apps/showcase/src/routes/sample/portfolio/-view.tsx
  - frontend-web/apps/showcase/src/routes/portfolio/index.tsx
  - frontend-web/apps/showcase/src/routes/portfolio/-loader.ts
  - frontend-web/apps/showcase/src/routes/portfolio/-view.tsx
  - frontend-web/apps/showcase/src/routes/component/index.tsx
  - frontend-web/apps/showcase/src/routes/component/-loader.ts
  - frontend-web/apps/showcase/src/routes/component/-view.tsx
  - frontend-web/apps/showcase/src/fixtures/**
  - frontend-web/apps/showcase/src/features/**
  - frontend-web/apps/showcase/src/components/**
  - frontend-web/apps/showcase/src/styles/app.css
  - frontend-web/packages/ui/src/components/**
  - frontend-web/packages/ui/src/styles/base.css
  - frontend-web/apps/showcase/src/lib/theme.ts
  - frontend-web/apps/showcase/src/start.ts
  - frontend-web/apps/showcase/tests/**
  - frontend-web/pnpm-workspace.yaml
  - frontend-web/apps/web/src/routes/index.tsx
  - frontend-web/apps/web/src/routes/-loader.ts
  - frontend-web/apps/web/src/routes/-view.tsx
  - frontend-web/apps/web/src/lib/schema.ts
  - frontend-web/apps/web/src/lib/showcaseUrl.ts
  - frontend-web/apps/web/src/server/originPolicy.server.ts
  - frontend-web/apps/web/tests/artifact/**
  - frontend-web/apps/web/tools/artifact-test.mjs
  - docs/ops/showcase-origin-isolation.md
entrypoints:
  - http://showcase.localhost:4110/
  - http://showcase.localhost:4110/sample
  - http://showcase.localhost:4110/sample/dashboard
  - http://showcase.localhost:4110/sample/crud
  - http://showcase.localhost:4110/sample/form
  - http://showcase.localhost:4110/sample/admin
  - http://showcase.localhost:4110/sample/portfolio
  - http://showcase.localhost:4110/portfolio
  - http://showcase.localhost:4110/component
interfaces:
  - N/A (static/client fixtures only; zero backend calls across all APP_ENV)
verification:
  - docs/qa/QA-FE-WEB-PUBLIC-002.md
  - TC-SHOWCASE-001, TC-SHOWCASE-003, TC-SHOWCASE-002, TC-SHOWCASE-004, TC-ROUTE-001, TC-ROUTE-002, TC-THEME-001
links:
  - FE-WEB-PUBLIC
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# FE-WEB-PUBLIC-002: Separate-Host Showcase: Stage 3 Local Demo & Stage 4 Production Surface

## 1. 목적

샘플·포트폴리오·카탈로그와 확장 8종/rich 3종을 Core에서 분리한다. 이 릴리스의 Showcase는 Stage 3 로컬·Stage 4 운영 모두 필수다.

## 2. 사용자 시나리오 한 줄 요약

Core 로그인 세션을 유지한 채 http://showcase.localhost:4110에서 탐색·데모 조작 후 Core로 복귀한다. 운영 https://showcase.hwiserver.duckdns.org의 HTTPS 쿠키/fixture 증거는 승인된 TC-PROVE-004에서 별도로 수집한다.

## 3. 현재 상태

`apps/web`은 Lean Core만 포함하며 데모/카탈로그/확장·rich 위젯이 아직 분리되어 있지 않다.

## 4. 목표 상태

Stage 3/4 모두 필수 ON인 분리 Showcase, 확장 8종 + rich 3종(허용 라이선스 PDF, 구 PDF·외부 CDN 없음). OFF는 별도 소비자용 Core 격리 회귀일 뿐이다.

## 5. 포함 범위

- 별도 앱의 `/`, `/sample`, `/sample/dashboard`, `/sample/crud`, `/sample/form`, `/sample/admin`, `/sample/portfolio`, `/portfolio`, `/component` 모두 실제 익명 페이지와 디렉터리 3파일을 제공한다.
- Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·Redis·세션 키를 주입하지 않는다.
- Core 공개 랜딩에는 빌드 시 공개 설정 `VITE_SHOWCASE_URL`에서 읽은 Showcase 링크 하나만 둔다(자격·SID·쿼리·return URL 미첨부). 이 릴리스 ON은 로컬 `http://showcase.localhost:4110`, 운영 `https://showcase.hwiserver.duckdns.org`와 정확히 일치해야 하며 불일치/누락은 릴리스 실패다. 별도 소비자용 OFF 빌드는 미설정/빈 값으로 링크와 데모 라우트·rich 번들이 없는 Core 단독 빌드를 검증한다. 실행 중인 필수 Showcase를 끄는 검사가 아니다.
- `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다.
- 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다.
- 확장 컨트롤 8종(`CheckButton`, `Radiobox`, `RadioButton`, `DateInput`, `TimeInput`, `Combobox`, `Tooltip`, `EasyTable`)
- rich 모듈 3종(`EasyChart`, `EasyEditor`, 허용 라이선스 신규 PDF 뷰어 — 로컬 번들 worker, 외부 CDN 0)
- `docs/ops/showcase-origin-isolation.md`: RFC 6265 §8.5에 따라 별도 호스트명을 사용한다(포트만으로는 격리 불가). Stage 4 https://showcase.hwiserver.duckdns.org → 127.0.0.1:4010 전용 nginx/TLS와 정확한 Core Origin 검사. 모든 APP_ENV에서 데이터는 fixture-only다.

## 6. 제외 범위

- Core 앱(`apps/web`)과 동일 호스트(127.0.0.1 등) 공유 또는 Core 번들에 차트/에디터/PDF 의존성 혼입
- Showcase에서 보호 API 또는 실사용자 DB 접근

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `frontend-web/apps/showcase/package.json`
- `frontend-web/apps/showcase/vite.config.ts`
- `frontend-web/apps/showcase/tsconfig.json`
- `frontend-web/apps/showcase/biome.json`
- `frontend-web/apps/showcase/eslint.config.mjs`
- `frontend-web/apps/showcase/vitest.config.ts`
- `frontend-web/apps/showcase/src/router.tsx`
- `frontend-web/apps/showcase/src/vite-env.d.ts`
- `frontend-web/apps/showcase/src/server/nitroBoundary.ts`
- `frontend-web/apps/showcase/src/server/origin.server.ts`
- `frontend-web/apps/showcase/src/server/securityHeaders.server.ts`
- `frontend-web/apps/showcase/src/server/theme.server.ts`
- `frontend-web/apps/showcase/src/lib/easy/**`
- `frontend-web/apps/showcase/src/lib/reservedRoutes.ts`
- `frontend-web/apps/showcase/src/lib/schema.ts`
- `frontend-web/apps/showcase/src/lib/showcaseOrigins.ts`
- `frontend-web/apps/showcase/tools/**`
- `frontend-web/apps/showcase/src/routes/__root.tsx`
- `frontend-web/apps/showcase/src/routes/index.tsx`
- `frontend-web/apps/showcase/src/routes/-loader.ts`
- `frontend-web/apps/showcase/src/routes/-view.tsx`
- `frontend-web/apps/showcase/src/routes/sample/index.tsx`
- `frontend-web/apps/showcase/src/routes/sample/-loader.ts`
- `frontend-web/apps/showcase/src/routes/sample/-view.tsx`
- `frontend-web/apps/showcase/src/routes/sample/dashboard/index.tsx`
- `frontend-web/apps/showcase/src/routes/sample/dashboard/-loader.ts`
- `frontend-web/apps/showcase/src/routes/sample/dashboard/-view.tsx`
- `frontend-web/apps/showcase/src/routes/sample/crud/index.tsx`
- `frontend-web/apps/showcase/src/routes/sample/crud/-loader.ts`
- `frontend-web/apps/showcase/src/routes/sample/crud/-view.tsx`
- `frontend-web/apps/showcase/src/routes/sample/form/index.tsx`
- `frontend-web/apps/showcase/src/routes/sample/form/-loader.ts`
- `frontend-web/apps/showcase/src/routes/sample/form/-view.tsx`
- `frontend-web/apps/showcase/src/routes/sample/admin/index.tsx`
- `frontend-web/apps/showcase/src/routes/sample/admin/-loader.ts`
- `frontend-web/apps/showcase/src/routes/sample/admin/-view.tsx`
- `frontend-web/apps/showcase/src/routes/sample/portfolio/index.tsx`
- `frontend-web/apps/showcase/src/routes/sample/portfolio/-loader.ts`
- `frontend-web/apps/showcase/src/routes/sample/portfolio/-view.tsx`
- `frontend-web/apps/showcase/src/routes/portfolio/index.tsx`
- `frontend-web/apps/showcase/src/routes/portfolio/-loader.ts`
- `frontend-web/apps/showcase/src/routes/portfolio/-view.tsx`
- `frontend-web/apps/showcase/src/routes/component/index.tsx`
- `frontend-web/apps/showcase/src/routes/component/-loader.ts`
- `frontend-web/apps/showcase/src/routes/component/-view.tsx`
- `frontend-web/apps/showcase/src/fixtures/**`
- `frontend-web/apps/showcase/src/features/**`
- `frontend-web/apps/showcase/src/components/**`
- `frontend-web/apps/showcase/src/styles/app.css`
- `frontend-web/packages/ui/src/components/**`
- `frontend-web/packages/ui/src/styles/base.css`
- `frontend-web/apps/showcase/src/lib/theme.ts`
- `frontend-web/apps/showcase/src/start.ts`
- `frontend-web/apps/showcase/tests/**`
- `frontend-web/pnpm-workspace.yaml`
- `frontend-web/apps/web/src/routes/index.tsx`
- `frontend-web/apps/web/src/routes/-loader.ts`
- `frontend-web/apps/web/src/routes/-view.tsx`
- `frontend-web/apps/web/src/lib/schema.ts`
- `frontend-web/apps/web/src/lib/showcaseUrl.ts`
- `frontend-web/apps/web/src/server/originPolicy.server.ts`
- `frontend-web/apps/web/tests/artifact/**`
- `frontend-web/apps/web/tools/artifact-test.mjs`
- `docs/ops/showcase-origin-isolation.md`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-PUBLIC-002.md`

## 10. 인터페이스

- `N/A (static/client fixtures only; zero backend calls across all APP_ENV)`

## 11. 데이터 / 상태 규칙

- RFC 6265 §8.5: 포트 분리는 쿠키 격리가 아니다. Core와 다른 호스트명에 한한 host-only SID는 Showcase로 직접 전달되지 않는다. 단, 브라우저가 Core로 보낸 요청에는 Core 쿠키가 실릴 수 있어 Showcase 기원 요청 전체와 Core의 엄격한 Origin 검증을 별개로 검사한다.
- Core 앱(`apps/web`)의 빌드 산출물 및 SBOM에 차트·에디터·PDF 패키지가 0건이어야 한다.
- 구 `@react-pdf-viewer/core` 및 `pdfjs-dist@3.x`와 외부 CDN worker URL은 저장소 전체에서 0건이다.
- Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·Redis·세션 키를 주입하지 않는다.
- Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. Core·Showcase의 SSR 요청마다 `src/start.ts` request middleware와 `src/server/**`가 새 CSP nonce를 만들고 그 응답 헤더와 요청 context에 같은 값을 넣는다. `src/router.tsx`의 `getRouter()`는 SSR에서만 `getGlobalStartContext()`로 이 요청의 nonce를 읽어 `createRouter` 생성 옵션 `ssr.nonce`에 한 번 주입한다. router 생성 후 옵션 변경, 전역 보관·재사용, 브라우저에서 새 nonce 생성 및 router/loader/view의 서버 모듈 직접 import는 금지한다.
- V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다.
- Showcase도 요청마다 nonce가 다른 CSP(script-src 'self' + 응답 nonce), frame-ancestors 'none', HTTPS HSTS를 적용한다. style-src 및 worker-src 호환성은 단순 헤더 검사로 대체하지 않는다. EasyChart·EasyEditor·PDF 뷰어는 자체 호스팅 CSS(style-src 'self'; style-src-attr 'none')로 조작/렌더하며 unsafe-inline·런타임 inline style 예외는 없다. PDF는 동일 origin에 번들한 worker만 허용한다(worker-src 'self'; blob:/CDN 없음). 세 위젯의 실제 조작·PDF 페이지 표시와 CSP 콘솔 위반 0을 기록한다.
- 같은 브라우저에서 Core HTTPS 로그인 후 Core 보호 요청에 `__Host-sid`가 실려 인증에 성공하는지 양성 대조한다. 로그아웃 전에 Showcase로 향하는 탐색 및 Showcase가 개시한 요청 전체(목적지 무관, 문서·자산·worker·상호작용)의 Cookie와 응답 Set-Cookie에서 `__Host-sid` 0건을 확인한다. Core 복귀 시 보호 요청이 여전히 성공해야 하며 마지막에 로그아웃하고 재차단을 확인한다. 값 없이 이름/속성/건수만 보존한다. HTTP 로컬 결과는 운영 HTTPS 격리의 증거가 아니다.
- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 생성 SDK `*Options()`를 뷰의 Query와 공유하고 `await context.queryClient.ensureQueryData(...)` 후 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `TSTART-FE-032`: 빈 섹션은 생략 가능하지만 뷰에 번호·한글 라벨 마커가 최소 1개 있어야 한다(형식 예: `/* 7. 렌더링 ==== */`). 존재하는 마커는 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 중 정확한 번호·철자·오름차순·중복 없음(8~10 금지). 선언 종류·가독성은 `TC-ROUTE-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- `TSTART-FE-036`: `const [<base>, <base>Ref] = useEasyObjRef(...)` + `const <base>Obj = <base>Ref.current` (`ui`, `uiRef`, `uiObj`); `const [<base>, <base>Ref] = useEasyListRef(...)` + `const <base>List = <base>Ref.current` (`task`, `taskRef`, `taskList`). 렌더는 snapshot, 이벤트 쓰기는 mutable alias, 초기값 factory·1단계 keyof 바인딩·안정 id 기반 수정. 호스트 036은 튜플과 선언된 ref.current alias의 이름을 판정한다. alias 선언의 존재·실제 쓰기·IME 바인딩은 TC-ROUTE-001 수동/AST 및 상호작용 증거로 확인한다.

## 12. 완료 기준

- AC-01: Stage 3 별도 호스트 9페이지를 모두 직접 열고 새로고침·조작한다. 같은 브라우저의 Core 로그인 보호 요청을 전후 양성 대조하고 Showcase의 요청/응답 __Host-sid 0건·익명 데모 동작·콘솔 오류 0건을 입증한다. → TC-SHOWCASE-001 ([시나리오](../../qa/QA-FE-WEB-PUBLIC-002.md#ac-01))
- AC-02: 이번 릴리스의 필수 ON 빌드에서 Core 랜딩 링크가 환경별 VITE_SHOWCASE_URL로 이동한다. 별도 소비자 템플릿 OFF 빌드에서만 URL 미설정 → 링크 없음·Core 데모 경로 404·rich 의존 0을 검사한다. 운영 서비스를 끄지 않는다. → TC-SHOWCASE-001, TC-SHOWCASE-003 ([시나리오](../../qa/QA-FE-WEB-PUBLIC-002.md#ac-02))
- AC-03: 확장 컨트롤 8종 + rich 3종 동작 원장(behavior ledger)과 SBOM/라이선스 검사(구 PDF/상용 라이선스/외부 CDN worker 0건)가 통과한다. 외부 CSS·로컬 PDF worker 및 명시한 CSP/HSTS/frame-ancestors하에 세 위젯 조작 시 CSP 위반 0이다. → TC-SHOWCASE-002, TC-SHOWCASE-003 ([시나리오](../../qa/QA-FE-WEB-PUBLIC-002.md#ac-03))
- AC-04: 격리 Stage 3에서 dev·test·prod 각각의 APP_ENV로 SSR/브라우저 데모를 조작한다. 정적 픽스처만 보이고 새로고침하면 초기화된다. Core/API/세션 서비스 egress 및 실백엔드 PII/쓰기 0건, Backend 없는 재실행도 동일하다. CORS 응답 차단만으로 PASS하지 않는다. → TC-SHOWCASE-004 ([시나리오](../../qa/QA-FE-WEB-PUBLIC-002.md#ac-04))
- AC-05: `/` 포함 9페이지의 3파일·props/getRouteApi·void loader·한글 섹션 마커(최소 하나, 빈 섹션 생략)·Easy 명명·Vite importProtection을 충족한다. fixture loader의 SDK/서버 transport 호출은 0. `SHOWCASE_ORIGIN`은 Showcase 전용 서버 환경변수다. 격리 dev/test·로컬 PROD-mode는 `http://showcase.localhost:4110`, 운영은 `https://showcase.hwiserver.duckdns.org`로 고정하고 Core의 PUBLIC_ORIGIN이나 수신 Host에서 유추하지 않는다. TSTART-FE-048 등록 원장: Core `apps/web/src/start.ts`는 `createCsrfMiddleware({ origin: PUBLIC_ORIGIN })`, Showcase `apps/showcase/src/start.ts`는 `createCsrfMiddleware({ origin: SHOWCASE_ORIGIN })`를 요청 미들웨어로 명시 등록한다. 각 앱의 소스/AST와 빌드 등록 목록에서 origin 및 server function 허용·등록 0개를 확인한다(별칭 포함). CSRF 등록은 함수 노출 허가가 아니다. 두 앱 각각 `createServerFn` 0개: server function은 전면 거부(deny-by-default, 같은 origin도 예외 없음). 테마 SSR 읽기·공개 페이지·정적 자산 및 Core BFF HTTP route는 server function이 아니다. Core·Showcase 모두 `Approved server-boundary paths`인 `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기(`.server(...)`)에서만 `@tanstack/react-start/server`의 `getCookie('mw-theme')`를 호출한다. 같은 분기에서 `../server/theme.server`(실제 `src/server/theme.server.ts`, `import '@tanstack/react-start/server-only'`)로 허용값을 검증한다. 브라우저는 SSR이 전달한 정규화 값만 인계받으며, 테마 읽기 RPC나 추가 HTTP 요청을 만들지 않는다. V2-011부터 `apps/showcase/src/lib/api/**` 및 `apps/showcase/src/routes/api/**` 모두 부재, Showcase 자체 `src/**`의 `fetch(` 호출 0건을 확인한다. 소스 트리와 AST 호출 원장에 검사 파일·총수·위반 0을 남긴다(전역/별칭 호출 포함; 프레임워크 생성물·의존성은 별도). 소스 0건 검사가 SSR/브라우저 실제 egress 증거를 대신하지 않는다. 두 앱 각각의 `src/lib/theme.ts`에 대해 정적·동적 import 명세를 소스/AST 원장에 기록한다. 허용 목록은 `@tanstack/react-start`, `@tanstack/react-start/server`, `../server/theme.server`뿐이다. `bffTransport.server` 등 다른 모듈·재수출·우회 import 0건. 호스트 048의 경로 승인만으로 이 목록을 입증할 수 없다. 테마 경계에는 `fetch()`(034)나 `accessToken`/`refreshToken`(011) 예외가 없다. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 모두의 스캔 파일/건수와 50개 TSTART 자동·수동 원장을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. → TC-ROUTE-001, TC-ROUTE-002, TC-SHOWCASE-003 ([시나리오](../../qa/QA-FE-WEB-PUBLIC-002.md#ac-05))
- AC-06: 별도 Showcase 로컬 origin에서 라이트·다크를 선택하거나 자동(OS)으로 돌아가도 Core의 `mw-theme`/세션은 변하지 않는다. 같은 origin도 테마 RPC 없이 모든 server function 요청을 거부한다. `src/lib/theme.ts`의 `createIsomorphicFn` 서버 분기 이외의 SSR 쿠키 읽기·교차 origin 쓰기·요청 간 nonce 재사용은 0건이다. 유효 쿠키만 SSR `data-theme`을 렌더한다. 쿠키가 없거나 무효면 속성을 생략하고 자동이 눌린 상태이며 외부 CSS의 OS 색 첫 페인트는 hydration 뒤에도 같다. → TC-THEME-001, TC-ROUTE-002 ([시나리오](../../qa/QA-FE-WEB-PUBLIC-002.md#ac-06))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web exec biome check . && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run compiler:check && pnpm -C frontend-web --filter @myweb/showcase exec biome check . && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/showcase exec vitest run && pnpm -C frontend-web --filter @myweb/showcase run compiler:check && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn && APP_ENV=prod SHOWCASE_ORIGIN=http://showcase.localhost:4110 pnpm -C frontend-web --filter @myweb/showcase run build:prod && VITE_SHOWCASE_URL=http://showcase.localhost:4110 pnpm -C frontend-web --filter @myweb/web run build:prod
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-PUBLIC-002.md` (TC-SHOWCASE-001, TC-SHOWCASE-003, TC-SHOWCASE-002, TC-SHOWCASE-004, TC-ROUTE-001, TC-ROUTE-002, TC-THEME-001)
- Prove 기대: V2-011 ON부터 dev/test/prod에서 9개 데모·자동(OS)/라이트/다크·SSR/브라우저 무백엔드·활성 Core 대조 SID 0건·8+3 행동 원장·CSP·SBOM 및 두 앱 전체 gate를 검증한다. 운영 호스트는 승인된 TC-PROVE-004만 사용한다.

## 14. 리뷰 중점

- 로컬/운영 모두 Core와 별도 호스트명(`showcase.localhost` / `showcase.hwiserver.duckdns.org`)을 사용해 RFC 6265 쿠키 공유를 원천 차단했는지
- 신규 PDF 뷰어 라이선스(MIT/Apache-2.0 등) 및 로컬 worker 번들링 확인
- Core 번들 매니페스트에 showcase 전용 의존성 누수 여부

## 15. 예외 / 에러 / 엣지 케이스

- PDF 샘플 파일 부재 시 크래시 대신 명시적 빈/오류 상태 표시
- 필수 ON 배포가 아닌 소비자용 별도 OFF 빌드에서만 Core의 죽은 링크/데모 라우트·rich 의존이 없어야 한다.

## 16. 실행 계약

- 단계: Stage 3 (`V2-011`, queue order `11`)
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/fe-web-public-002/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: RFC 6265 §8.5 준수를 위해 로컬도 별도 호스트명 `showcase.localhost:4110` 분리 + 활성 로그인 쿠키 미전송 실증 확정.
- 2026-12-08: `FE-WEB-AUTH-004` (`V2-009`) 및 `FE-WEB-DASHBOARD-002` (`V2-010`) Check R1 인계 — ① Core `tests/artifact/bffBoundary.test.ts` 및 `dashboard.mjs`에 비밀번호 변경 성공(200) 만료 헤더 / 실패(400·422·429·503) `Set-Cookie` 부재 회귀 단언 추가(`V2-010` P2-1). ② Showcase가 전 APP_ENV fixture-only로 분리됨에 따라 Core BFF `originPolicy.server.ts`에 잔존한 미사용 `/api/v1/sample/*` 허용 경로 정리. ③ Showcase `/component` 카탈로그에서 오버레이 전체(`Modal`/`Confirm`/`Drawer`/`Dropdown`/`Tooltip`/`Toast`)의 실제 브라우저 Escape·포커스 복구 스모크 포함(`V2-009` P2-1). ④ `artifact:test` 결과 JSON에 실행 시작 시각(`startedAt`)도 기록해 증거 재현성 강화.
- 2026-12-08: `V2-011` 독립 Check R1(`CONDITIONAL_PASS`, P2 7) → Coder R2 → 독립 Check R2(`CONDITIONAL_PASS`, P0 0 / P1 0 / P2 1) → 메인 최종 검증 PASS. 영수증: `output/review/20261208-v2-011-fe-web-public-002-check-review.md`. R2에서 양 앱 Zod JIT 차단(`src/lib/schema.ts` + ESLint `no-restricted-imports`), 조작 중 CSP 수집·worker close 실측, `EasyEditor` `name`/`error`/`aria-invalid` 연결, Showcase 빌드 시 `SHOWCASE_ORIGIN` 주입 + 런타임 불일치/오타 `APP_ENV` fail-closed 차단, Core `VITE_SHOWCASE_URL` 2-Origin 빌드 검증을 완료했다. 비차단 `P2-N1`(`EasyEditor.tsx` 짝수 인덱스 표식 오인 방지 1줄 + 테스트)과 `O1`(`PdfViewer.tsx` 미사용 `isEvalSupported` 옵션 제거 및 명시 타이핑)은 `V2-012`로 인계한다. 운영 same-site Core BFF Origin POST 403 검증 및 Stage 4 LIVE Origin 별도 빌드(`NITRO_PORT=4010`)는 `V2-013` 체크리스트로 인계한다. Showcase `src/lib/theme.ts`의 1줄 Biome `noDocumentCookie` 억제는 Core `V2-009` 결정과 동일하게 수용한다.

- 2026-12-12: Showcase는 9개 라우트·33개 카탈로그 섹션을 유지하면서 `extendForm` 확장 어댑터, `controls` raw control 루트, `useState`/`useImmer`, `rem` 전용 스타일로 전환하고 `valtio` 의존을 0건으로 만들었다. backend 호출 0·fixture-only 경계는 그대로다(`FE-WEB-START-004`).

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-PUBLIC-002.md`
