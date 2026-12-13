---
schema_version: hwi.index/v0
id: COMMON-INDEX
type: index
domain: common
name: MyWebTemplate Web+Backend v2 Ready-Set Index
spec_status: set
build_status: active
verification_status: ready_for_go_check
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-12-12
last_verified_at: 2026-12-07
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/**
  - backend/**
entrypoints:
  - /
  - /login
  - /signup
  - /forgot-password
  - /reset-password
  - /dashboard
  - /dashboard/tasks
  - /dashboard/settings
  - /api/bff/$
  - /api/v1
  - /healthz
  - /readyz
interfaces:
  - ALL /api/bff/$
  - GET /healthz
  - GET /readyz
  - POST /api/v1/auth/app/login
  - POST /api/v1/auth/login (retired Web raw-cookie route returns 410)
  - GET /api/v1/dashboard
  - POST /api/v1/dashboard/{dataId}/update
  - POST /api/v1/dashboard/{dataId}/delete
  - GET /api/v1/profile/me
  - POST /api/v1/profile/me/update
  - INTERNAL BffSessionStore
verification:
  - bash -lc "source ./env.sh && python3 scripts/cli/doc_sync_check_pst.py ."
  - bash -lc "source ./env.sh && python3 scripts/cli/qa_case_sync_pst.py ."
  - bash -lc "source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn"
links:
  - myweb-hwi-work-profile
  - FE-WEB-START
  - FE-WEB-PUBLIC
  - FE-WEB-AUTH
  - FE-WEB-DASHBOARD
  - FE-WEB-PLATFORM
  - FE-WEB-RELEASE
  - BE-SAMPLE
  - BE-AUTH
  - BE-DASHBOARD
  - BE-PLATFORM
---

# MyWebTemplate Web+Backend v2 Ready-Set Index

## 1. 서비스 30초 요약

MyWebTemplate는 공개 퍼널, `__Host-sid` BFF 인증, 보호 대시보드, 비동기 API 런타임을 빠르게 조립하기 위한 Web + Backend 템플릿이다. 2026-12-07 v2 클린 교체 결정(2026-12-08 PostgreSQL 17 단일 스토어 개정, 2026-12-12 React Common v1.1 + TS Extension v1.0 표준 채택)에 따라 활성 정본 범위는 `frontend-web/`(TanStack Start + React 19.3 + Compiler 1.0 + `useState`/`useImmer`/`Zustand`)와 `backend/`(uv + Python 3.15 + FastAPI Async + Alembic + PostgreSQL 17 단일 스토어)다.

## 2. 2026-12-07 v2 클린 교체 결정

- 기존 Next.js v1(`fcbccb0`)은 git 태그 `archive/v1-next`로 보존하고, v1 호환·공존·카나리·롤백 계층은 두지 않는다.
- 기존 `RS-001~RS-009` 이력은 `docs/set/READY-SET-COMPLETION-20260604_web-backend-reset.md`에 보존한다.
- 활성 v2 Go-Check 큐는 **총 14개 Unit (`V2-001~V2-013` + 2026-12-12 Step 2 통합 `V2-014` `FE-WEB-START-004`)**이다.
- **Stage 1 PoC 중단선:** `FE-WEB-START-001`~`003`이 실제 프로덕션 빌드로 7개 게이트(`G1`–`G7`)를 전부 통과하기 전에는 Stage 2 Backend v2를 시작하지 않는다.
- `frontend-app/`은 Web + Backend v2 Prove 완료 후 포팅하는 차후 범위로 유지한다.

## 3. 현재 아키텍처 지도

- Frontend Web (`frontend-web/`):
  - `apps/web/`: TanStack Start Lean Core (TS 7 `tsgo`, React 19.3 + Compiler 1.0, `useState`/`useImmer`/SSR 격리 `Zustand`, `rem` 전용 Tailwind v4, Core 입력 6 + UI 16).
  - `packages/ui/`: Core와 Showcase가 소비하는 공통 컴포넌트, `@myweb/ui/form`의 `useAppForm` factory·어댑터, 빌드타임 `base.css`. 앱별 CSS 진입점·런타임·배포는 분리.
  - `packages/api-codegen/`: TS 6.0.3 격리 `@hey-api/openapi-ts` SDK 생성기.
  - `apps/showcase/`: 별도 호스트 데모·카탈로그(확장 8 + rich 3, `components/controls`, `lib/form` `extendForm`, 33개 카탈로그 섹션), Stage 3 `http://showcase.localhost:4110`, Stage 4 필수 `https://showcase.hwiserver.duckdns.org` → `127.0.0.1:4010`.
- Backend (`backend/`): `uv` + Python 3.15(CI 3.14 매트릭스), FastAPI `lifespan`, SQLAlchemy 2.1 async + Alembic, PostgreSQL 17 단일 스토어(rate-limit·hop nonce·멱등성·refresh grace·`__Host-sid` AEAD 암호화 세션; Redis/Valkey 미사용), `pwdlib` Argon2id, PyJWT, Pydantic v2 DTO, 내부 전용 `BffSessionStore` 포트.
- Frontend App (`frontend-app/`): 보류.

## 4. 읽는 순서

1. `AGENTS.md`
2. `docs/hwi-work-profile.md`
3. 이 문서
4. `docs/common-rules.md`
5. `docs/architecture/framework-version-decision.md`
6. `docs/frontend-web/modules/index.md` 또는 `docs/backend/modules/index.md`
7. 관련 module / unit 문서
8. `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
9. `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
10. `docs/set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md`

## 5. 모듈 목록

| Module | 영역 | 설명 |
| --- | --- | --- |
| `FE-WEB-START` | Web | TanStack Start 워크스페이스, BFF/CSRF/CSP, `Api.loadData`/`useGet`/`usePost` facade, React Common v1.1 + TS Extension v1.0 표준, 7개 PoC 게이트(`G1`–`G7`) |
| `FE-WEB-AUTH` | Web | `__Host-sid` BFF 인증, 로그인/가입/비밀번호 재설정·변경, Core 입력/UI |
| `FE-WEB-DASHBOARD` | Web | 보호 대시보드, 업무 CRUD, 보호 설정(System 탭 폐기) |
| `FE-WEB-PUBLIC` | Web | 이번 릴리스 필수 분리 Showcase: `/`·`/sample/**`·`/portfolio`·`/component`, dev/test/prod 모두 fixture-only. |
| `FE-WEB-PLATFORM` | Web | 역사적 v1 플랫폼 기록 (`archive/v1-next` 보존) |
| `FE-WEB-RELEASE` | Web+BE | 로컬 3-way Prove + command, 독립 PASS·별도 승인 후 4종 앱 서비스(+PG 17)·Showcase TLS 운영 컷오버. |
| `BE-PLATFORM` | Backend | `uv`/Py3.15, FastAPI `lifespan`, SQLAlchemy 2.1 async, Alembic, DTO/OpenAPI, CI/재현성 |
| `BE-AUTH` | Backend | 서명 IP, PostgreSQL 17 원자적 rate-limit/nonce/멱등성, Argon2id/PyJWT, Sample PII 차단, 내부 `BffSessionStore` |
| `BE-DASHBOARD` | Backend | 대시보드/프로필 API |
| `BE-SAMPLE` | Backend | 공개 샘플 API (PROD 비등록/쓰기·실데이터 차단) |

## 6. Go-Check 전제

- R7 승인은 V2-001~013에 한정한다. V2-014는 [현행 기획 판정](set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md)을 따른다. 각 Unit 결과를 보고하고 확인받은 뒤 다음 한 Unit만 진행한다.
- Completion의 implementation_ready=true, 최신 독립 최종 리뷰, source freshness, 3개 문서 검사 통과 후에만 Go 가능.
- V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- `/`는 게스트·로그인 모두 HTTP 200 공개 템플릿 소개 랜딩이다. 로그인(`/login`)·대시보드(`/dashboard`) CTA를 제공하고 로그인 상태로 직접 열거나 새로고침해도 `/`에 머문다. 보호 진입은 대시보드 CTA를 누를 때만 세션에 따라 처리한다.
- 모던 클린 및 CSP-safe 라이트/다크 첫 페인트: `docs/frontend-web/page-design-spec.md`.
- Core `apps/web/src/routes/`와 Showcase `apps/showcase/src/routes/`의 **모든 페이지**에 같은 규격을 적용한다. `/`는 routes 바로 아래, 나머지는 각 디렉터리에 `index.tsx`, `-loader.ts`, `-view.tsx`를 둔다. 플랫 페이지는 0개. 페이지가 아닌 `__root.tsx`, 레이아웃 `route.tsx`, `api/**`, `-*` 코로케이션 헬퍼/폴더만 제외한다.
- 3파일 props/loader, `Api` facade, `useAppForm`, `rem`·7섹션 마커, importProtection의 정본: `docs/common-rules.md`·`docs/hwi-work-profile.md`.

## 7. 관련 문서

- `docs/hwi-work-profile.md`
- `docs/architecture/framework-version-decision.md`
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-WEB-BACKEND-SMOKE.md` (v1 역사 전용); 활성 v2는 큐의 14개 `QA-<UNIT_ID>.md` (`V2-001~V2-014`).
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-COMPLETION-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-FE-WEB-START-004.md` (2026-12-12 React Common v1.1 + TanStack Start v1.0 통합 시나리오)
- `docs/set/READY-SET-COMPLETION-20260604_web-backend-reset.md` (historical v1 archive)
