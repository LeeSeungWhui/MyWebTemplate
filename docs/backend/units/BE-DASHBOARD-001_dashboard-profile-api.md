---
id: BE-DASHBOARD-001
type: unit
domain: backend
name: Dashboard Profile API
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-13
last_verified_at: 2026-07-11
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/router/DashboardRouter.py
  - backend/router/ProfileRouter.py
  - backend/service/DashboardService.py
  - backend/service/ProfileService.py
entrypoints:
  - /api/v1/dashboard
  - /api/v1/profile/me
interfaces:
  - GET /api/v1/dashboard
  - GET /api/v1/dashboard/stats
  - GET /api/v1/dashboard/{dataId}
  - POST /api/v1/dashboard
  - PUT /api/v1/dashboard/{dataId}
  - DELETE /api/v1/dashboard/{dataId}
  - GET /api/v1/profile/me
  - PUT /api/v1/profile/me
verification:
  - TC-BEDASH-001~004
links:
  - BE-DASHBOARD
  - FE-WEB-DASHBOARD
  - QA-WEB-BACKEND-SMOKE
---

# Dashboard Profile API

## 1. 목적
Web dashboard/tasks/settings가 사용할 protected API 계약을 고정한다.

## 2. 사용자 시나리오 한 줄 요약
인증 사용자가 dashboard/profile 데이터를 조회하고 수정한다.

## 3. 현재 상태
Dashboard/Profile router/service의 focused/DB/safe 검증과 독립 Check가 완료되어 historical `prove_pass`로 보존된다.

## 4. 목표 상태
인증 가드와 표준 응답 아래 dashboard/profile read/write가 안정적으로 동작한다.

## 5. 포함 범위
dashboard list/detail/create/update/delete, profile read/update.

## 6. 제외 범위
고급 권한, App dashboard, 운영 DB 마이그레이션.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로
`backend/router/DashboardRouter.py`, `backend/router/ProfileRouter.py`, related services.

## 9. 우선 검토할 기존 자산
`docs_old/backend/units/BE-DASHBOARD-*.md`, dashboard/profile pytest.

## 10. 인터페이스
- Dashboard CRUD: `GET /api/v1/dashboard`, `GET /api/v1/dashboard/stats`, `GET /api/v1/dashboard/{dataId}`, `POST /api/v1/dashboard`, `PUT /api/v1/dashboard/{dataId}`, `DELETE /api/v1/dashboard/{dataId}`
- Profile: `GET /api/v1/profile/me`, `PUT /api/v1/profile/me`

## 11. 데이터 / 상태 규칙
인증 사용자 범위의 데이터만 반환하고 requestId를 응답/로그에 연결한다. `userNm`, `notifyEmail`, `notifySms`, `notifyPush`는 `T_USER`에 저장한다. notify 컬럼은 명시적 migration source로 보강하며 profile 요청 경로는 묵시적 DDL을 실행하지 않는다. Dashboard/Profile의 부분 수정은 요청에 포함된 필드만 원자적으로 반영해 서로 다른 동시 변경을 덮어쓰지 않는다. Dashboard 생성은 멱등성 완료 기록과 같은 트랜잭션에서 확정하고 삽입 ID를 확인할 수 없으면 동일 값 후보를 추측하지 않고 실패 처리한다. API 응답은 nullable DB 값을 OpenAPI의 non-null 필드 계약으로 정규화한다.

## 12. 완료 기준
완료 판정은 `TC-BEDASH-001~004`와 Web dashboard cases가 실행 매트릭스에서 PASS 또는 BLOCKED/FAIL로 명확히 판정될 때만 가능하다.

## 13. 검증
Backend pytest, Web dashboard smoke, API error response review, Go smoke 실행 매트릭스.

## 14. 리뷰 중점
인증 가드, owner scope, 원자적 부분 수정, 멱등성 트랜잭션, nullable 응답 정규화, 명시적 schema migration, delete affected rows, 표준/OpenAPI 에러.

## 15. 예외 / 에러 / 엣지 케이스
미인증, 권한 오류, 없는 ID, invalid payload, DB 실패.

## 16. 실행 계약
FE-WEB-DASHBOARD와 함께 fixture를 맞춘 뒤 Go-Check한다.

## 17. 결정 로그
2026-06-04: Web dashboard 완성을 App dashboard보다 우선한다.
2026-06-22: Profile notify settings are DB-backed user preferences on `T_USER`; previous process-local memory storage is removed.
2026-07-11: Profile request-time DDL을 금지하고 명시적 migration source를 사용한다. Dashboard/Profile disjoint patch는 stale snapshot 병합 없이 저장하고, idempotency completion은 생성 트랜잭션에 포함한다.

- 2026-12-12 현재 이 Unit은 **역사 기록**이다. 활성 HTTP/DTO·오류 계약의 정본은 `BE-PLATFORM-004`이며, 공개 operation은 GET/POST만 쓴다(`FE-WEB-START-004`). 아래 v1 시점의 `PUT`/`DELETE` 목록은 그 당시 증거로 보존한다.

## 18. 관련 문서
`BE-DASHBOARD`, `FE-WEB-DASHBOARD`, `QA-WEB-BACKEND-SMOKE`.
