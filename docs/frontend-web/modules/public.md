---
id: FE-WEB-PUBLIC
type: module
domain: frontend-web
name: Web Public and Separate-Host Showcase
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
  - TC-SHOWCASE-001
  - TC-SHOWCASE-003
  - TC-SHOWCASE-002
  - TC-SHOWCASE-004
  - TC-ROUTE-001
  - TC-ROUTE-002
  - TC-THEME-001
links:
  - FE-WEB-PUBLIC-001
  - FE-WEB-PUBLIC-002
---

# Web Public and Separate-Host Showcase

Owns the 9 public demo routes and extended 8/rich 3 widgets. Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다. 단일 프로필: additional roots가 실제로 없으면 Core만 검사한다(V2-001~010). V2-011부터 Showcase 디렉터리가 필수이고 두 앱 전체를 스캔한다. 별도 프로필이나 Core-only 결과는 인정하지 않는다. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 두 앱의 스캔 파일과 건수를 기록한다. V2-011~013은 당시 TSTART 50개 원장을 보존하며, V2-014부터 RC/TS 39개 검토 항목을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다. Showcase는 Stage 3 로컬 ON, Stage 4 승인 컷오버에도 필수 ON이다. 모든 APP_ENV(dev/test/prod)의 SSR·브라우저는 정적/클라이언트 데모 픽스처만 사용한다. CRUD/form은 데모 내부 상태만 바꾸며 새로고침하면 초기화된다. Core BFF/공개 API/내부 세션/실DB 호출 0건(PII·쓰기 포함); SDK·실데이터 폴백 없음. Showcase에는 BACKEND_ORIGIN·DB·Redis·세션 키를 주입하지 않는다. Core 공개 랜딩에는 빌드 시 공개 설정 `VITE_SHOWCASE_URL`에서 읽은 Showcase 링크 하나만 둔다(자격·SID·쿼리·return URL 미첨부). 이 릴리스 ON은 로컬 `http://showcase.localhost:4110`, 운영 `https://showcase.hwiserver.duckdns.org`와 정확히 일치해야 하며 불일치/누락은 릴리스 실패다. 별도 소비자용 OFF 빌드는 미설정/빈 값으로 링크와 데모 라우트·rich 번들이 없는 Core 단독 빌드를 검증한다. 실행 중인 필수 Showcase를 끄는 검사가 아니다. Stage 3 `http://showcase.localhost:4110`; Stage 4 `https://showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`.

별도 Showcase 로컬 origin의 셸 `ThemeToggle`은 자동(OS)·라이트·다크를 제공한다. 라이트·다크만 host-only `mw-theme`으로 저장하며 자동은 해당 호스트의 속성·쿠키만 제거한다. Core 선호와 세션은 그대로이고 테마 RPC는 없다([TC-THEME-001](../../ops/qa-master-test-cases.md#tc-theme-001)).

Historical Next.js v1 proof (`FE-WEB-PUBLIC-001`) is archived at `archive/v1-next`.

2026-12-12 표준: Showcase는 같은 `useAppForm` factory를 `extendForm`으로 1회 확장하고 raw control은 `components/controls/`에 둔다. 상태는 `useState`/`useImmer`, 스타일은 `rem` 전용이며 `valtio` 의존은 0건이다. 9개 라우트·33개 카탈로그 섹션(`AppFormDocs` `#dataclass`)과 backend 호출 0 경계는 유지한다.

Included units:

- `FE-WEB-PUBLIC-001`: v1 public entry and sample funnel (historical `archive/v1-next`).
- `FE-WEB-PUBLIC-002`: v2 별도 호스트·fixture·SBOM·쿠키 격리. 이번 운영 오픈은 선택 사항이 아니다. 기존 optional-showcase-app-separation은 원장 경로 연속성을 위한 파일명이지 릴리스 플래그가 아니다.
