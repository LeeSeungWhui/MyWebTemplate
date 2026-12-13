---
id: FE-WEB-START
type: module
domain: frontend-web
name: TanStack Start v2 Core & PoC Gates
spec_status: set
build_status: implemented
verification_status: check_passed
priority: P0
source_of_truth: docs
owner: myweb-template
updated_at: 2026-12-13
last_verified_at: 2026-12-13
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/package.json
  - frontend-web/pnpm-workspace.yaml
  - frontend-web/packages/api-codegen/**
  - frontend-web/apps/web/**
entrypoints:
  - /
  - /login
  - /dashboard/tasks
  - /api/bff/$
interfaces:
  - ALL /api/bff/$
  - POST /api/v1/auth/login
  - GET /api/v1/dashboard
verification:
  - docs/qa/QA-FE-WEB-START-001.md
  - docs/qa/QA-FE-WEB-START-002.md
  - docs/qa/QA-FE-WEB-START-003.md
  - docs/qa/QA-FE-WEB-START-004.md
links:
  - FE-WEB-START-001
  - FE-WEB-START-002
  - FE-WEB-START-003
  - FE-WEB-START-004
---

# TanStack Start v2 Core & PoC Gates

Owns the TS 7/6 workspace, per-request SSR/CSRF/CSP/BFF, G1–G7, and the React Common v1.1 + TanStack Start v1.0 standard (`tanstack-start-rule-preset`). Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다. `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다. `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 `await Api.loadData(context, optionsFactory, params?)`로 preload하고 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 생성 factory와 뷰 Query는 같은 key를 공유한다. 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지. 표시 상태는 `useState`(스칼라)와 `useImmer`(중첩·목록·dialog/expansion)로, 화면 간 클라이언트 상태는 Zustand `createStore` + Provider로 SSR 요청마다 격리한다(`TS-05`). Valtio `useEasyObjRef`/`useEasyListRef`/`bind`는 2026-12-12 제거됐다. 안정 id 기반 수정·IME 바인딩·비관련 뷰 재렌더 억제는 TC-RCTS-001·006 수동/AST 및 상호작용 증거로 확인한다.

Stage 2 Backend v2 (`BE-PLATFORM-002`+) must not begin until `FE-WEB-START-001`~`003` pass `G1`–`G7` against real production builds. `FE-WEB-START-004` then fixes the React Common v1.1 + TanStack Start v1.0 standard for the whole Web workspace.

모듈 상태는 네 Unit의 공통 완료 단계인 Check를 표시한다. 2026-12-13 [FE-WEB-START-004 인수 결과](../../qa/QA-FE-WEB-START-004.md#batch-9)는 격리 Prove 9/9 PASS다. 이전 세 Unit의 실행 당시 판정은 유지한다.

Included units:

- `FE-WEB-START-001`: `frontend-web/` Start workspace clean cutover, single profile, and TS 7 / TS 6 codegen isolation (`G6`).
- `FE-WEB-START-002`: `start.ts` CSRF/CSP nonce, per-request `router.tsx`, strict BFF (2026-12-12 superseded: Valtio `useEasyObjRef`/`useEasyListRef`/`bind`), and representative login→tasks→filter→reload→logout flow (`G1`–`G5`).
- `FE-WEB-START-003`: Production build adapter benchmark (Nitro vs srvx) and full `G1`–`G7` Go/No-Go gate closure.
- `FE-WEB-START-004`: React Common Base v1.1 (`RC-00`–`RC-29`) + TanStack Start Extension v1.0 (`TS-01`–`TS-10`) integration — GET/POST-only HTTP, `Api.loadData`/`useGet`/`usePost` facade, central `{code,message}` alarms and BFF safe error projection, shared `useAppForm` (+`extendForm`), `useState`/`useImmer`/SSR-isolated Zustand, `rem`-only styling with mandatory 7-section markers, and CI/profile/doc/QA synchronization.
