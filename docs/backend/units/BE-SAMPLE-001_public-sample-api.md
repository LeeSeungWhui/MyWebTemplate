---
id: BE-SAMPLE-001
type: unit
domain: backend
name: Public Sample API
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-13
last_verified_at: 2026-07-10
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/router/SampleRouter.py
  - backend/service/SampleService.py
  - backend/query/sample.sql
entrypoints:
  - /api/v1/sample/overview
interfaces:
  - GET /api/v1/sample/overview
  - GET /api/v1/sample/dashboard
  - GET /api/v1/sample/tasks
  - GET /api/v1/sample/tasks/{taskId}
  - POST /api/v1/sample/tasks
  - PUT /api/v1/sample/tasks/{taskId}
  - DELETE /api/v1/sample/tasks/{taskId}
  - GET /api/v1/sample/forms/meta
  - POST /api/v1/sample/forms
  - GET /api/v1/sample/admin/users
  - POST /api/v1/sample/admin/users
  - PUT /api/v1/sample/admin/users/{userId}
  - GET /api/v1/sample/admin/settings
  - PUT /api/v1/sample/admin/settings
verification:
  - TC-BESAMPLE-001~003
links:
  - BE-SAMPLE
  - FE-WEB-PUBLIC
  - QA-WEB-BACKEND-SMOKE
---

# Public Sample API

## 1. 목적
공개 Web 샘플 화면이 사용할 Backend sample API 계약을 고정한다.

## 2. 사용자 시나리오 한 줄 요약
비인증 공개 화면이 sample overview 데이터를 조회한다.

## 3. 현재 상태
Sample router/service/query와 공개 API 계약이 존재하며, 기존 운영 시드와 신규 시드가 동일한 고객용 샘플 문구로 보이도록 호환 계층까지 검증했다.

## 4. 목표 상태
공개 sample API가 인증 없이 표준 응답을 반환하고, 기존 데이터·신규 초기화 환경 모두 같은 고객용 샘플 계약을 제공하며, 장애 시 표준 에러를 제공한다.

## 5. 포함 범위
sample overview/dashboard/tasks/forms/admin API, query loading, 표준 응답.

## 6. 제외 범위
보호 dashboard CRUD, App sample.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로
`backend/router/SampleRouter.py`, `backend/service/SampleService.py`, `backend/query/sample.sql`.

## 9. 우선 검토할 기존 자산
`docs_old/backend/units/BE-SAMPLE-*.md`, sample API tests.

## 10. 인터페이스
- Overview: `GET /api/v1/sample/overview`, `GET /api/v1/sample/dashboard`
- Tasks: `GET /api/v1/sample/tasks`, `GET /api/v1/sample/tasks/{taskId}`, `POST /api/v1/sample/tasks`, `PUT /api/v1/sample/tasks/{taskId}`, `DELETE /api/v1/sample/tasks/{taskId}`
- Forms: `GET /api/v1/sample/forms/meta`, `POST /api/v1/sample/forms`
- Admin: `GET /api/v1/sample/admin/users`, `POST /api/v1/sample/admin/users`, `PUT /api/v1/sample/admin/users/{userId}`, `GET /api/v1/sample/admin/settings`, `PUT /api/v1/sample/admin/settings`

## 11. 데이터 / 상태 규칙
민감 사용자 데이터 없이 공개 샘플용 데이터만 반환한다.

## 12. 완료 기준
완료 판정은 `TC-BESAMPLE-001~003`이 실행 매트릭스에서 PASS 또는 BLOCKED/FAIL로 명확히 판정될 때만 가능하다.

## 13. 검증
Backend pytest, Web public smoke, Go smoke 실행 매트릭스.

## 14. 리뷰 중점
표준 응답, 인증 불필요 경계, query key.

## 15. 예외 / 에러 / 엣지 케이스
DB 미준비, query 누락, 빈 데이터.

## 16. 실행 계약
FE-WEB-PUBLIC과 연계해 smoke한다.

## 17. 결정 로그
2026-06-04: Web public과 연결되는 Backend active unit으로 유지.

2026-07-10: 운영 DB를 직접 수정하지 않고 정확히 일치하는 기존 시드만 API 표시 모델에서 고객용 문구로 보정한다. 신규 초기화 환경의 SQL 시드와 OpenAPI 예시는 같은 고객용 계약을 사용한다. 고객용 검색어는 기존 저장 제목 바인딩을 함께 조회하며, 관리자 이메일 편집/중복 검사도 표시 계약과 일치시킨다.

2026-07-13: 신규 초기화 환경의 업무 시드 날짜는 초기화 기준일의 최근 12일 범위로 생성한다. 기존 운영 DB는 수정하지 않으며, `dashboard.recentList`에서는 저장 제목과 기존 2026-02 시드 날짜가 모두 정확히 일치하는 행만 현재 기준 상대 날짜로 표시 보정한다. 사용자 생성·수정 행과 일반 업무 목록의 저장 날짜/검색 계약은 유지한다.

- 2026-12-12 현재 이 Unit은 **역사 기록**이다. 활성 HTTP/DTO·오류 계약과 sample 표면은 `BE-PLATFORM-004` 및 `docs/contracts/api-v1.openapi.json`이 정본이며, sample 갱신·삭제도 `POST /{id}/update`·`POST /{id}/delete`만 쓴다(`FE-WEB-START-004`). 아래 v1 시점의 `PUT`/`DELETE` 목록은 그 당시 증거로 보존한다.

## 18. 관련 문서

`BE-SAMPLE`, `FE-WEB-PUBLIC`, `QA-WEB-BACKEND-SMOKE`.

## 19. 2026-07-10 Go-Check 결과

- 결과: `PASS / PROVED`.
- 자동 검증: copy contract + OpenAPI focused test 10 passed, backend safe suite 52 passed / 102 DB-integration skipped, changed/all rule-gate finding 0.
- DB 경계: 운영 DB mutation 없음. 테스트 DB mutation 승인도 없어 PostgreSQL 통합 행은 skip으로 분리했다.
- 증거: `output/go-check/20260710-sample-display-polish.md`.
- 공개 검증: 배포 smoke, 고객용 task/admin/settings 응답, CRUD 고객용 검색 결과를 실제 공개 URL에서 확인했다.
- Prove 증거: `output/prove/20260710-kmong-public-sample.md`.
