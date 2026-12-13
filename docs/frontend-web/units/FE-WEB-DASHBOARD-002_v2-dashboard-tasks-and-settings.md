---
id: FE-WEB-DASHBOARD-002
type: unit
domain: frontend-web
name: v2 Protected Dashboard, Tasks CRUD & Settings (System Tab Removed)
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
  - PUT /api/v1/dashboard/{dataId}
  - DELETE /api/v1/dashboard/{dataId}
  - GET /api/v1/profile/me
  - PUT /api/v1/profile/me
  - POST /api/v1/auth/password-change
verification:
  - docs/qa/QA-FE-WEB-DASHBOARD-002.md
  - TC-VDASH-001, TC-VDASH-002, TC-VDASH-003, TC-VDASH-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-001, TC-ROUTE-002
links:
  - FE-WEB-DASHBOARD
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# FE-WEB-DASHBOARD-002: v2 Protected Dashboard, Tasks CRUD & Settings (System Tab Removed)

## 1. 목적

TanStack Start 기반 보호 대시보드(`/dashboard`), 업무 CRUD(`/dashboard/tasks`, 실제 BE 계약 `/api/v1/dashboard`, `/api/v1/dashboard/stats`, `/api/v1/dashboard/{dataId}` 사용), 보호 설정(`/dashboard/settings` — System 탭·sample PII 경로 영구 제거, 프로필·알림·비밀번호 변경만 유지)을 구현하고 전체 로그인→대시보드→로그아웃 세션 회귀까지 닫는다.

## 2. 사용자 시나리오 한 줄 요약

인증된 사용자가 대시보드 요약·업무 생성/수정/삭제/필터·프로필 수정·비밀번호 변경을 수행하며, 다른 계정의 데이터 접근은 차단되고 `?tab=system` 요청은 `profile`로 정규화된다.

## 3. 현재 상태

Stage 1 PoC의 읽기 전용 `/dashboard/tasks` 프로토타입만 존재한다.

## 4. 목표 상태

대시보드·업무 CRUD·보호 설정(System 탭 제거) 전면 구현, 2계정 소유권 격리·URL 상태·한글 IME·비밀번호 변경 후 전체 세션 무효화 및 `/login` 복귀(`TC-VDASH-001~004`) 통과.

## 5. 포함 범위

- 레이아웃 인프라 `src/routes/_protected/route.tsx`(v2 모던 클린 대시보드 셸 + 자동(OS)·라이트·다크 `ThemeToggle`)와 별개로, 페이지마다 3파일: `src/routes/_protected/dashboard/{index.tsx,-loader.ts,-view.tsx}`, `src/routes/_protected/dashboard/tasks/{index.tsx,-loader.ts,-view.tsx}`, `src/routes/_protected/dashboard/settings/{index.tsx,-loader.ts,-view.tsx}`
- 공통 셸 헤더는 최소 64px이며 좁은 폭에서 내용에 맞춰 줄바꿈된다. 320px / 768px / 1280px / 1468px 너비에서 검수한다. 보호 셸은 셸 안에 사이드바와 본문을 담는 바깥 그리드를 두고 본문은 왼쪽에 정렬한다.
- `src/features/{dashboard,tasks,settings}/`: TanStack Query + Router `validateSearch` + TanStack Form Zod `schema.parse()` + `useEasyObjRef`/`useEasyListRef`
- 실제 백엔드 API 계약(`/api/v1/dashboard`, `/api/v1/dashboard/stats`, `/api/v1/dashboard/{dataId}`, `/api/v1/profile/me`, `/api/v1/auth/password-change`) 연동
- 보호 설정에서 System 탭 및 공개 sample 호출 완전 제거, `?tab=system` → `profile` 정규화
- 비밀번호 변경(최소 8자, 현재 비밀번호 불일치, 확인 일치, 로딩 중 중복 제출 차단, 성공 후 전체 세션 무효화·쿠키 정리 및 `/login` 복귀) 및 전체 세션 순환(`TC-VDASH-001~004`)

