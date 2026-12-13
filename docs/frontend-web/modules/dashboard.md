---
id: FE-WEB-DASHBOARD
type: module
domain: frontend-web
name: Web Dashboard Workbench (v2 TanStack Start)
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
  - frontend-web/apps/web/src/routes/_protected/dashboard/index.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/-loader.ts
  - frontend-web/apps/web/src/routes/_protected/dashboard/-view.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/tasks/index.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-loader.ts
  - frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-view.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/settings/index.tsx
  - frontend-web/apps/web/src/routes/_protected/dashboard/settings/-loader.ts
  - frontend-web/apps/web/src/routes/_protected/dashboard/settings/-view.tsx
  - frontend-web/apps/web/src/routes/_protected/route.tsx
  - frontend-web/apps/web/src/styles/app.css
  - frontend-web/apps/web/src/lib/theme.ts
  - frontend-web/apps/web/src/server/theme.server.ts
  - frontend-web/apps/web/src/features/dashboard/**
  - frontend-web/apps/web/src/features/tasks/**
  - frontend-web/apps/web/src/features/settings/**
entrypoints:
  - /dashboard
  - /dashboard/tasks
  - /dashboard/settings
interfaces:
  - GET /api/v1/dashboard
  - GET /api/v1/dashboard/stats
  - GET /api/v1/dashboard/{dataId}
  - POST /api/v1/dashboard
  - POST /api/v1/dashboard/{dataId}/update
  - POST /api/v1/dashboard/{dataId}/delete
  - GET /api/v1/profile/me
  - POST /api/v1/profile/me/update
  - POST /api/v1/auth/password-change
verification:
  - docs/qa/QA-FE-WEB-DASHBOARD-002.md
  - TC-VDASH-001
  - TC-VDASH-002
  - TC-VDASH-003
  - TC-VDASH-004
  - TC-VAUTH-005
  - TC-THEME-001
  - TC-ROUTE-001
  - TC-ROUTE-002
links:
  - FE-WEB-DASHBOARD-001
  - FE-WEB-DASHBOARD-002
---

# Web Dashboard Workbench (v2 TanStack Start)

Owns three protected 3-file pages, task CRUD, profile/notification/password settings (System tab/sample PII removed), 2-user isolation and Korean IME/URL state. 공유 테마로 CTA 실제 도착·새 탭·보호 SSR 첫 페인트를 검증한다(`TC-VAUTH-005`, `TC-THEME-001`, `TC-ROUTE-001/002`).

공통 셸 헤더는 최소 64px이며 좁은 폭에서 내용에 맞춰 줄바꿈된다. 320px / 768px / 1280px / 1468px 너비에서 검수한다. 보호 셸은 셸 안에 사이드바와 본문을 담는 바깥 그리드를 두고 본문은 왼쪽에 정렬한다. 공개/보호 셸의 `ThemeToggle`은 자동(OS)·라이트·다크 중 선택하며 [TC-THEME-001](../../ops/qa-master-test-cases.md#tc-theme-001)로 검증한다.

Historical Next.js v1 proof (`FE-WEB-DASHBOARD-001`) is archived at `archive/v1-next`. `frontend-app/**` stays deferred.

2026-12-12 표준: tasks/settings 상태는 `useImmer`(중첩·목록·dialog·expansion)와 `useState`(스칼라), 폼은 `@myweb/ui/form` `useAppForm` + Zod `parse()`, loader는 `Api.loadData`, 조회·쓰기는 `Api.useGet`/`Api.usePost`, 공개 HTTP는 GET/POST(`/{id}/update`, bodyless `/{id}/delete`)다. 오류는 BFF가 투영한 `{code,message,requestId}`를 중앙 알람으로 한 번만 표시한다.

Included units:

- `FE-WEB-DASHBOARD-001`: v1 dashboard workbench (historical `archive/v1-next`).
- `FE-WEB-DASHBOARD-002`: v2 TanStack Start dashboard, tasks CRUD (`/api/v1/dashboard`, `/api/v1/dashboard/stats`, `/api/v1/dashboard/{dataId}`), and protected settings (System tab permanently removed).
