---
id: BE-PLATFORM-004
type: unit
domain: backend
name: Pydantic v2 DTO Migration, OpenAPI SSOT, BE Rule-Gate 0/0/0 & FE SDK Sync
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
  - backend/dto/**
  - backend/router/**
  - backend/lib/JsonPayloadRoute.py
  - backend/lib/Config.py
  - backend/lib/Database.py
  - backend/lib/Response.py
  - backend/query/runtimeState.sql
  - backend/query/dashboard.sql
  - backend/service/CommonService.py
  - backend/service/DashboardService.py
  - backend/server.py
  - backend/config.example.ini
  - backend/ty-baseline.json
  - docs/contracts/api-v1.openapi.json
  - frontend-web/packages/api-codegen/export-openapi.py
  - frontend-web/apps/web/src/router.tsx
  - frontend-web/apps/web/src/lib/api/generated/**
entrypoints:
  - /api/v1/profile/me
  - /api/v1/dashboard
  - /api/v1/auth/login
interfaces:
  - docs/contracts/api-v1.openapi.json
verification:
  - docs/qa/QA-BE-PLATFORM-004.md
  - TC-BEASYNC-008, TC-BEASYNC-009, TC-ROUTE-002
links:
  - BE-PLATFORM
  - COMMON-INDEX
  - myweb-hwi-work-profile
---

# BE-PLATFORM-004: Pydantic v2 DTO Migration, OpenAPI SSOT, BE Rule-Gate 0/0/0 & FE SDK Sync

## 1. 목적

Profile → Dashboard → Auth → Sample·Platform 순으로 모든 라우터를 Pydantic v2 DTO로 전환하고, `SampleRouter.py`/`DashboardRouter.py` 위반까지 모두 해소해 **Backend+DB 프리셋 `--all --fail-on-warn` 0/0/0을 최종 달성**하며, 수동 `OpenAPI.py` 제거 후 `docs/contracts/api-v1.openapi.json` ↔ FE SDK 및 PoC 호출처(`tsgo`)까지 동기화한다.

## 2. 사용자 시나리오 한 줄 요약

FastAPI 라우터 DTO에서 생성된 `docs/contracts/api-v1.openapi.json`으로 FE `@myweb/api-codegen`을 실행하면 diff 0이고, `apps/web`의 `tsgo --noEmit`과 Backend+DB 전체 `hwi-rule-gate --all`이 모두 0/0/0으로 통과한다.

## 3. 현재 상태

라우터들이 수동 `readJsonPayloadDict`와 수동 작성 `backend/lib/OpenAPI.py`에 의존하며 `SampleRouter.py`/`DashboardRouter.py`에 잔여 룰게이트 위반이 남아 있다.

## 4. 목표 상태

전 라우터 Pydantic v2 DTO 적용, 기존 응답 envelope 및 422 마스킹 보존, `OpenAPI.py` 제거, `api-v1.openapi.json` ↔ FE SDK diff 0, FE `tsgo --noEmit` 0 error, Backend+DB 프리셋 `--all --fail-on-warn` 0/0/0.

## 5. 포함 범위

- `backend/dto/` 패키지 신설(Profile, Dashboard, Auth, Sample, Platform 요청/응답 DTO)
- `backend/router/{ProfileRouter,DashboardRouter,AuthRouter,SampleRouter,CommonRouter}.py` 및 `backend/lib/Response.py` 전환 + `SampleRouter.py`/`DashboardRouter.py` 잔여 `FASTAPI-BE-*` 위반 해소
- `backend/server.py` 422 핸들러 마스킹(`input`/`ctx`/비밀번호 제거, `AUTH_422_INVALID_INPUT` vs `VALID_422_REQUEST`, `rememberMe` `StrictBool`) 보존
- `backend/lib/OpenAPI.py` 제거, `docs/contracts/api-v1.openapi.json` 정본 갱신, FE `api-codegen` 재생성 및 `apps/web` 기존 PoC 호출처 타입 동기화(`tsgo --noEmit` 0 error)
- `hwi-rule-gate --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn` 0/0/0 최종 달성

## 6. 제외 범위

- 공개 `/api/v2` 경로 복제 (기존 `/api/v1/*` 및 비밀번호 reset alias·App JSON 계약 보존)

## 7. 필수 규칙 문서

- `AGENTS.md`
- `docs/hwi-work-profile.md`
- `docs/common-rules.md`
- `docs/architecture/framework-version-decision.md`
- `/home/hwi/.omp/agent/skills/hwi-work-harness/references/tanstack-start-frontend-rule-preset.md` (FE) / `fastapi-backend-rule-preset` · `db-naming-rule-preset` (BE)

## 8. 관련 코드 경로

- `backend/dto/**`
- `backend/router/**`
- `backend/lib/Response.py`
- `backend/server.py`
- `docs/contracts/api-v1.openapi.json`
- `frontend-web/apps/web/src/lib/api/generated/**`
- `frontend-web/apps/web/src/features/**`
- `frontend-web/apps/web/src/routes/login/index.tsx`
- `frontend-web/apps/web/src/routes/login/-loader.ts`
- `frontend-web/apps/web/src/routes/login/-view.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/index.tsx`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-loader.ts`
- `frontend-web/apps/web/src/routes/_protected/dashboard/tasks/-view.tsx`
- `frontend-web/apps/web/src/lib/api/client.ts`

## 9. 우선 검토할 기존 자산

- git 태그 `archive/v1-next` (`fcbccb0`) 내 대응 v1 라우트·컴포넌트·테스트
- `docs/ops/qa-master-test-cases.md`
- `docs/qa/QA-BE-PLATFORM-004.md`

## 10. 인터페이스

- `docs/contracts/api-v1.openapi.json`

## 11. 데이터 / 상태 규칙

- 응답 envelope 규격(`status`, `message`, `result`, `count?`, `code?`, `requestId`)과 `204` 빈 body를 100% 보존한다.
- 422 validation 오류 응답에 사용자 비밀번호 원문이나 내부 스택 정보가 절대 포함되지 않는다.
- **2026-12-12 HTTP 계약(현행 정본):** 공개 업무 operation은 `GET`/`POST`만이다. 갱신은 `POST /api/v1/dashboard/{dataId}/update`, `POST /api/v1/profile/me/update`, `POST /api/v1/sample/tasks/{taskId}/update`, `POST /api/v1/sample/admin/users/{userId}/update`, `POST /api/v1/sample/admin/settings/update`, 삭제는 bodyless `POST /api/v1/dashboard/{dataId}/delete`·`POST /api/v1/sample/tasks/{taskId}/delete`다. `PUT`/`PATCH`/`DELETE` 업무 operation은 0개이고, private `/internal/bff-session/*`는 이미 POST, health/ready는 GET이다.
- **2026-12-12 오류 정본:** `ServiceError`의 승인 status/code/message만 노출하고 알 수 없는 예외는 정제된 `500`으로 대체한다. 422는 도메인 코드(`AUTH_/DASH_/SAMPLE_422_INVALID_INPUT`, `VALID_422_REQUEST`)를 보존하고 raw `input`/`ctx`를 싣지 않는다. BFF는 이 `{code,message,requestId}`만 새 응답으로 투영하며 임의 메시지·여백 detail은 승인된 상태 fallback으로 바꾼다.

## 12. 완료 기준

- AC-01: Profile/Dashboard/Auth/Sample/Platform 전 라우터가 Pydantic v2 요청·응답 모델과 `responses=` 정의를 사용한다. → TC-BEASYNC-008 ([시나리오](../../qa/QA-BE-PLATFORM-004.md#ac-01))
- AC-02: `backend/lib/OpenAPI.py`가 제거되고 FastAPI 생성 스키마가 `docs/contracts/api-v1.openapi.json`에 저장된다. → TC-BEASYNC-009 ([시나리오](../../qa/QA-BE-PLATFORM-004.md#ac-02))
- AC-03: 응답 envelope·422 마스킹·비밀번호 reset alias·App JSON 계약 회귀 테스트와 `hwi-rule-gate --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn` 0/0/0이 모두 통과한다. → TC-BEASYNC-008 ([시나리오](../../qa/QA-BE-PLATFORM-004.md#ac-03))
- AC-04: FE `verify-generated` diff 0 및 `apps/web` `tsgo --noEmit` 0 error로 FE 사용처 호환성이 확인된다(G6). → TC-BEASYNC-009, TC-ROUTE-002 ([시나리오](../../qa/QA-BE-PLATFORM-004.md#ac-04))

## 13. 검증

- Go smoke (저장소 루트의 Bash):

```bash
source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest tests/test_openapi_contract.py tests/test_response.py tests/test_dashboard_profile_hardening.py && cd .. && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn && pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit
```
- Rule gate: `source ./env.sh && python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset fastapi-backend-rule-preset --preset db-naming-rule-preset --all --fail-on-warn`
- QA 시나리오: `docs/qa/QA-BE-PLATFORM-004.md` (TC-BEASYNC-008, TC-BEASYNC-009, TC-ROUTE-002)
- Prove 기대: OpenAPI 계약 테스트 + 422 마스킹 + BE+DB rule-gate `--all` 0/0/0 + FE SDK 생성 diff 0 + FE tsgo PASS.

## 14. 리뷰 중점

- 기존 `rememberMe` strict bool 검증(`StrictBool`) 및 422 마스킹 보존 여부
- BE+DB 프리셋 `--all --fail-on-warn` 0/0/0 실제 달성 여부(suppression 남용 금지)
- FE 생성 SDK 갱신 후 기존 PoC 코드가 `tsgo --noEmit`을 0 error로 통과하는지

## 15. 예외 / 에러 / 엣지 케이스

- 빈 JSON body 또는 잘못된 Content-Type 요청 시 기존과 동일한 안전 400/415/422 코드 반환

## 16. 실행 계약

- 단계: Stage 2 (`V2-007`, queue order `7`)
- 소유 경계: 단일 `coder` 워커 → 독립 `reviewer` 검토 → 메인 수용
- 보고 경계: V2-001~V2-013 매 Unit 완료 시 결과·검증 증거·독립 Check 판정·잔여 위험을 사용자에게 보고하고 확인한 뒤에만 다음 Unit으로 진행한다. 마지막 Unit도 최종 결과를 보고한다. 운영 컷오버는 별도 명시 승인이 필요하다.
- 산출 증거: `output/go-check/be-platform-004/` 및 Check 리뷰 영수증 (`output/review/`)
- `frontend-app/**` 변경 금지; 승인 없는 운영 배포/live DB 변형/VCS 변형 금지

## 17. 결정 로그

- 2026-12-07: 기존 v1 BE 26건 룰게이트 위반의 최종 0/0/0 클로저 시점을 `BE-PLATFORM-004` 완료 시점으로 정합 확정.
- 2026-12-08: `BE-PLATFORM-002` Check R2 인계(P2-7)로 `docs/contracts/api-v1.openapi.json`의 `/servers` (`http://127.0.0.1:4101`) 동기화를 본 Unit OpenAPI SSOT 재생성 시 함께 갱신.
- 2026-12-08: `BE-PLATFORM-003` Check R2 인계 — 잔여 기존 라우터 진단(`DashboardRouter.py:72`, `SampleRouter.py:106,290`), 수동 `FASTAPI-BE-033` 3건(`Database.py:152-159,186-190`, `DashboardService.py:43-46`) 정리 및 DB 풀 크기(`pool_size`/`max_overflow`/`pool_timeout`) INI 설정화 검토.
- 2026-12-08: `BE-AUTH-004` (`V2-006`) Check R2 인계 — ① **R2 `P2-2`:** `backend/query/runtimeState.sql:2,58`의 `clock_timestamp()`·`pg_advisory_xact_lock(2074196001)`을 `DB-NAME-002` 수동 규칙에 맞춰 `CLOCK_TIMESTAMP()`, `PG_ADVISORY_XACT_LOCK(2074196001)`로 대문자화(BE+DB `--all` 0/0/0 마감 시 함께 검증). ② **R2 `P2-3`:** `backend/service/CommonService.py:82-92`의 `/readyz` 설정 오류 분기에서 `db: "down"` 대신 `db: "skipped"`(기존 OpenAPI enum)를 반환하고 `test_runtime_state_policy.py`에 `result.db == "skipped"` 단언을 추가(`/readyz` Pydantic v2 DTO 전환 시 함께 반영).
- 2026-12-08 (Check R1 FAIL → R2 PASS — `output/review/20261208-v2-007-be-platform-004-check-review.md`): 전 라우터 Pydantic v2 DTO 전환, `OpenAPI.py`/`OpenAPIHelpers.py`/`RequestPayloadValidator.py` 제거, `docs/contracts/api-v1.openapi.json` (OpenAPI 3.1.0 / 31경로 / `/servers` `http://127.0.0.1:4101`) 바이트 일치, Starlette `HTTPException` 표준 envelope 및 `ResponseValidationError` PII 로그 차단, `FASTAPI-BE-031`/`033`·DB 풀 INI 설정·V2-006 R2 `P2-2`/`P2-3`·`dashboard.sql` `CHANGES()`·`ty-baseline.json` 33건 정리 완료. 룰게이트 4종 전부 **0/0/0**(`review_candidates` 0, 추가 suppression 0), 승인 PG 17.12 pytest **749/749**, FE `verify-generated` 17파일 diff 0·Biome·ESLint 25/25·`tsgo`·Vitest 13/13·Compiler 0 error 달성. R2 잔여 `P2-A`(`JsonPayloadRoute.py:25` `(ValueError, RecursionError)` 통합) 및 `P2-B`(`test_openapi_contract.py:189` 중첩 깊이 50만+)는 `BE-AUTH-005` (`V2-008`)에 인계.

- 2026-12-12: 공개 HTTP를 GET/POST로 제한하고 7개 operation을 `/{id}/update`·`/{id}/delete` POST로 교체했다. OpenAPI·생성 SDK를 동시에 재생성해 diff 0을 유지하며, 본 Unit이 HTTP/DTO 계약의 단일 정본이다(`FE-WEB-START-004` Batch 2). 오류 envelope는 BFF safe projection과 짝을 이루며 raw 500 본문·Pydantic `input`/`ctx`는 노출하지 않는다.

## 18. 관련 문서

- `docs/index.md`
- `docs/hwi-work-profile.md`
- `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`
- `docs/set/READY-SET-ROW-CLOSURE-MATRIX-20261207_v2-clean-rewrite.md`
- `docs/qa/QA-BE-PLATFORM-004.md`
