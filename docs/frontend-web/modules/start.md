---
id: FE-WEB-START
type: module
domain: frontend-web
name: TanStack Start v2 Core & PoC Gates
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
links:
  - FE-WEB-START-001
  - FE-WEB-START-002
  - FE-WEB-START-003
---

# TanStack Start v2 Core & PoC Gates

Owns the TS 7/6 workspace, per-request SSR/CSRF/CSP/BFF, G1–G7. Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다. `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다. `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 생성 SDK `*Options()`를 뷰의 Query와 공유하고 `await context.queryClient.ensureQueryData(...)` 후 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지. `TSTART-FE-036`: `const [<base>, <base>Ref] = useEasyObjRef(...)` + `const <base>Obj = <base>Ref.current` (`ui`, `uiRef`, `uiObj`); `const [<base>, <base>Ref] = useEasyListRef(...)` + `const <base>List = <base>Ref.current` (`task`, `taskRef`, `taskList`). 렌더는 snapshot, 이벤트 쓰기는 mutable alias, 초기값 factory·1단계 keyof 바인딩·안정 id 기반 수정. 호스트 036은 튜플과 선언된 ref.current alias의 이름을 판정한다. alias 선언의 존재·실제 쓰기·IME 바인딩은 TC-ROUTE-001 수동/AST 및 상호작용 증거로 확인한다.

Stage 2 Backend v2 (`BE-PLATFORM-002`+) must not begin until all three units in this module pass `G1`–`G7` against real production builds.

Included units:

- `FE-WEB-START-001`: `frontend-web/` Start workspace clean cutover, single profile, and TS 7 / TS 6 codegen isolation (`G6`).
- `FE-WEB-START-002`: `start.ts` CSRF/CSP nonce, per-request `router.tsx`, strict BFF, `useEasyObjRef`/`useEasyListRef`/`bind`, and representative login→tasks→filter→reload→logout flow (`G1`–`G5`).
- `FE-WEB-START-003`: Production build adapter benchmark (Nitro vs srvx) and full `G1`–`G7` Go/No-Go gate closure.