## 6. 제외 범위

- Showcase 샘플·차트·에디터·PDF 뷰어 (`FE-WEB-PUBLIC-002` 담당)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `frontend-web/apps/web/src/routes/_protected/dashboard/index.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/-loader.ts`
- `frontend-web/apps/web/src/routes/_protected/dashboard/-view.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/index.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-loader.ts`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-view.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/settings/index.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/settings/-loader.ts`
- `frontend-web/apps/web/src/routes/_protected/dashboard/settings/-view.tsx`
- `frontend-web/apps/web/src/routes/_protected/route.tsx`
- `frontend-web/apps/web/src/styles/app.css`
- `frontend-web/apps/web/src/lib/theme.ts`
- `frontend-web/apps/web/src/server/theme.server.ts`
- `frontend-web/apps/web/src/features/dashboard/**`
- `frontend-web/apps/web/src/features/tasks/**`
- `frontend-web/apps/web/src/features/settings/**`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-FE-WEB-DASHBOARD-002.md`

## 10. 인터페이스

- `GET /api/v1/dashboard`
- `GET /api/v1/dashboard/stats`
- `GET /api/v1/dashboard/{dataId}`
- `POST /api/v1/dashboard`
- `PUT /api/v1/dashboard/{dataId}`
- `DELETE /api/v1/dashboard/{dataId}`
- `GET /api/v1/profile/me`
- `PUT /api/v1/profile/me`
- `POST /api/v1/auth/password-change`

## 11. 데이터 / 상태 규칙

- 목록 수정은 `id` 기반 탐색으로 수행하고 정렬 표시는 `toSorted()`를 사용한다.
- 업무/프로필 수정 성공 시 관련 TanStack Query 키를 정확히 무효화한다.
- 보호 설정 화면에서 `/api/v1/sample/*` 호출은 0건이다.
- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- `index.tsx`는 `export const Route`만 export한다. 기본은 얇은 래퍼가 타입이 정해진 props를 뷰로 전달하는 방식이다. 라우터 훅이 많은 뷰만 `getRouteApi`를 쓰고 인자는 URL 추측값이 아니라 형제 `createFileRoute`의 정확한 route ID와 일치해야 한다.
- `-loader.ts`는 클라이언트 안전하다. 원격 데이터가 있으면 생성 SDK `*Options()`를 뷰의 Query와 공유하고 `await context.queryClient.ensureQueryData(...)` 후 데이터 대신 `void`를 반환한다(비동기 `Promise<void>`; fire-and-forget 금지). 정적 랜딩·픽스처도 파일은 있지만 불필요한 조회는 만들지 않는다. `server/**`, `*.server.*`, `./-view` import 금지.
- `-view.tsx`는 `./index`를 import하지 않는다. `TSTART-FE-032`: 빈 섹션은 생략 가능하지만 뷰에 번호·한글 라벨 마커가 최소 1개 있어야 한다(형식 예: `/* 7. 렌더링 ==== */`). 존재하는 마커는 `1. 상수 → 2. 서버 데이터 → 3. UI·폼 → 4. 커스텀 훅 → 5. 함수 → 6. useEffect → 7. 렌더링` 중 정확한 번호·철자·오름차순·중복 없음(8~10 금지). 선언 종류·가독성은 `TC-ROUTE-001`에서 수동 대조한다.
- SSR/브라우저 API transport 분기는 `src/lib/api/client.ts`의 `createIsomorphicFn` 한 곳뿐이다. 각 앱 `vite.config.ts`의 Start `importProtection: { behavior: 'error', client: { files: ['**/*.server.*', '**/server/**'] } }`, 서버 파일의 `import '@tanstack/react-start/server-only'`를 강제한다. 정적 Showcase에 Core transport나 세션/BFF를 새로 연결하지 않는다.
- `TSTART-FE-036`: `const [<base>, <base>Ref] = useEasyObjRef(...)` + `const <base>Obj = <base>Ref.current` (`ui`, `uiRef`, `uiObj`); `const [<base>, <base>Ref] = useEasyListRef(...)` + `const <base>List = <base>Ref.current` (`task`, `taskRef`, `taskList`). 렌더는 snapshot, 이벤트 쓰기는 mutable alias, 초기값 factory·1단계 keyof 바인딩·안정 id 기반 수정. 호스트 036은 튜플과 선언된 ref.current alias의 이름을 판정한다. alias 선언의 존재·실제 쓰기·IME 바인딩은 TC-ROUTE-001 수동/AST 및 상호작용 증거로 확인한다.

## 12. 완료 기준

- AC-01: `/dashboard` 요약/최근 항목 및 강제 실패 시 안전 오류 UI(`code`/`requestId`, 민감 본문 비노출)가 동작한다. → TC-VDASH-001 ([시나리오](../../qa/QA-FE-WEB-DASHBOARD-002.md#ac-01))
- AC-02: `/dashboard/tasks` 생성·조회·수정·삭제(`/api/v1/dashboard`, `/api/v1/dashboard/{dataId}`)·URL 필터·페이지네이션·한글 IME 입력이 새로고침 후에도 일관되게 동작한다. → TC-VDASH-002 ([시나리오](../../qa/QA-FE-WEB-DASHBOARD-002.md#ac-02))
- AC-03: 2계정 소유권 격리(A의 업무를 B가 조회/수정/삭제 불가)와 전체 로그인→대시보드/설정 탐색→로그아웃 재차단이 검증된다. → TC-VDASH-002, TC-VDASH-003 ([시나리오](../../qa/QA-FE-WEB-DASHBOARD-002.md#ac-03))
- AC-04: `/dashboard/settings`에 System 탭이 없고 `?tab=system`이 `profile`로 정규화되며, 프로필 저장 시 sample API 호출이 0건이다. → TC-VDASH-003 ([시나리오](../../qa/QA-FE-WEB-DASHBOARD-002.md#ac-04))
- AC-05: 비밀번호 변경 검증/포커스/중복 제출 차단/원자적 세션 무효화/`429` rate-limit 및 `/login` 복귀(`TC-VDASH-004`)가 통과한다. → TC-VDASH-004 ([시나리오](../../qa/QA-FE-WEB-DASHBOARD-002.md#ac-05))
- AC-06: Core 랜딩의 대시보드 CTA는 세션 상태와 무관하게 `/dashboard`를 가리킨다. 게스트는 보호 진입 시 안전한 복귀 경로를 가진 로그인 화면으로 이동하고, 회원은 대시보드로 진입한다. 공개/보호 셸의 자동(OS)·라이트·다크 키보드 선택, 눌림·포커스·대비 및 tasks/settings 이동·새 탭·새로고침 후 첫 페인트와 hydration의 일치를 확인한다. 보호 화면은 64px 헤더 아래 같은 셸의 바깥 그리드에 사이드바와 왼쪽 정렬 본문을 둔다. → TC-VAUTH-005, TC-THEME-001 ([시나리오](../../qa/QA-FE-WEB-DASHBOARD-002.md#ac-06))
- AC-07: 보호 layout은 인프라로 두고 dashboard·tasks·settings 세 페이지는 각 3파일을 전수 대조한다. 요청별 Query, SDK Options, void loader, 타입 props 기본/형제 ID, 뷰의 최소 1개 한글 섹션 마커·순서·Easy 명명이 일치한다. Core smoke: web-quality, web-test, web-compiler-check (@myweb/web run compiler:check). V2-010에서는 아직 Showcase를 요구하지 않는다. → TC-ROUTE-001, TC-ROUTE-002 ([시나리오](../../qa/QA-FE-WEB-DASHBOARD-002.md#ac-07))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && pnpm -C frontend-web --filter @myweb/web exec biome check . && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run compiler:check
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
- QA 시나리오: `docs/qa/QA-FE-WEB-DASHBOARD-002.md` (TC-VDASH-001, TC-VDASH-002, TC-VDASH-003, TC-VDASH-004, TC-VAUTH-005, TC-THEME-001, TC-ROUTE-001, TC-ROUTE-002)
- Prove 기대: 실제 프로덕션 빌드 + Computer Use로 대시보드·업무 CRUD·설정·비밀번호 변경·2계정 격리 PASS.

## 14. 리뷰 중점

- `/api/v1/dashboard` 및 `/api/v1/dashboard/{dataId}` 실제 백엔드 계약 100% 일치 여부
- `?tab=system` 정규화 및 sample API 호출 0건 보장
- 비밀번호 변경 성공 직후 캐시/세션 잔존 없이 `/login` 이동

## 15. 예외 / 에러 / 엣지 케이스

- 빈 업무 목록, 장기 한글 제목/설명, 동시 저장 클릭(idempotency + 버튼 disable)

## 16. 실행 계약

- 단계: Stage 3 (`V2-010`, queue order `10`)
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/fe-web-dashboard-002/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: v1 역사 TC(`TC-DASH-001~004`) 보존을 위해 v2 대시보드 전용 `TC-VDASH-001~004`로 분리 확정.
- 2026-12-08: `FE-WEB-AUTH-004` (`V2-009`) Check R1 P2 인계 묶음 반영 — ① **P2-5:** `src/routes/_protected/route.tsx`의 중복 `<header>` 배너를 제거해 루트 헤더와 1개 랜드마크로 통합. ② **P2-2:** 세션 저장소 503 장애 시 공개 랜딩 `/`은 HTTP 200 + 안전 배너 유지(AC-07), 보호 경로는 503 + `__Host-sid` 보존 유지(AC-05). ③ **P2-3/P2-4:** `Input`/`Textarea`/`Select` `aria-describedby` ID 병합 및 `Input.tsx` 한글 IME `keyCode === 229` 보강. ④ **P2-6:** `bffTransport.server.ts` `/auth/session` 429 `copyRetryAfter` 추가. ⑤ **P2-1/P2-9:** `coreComponents.test.tsx` 합성 `cancel` 테스트명 정정, `authPolicy.test.ts`·`coreComponents.test.tsx` HWI 헤더 추가, 빈 `frontend-web/apps/web/adapters/` 디렉터리 제거, 그리고 `/dashboard/tasks`·`/dashboard/settings`의 실제 브라우저 오버레이(Modal/Confirm/Toast) Escape·포커스 복구 스모크 포함.
- 2026-12-08: `FE-WEB-DASHBOARD-002` (`V2-010`) 독립 Check R1 PASS (`P0 0 / P1 0 / P2 1`, `ready_for_prove: yes`, `output/review/20261208-v2-010-fe-web-dashboard-002-check-review.md`). V2-009 인계 7건 전원 해소, Core 8페이지 3파일 규격·Compiler 8/8·TLS 스모크 4/4·룰게이트 3종 0/0/0 확인. 비차단 `P2-1`(비밀번호 변경 실패 시 `Set-Cookie` 부재 회귀 단언 추가) 및 Core BFF 미사용 `/api/v1/sample/*` 허용목록 정리는 `FE-WEB-PUBLIC-002` (`V2-011`)로 인계.

- 2026-12-12: tasks/settings 상태는 `useImmer`(중첩·목록·dialog·expansion)와 `useState`(스칼라)로, 폼은 `@myweb/ui/form` `useAppForm`으로, 공개 HTTP는 GET/POST(`/{id}/update`, bodyless `/{id}/delete`)로 전환됐다. Valtio Easy 계약은 superseded이며 활성 계약은 `FE-WEB-START-004`다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-DASHBOARD-002.md`
