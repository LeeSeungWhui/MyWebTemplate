---
id: FE-WEB-README
type: index
domain: frontend-web
name: Frontend Web v2 Ready-Set README
spec_status: set
build_status: planned
verification_status: ready_for_go_check
priority: P0
source_of_truth: docs
owner: myweb-template
updated_at: 2026-12-12
last_verified_at: 2026-12-07
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/**
entrypoints:
  - /
  - /login
  - /signup
  - /forgot-password
  - /reset-password
  - /api/bff/$
  - /dashboard
  - /dashboard/tasks
  - /dashboard/settings
  - http://showcase.localhost:4110
  - https://showcase.hwiserver.duckdns.org
interfaces:
  - ALL /api/bff/$
verification:
  - bash -lc "source ./env.sh && pnpm -C frontend-web --filter @myweb/web exec biome check . --error-on-warnings && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit"
  - bash -lc "source ./env.sh && pnpm -C frontend-web --filter @myweb/web exec vitest run"
  - bash -lc "source ./env.sh && pnpm -C frontend-web --filter @myweb/web run compiler:check"
  - 'V2-011부터: 두 앱의 전체 명령은 docs/hwi-work-profile.md §6 참조. 두 앱 각각 web-quality, web-test, web-compiler-check (@myweb/web run compiler:check); showcase-quality, showcase-test, showcase-compiler-check (@myweb/showcase run compiler:check) 및 단일 프로필 `rule_gate --all --fail-on-warn` 통과. V2-011부터 apps/web·apps/showcase 두 앱의 스캔 파일과 건수를 기록한다. V2-011~013은 당시 TSTART 50개 원장을 보존하며, V2-014부터 RC/TS 39개 검토 항목을 기록한다. 경고·오류·blocked 0; 한 앱 누락이나 --changed not_run은 PASS가 아니다.'
links:
  - FE-WEB-MODULES
---

# Frontend Web v2 Ready-Set README

## Scope

TanStack Start + Vite 8 + React 19.3 + Compiler 1.0 + Tailwind v4 + `useState`/`useImmer`/`Zustand`. `apps/web`와 분리된 `apps/showcase`는 모두 TS 7, `packages/api-codegen`만 TS 6이다. Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.

두 앱의 공통 컴포넌트와 `base.css` 원본, `@myweb/ui/form`의 `useAppForm` factory·어댑터는 `frontend-web/packages/ui/src/`에 둔다. Showcase 전용 컴포넌트·`controls`·`extendForm` 확장은 각 앱에 남긴다. 공통 UI는 프로필의 `ui-quality`와 양 앱 quality/test/Compiler/아티팩트 게이트로 검증한다.

`/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다. 디자인/테마: `docs/frontend-web/page-design-spec.md`. Stage 3 `http://showcase.localhost:4110`와 Stage 4 `https://showcase.hwiserver.duckdns.org` 공개는 필수다. v1(`archive/v1-next`, RS-001~009) 보존, App 보류.

R7 승인은 V2-001~013에 한정한다. V2-014는 [현행 기획 판정](../set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md)을 따른다. 2026-12-12 기준 FE 규칙 정본은 `tanstack-start-rule-preset`(React Common Base v1.1 + TS Extension v1.0)이며, HTTP는 GET/POST, API는 `Api` 3-method facade, 폼은 `@myweb/ui/form`, 단위는 `rem` 전용이다. 각 Unit 결과를 보고하고 확인받은 뒤 다음 한 Unit만 진행한다. V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.

## Read Order

1. `docs/frontend-web/modules/index.md`
2. Related module doc (`FE-WEB-START`, `FE-WEB-AUTH`, `FE-WEB-DASHBOARD`, `FE-WEB-PUBLIC`, `FE-WEB-RELEASE`)
3. Related unit doc
4. Mapped `docs/qa/QA-<UNIT_ID>.md`

## Deferred

Do not pull `frontend-app` implementation into Web work until Web + Backend v2 pass final Prove.
