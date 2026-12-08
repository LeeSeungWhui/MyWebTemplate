---
id: FE-WEB-DASHBOARD-001
type: unit
domain: frontend-web
name: Dashboard Workbench
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-13
last_verified_at: 2026-07-13
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/app/dashboard/**
entrypoints:
  - /dashboard
  - /dashboard/tasks
  - /dashboard/settings
interfaces:
  - GET /api/v1/dashboard
  - GET /api/v1/profile/me
verification:
  - TC-DASH-001~004
links:
  - FE-WEB-DASHBOARD
  - BE-DASHBOARD
  - QA-WEB-BACKEND-SMOKE
---

# Dashboard Workbench

## 1. 목적
보호 대시보드, 업무 목록, 설정 화면을 Web+Backend 템플릿의 핵심 운영 화면으로 정리한다.

## 2. 사용자 시나리오 한 줄 요약
인증 사용자가 대시보드에 진입해 업무와 설정 데이터를 확인하고 수정한다.

## 3. 현재 상태
대시보드 route와 API 연동 코드가 존재하나 새 QA 행 기준으로 재검증해야 한다.

## 4. 목표 상태
보호 경로가 인증 가드 아래 안정적으로 렌더링되고 데이터 read/write 후 재조회 일치가 가능하다.

## 5. 포함 범위
대시보드 overview, tasks, settings, error/loading/empty 상태.

- overview 통계/차트/최근 업무/빠른 이동
- tasks 검색·상태·정렬·페이지 query 동기화와 CRUD readback
- settings 프로필 조회·저장·재조회 및 탭 query 동기화
- 안전한 mocked API failure에서 `code`/`requestId`가 포함된 오류 UI

## 6. 제외 범위
고급 권한, 멀티테넌시, App dashboard, 배포, 운영 데이터 임의 변경,
시스템 설정 API 재설계.

## 7. 필수 규칙 문서
`docs/common-rules.md`, `docs/hwi-work-profile.md`.

## 8. 관련 코드 경로
`frontend-web/app/dashboard/**`.

## 9. 우선 검토할 기존 자산
`docs_old/frontend-web/units/FE-WEB-DASHBOARD-*.md`, dashboard tests, Backend dashboard/profile API.

## 10. 인터페이스
`/dashboard`, `/dashboard/tasks`, `/dashboard/settings`, dashboard/profile API.

## 11. 데이터 / 상태 규칙
서버/클라이언트 데이터 전략은 동일한 응답 계약을 유지하고 requestId가 에러 추적에 남아야 한다.

## 12. 완료 기준
완료 판정은 `TC-DASH-001~004`와 관련 Backend cases가 실행 매트릭스에서 PASS 또는 BLOCKED/FAIL로 명확히 판정될 때만 가능하다.

- AC-01: `/dashboard`가 통계·차트·빠른 이동·최근 업무를 렌더링하고 콘솔 오류가 없다.
- AC-02: `/dashboard/tasks`가 허용 query를 유지하며 검색/필터와 안전한 CRUD readback 계약을 만족한다.
- AC-03: `/dashboard/settings`가 프로필을 로드하고 안전한 fixture에서 저장 응답/재조회와 일치한다.
- AC-04: overview/tasks/settings의 로딩·빈값·실패 UI가 blank crash 없이 안전한 문구와 request context를 표시한다.

## 13. 검증
프론트 tests, Backend pytest, 브라우저 smoke, QA trace sync, Go smoke 실행 매트릭스.

## 14. 리뷰 중점
인증 가드, 데이터 재조회, 오류 상태, 접근성, URL 쿼리 상태.

## 15. 예외 / 에러 / 엣지 케이스
API 실패, 0건, 저장 실패, refresh 중단, 모바일 레이아웃.

## 16. 실행 계약
이미 prove-pass인 BE-DASHBOARD를 dependency로 고정한다. 운영 demo 계정의
읽기/필터 조작은 허용하지만 tasks/profile write는 isolated test fixture 또는
별도 운영 DB mutation 승인 없이는 mocked regression으로 검증한다.

## 17. 결정 로그
2026-06-04: Web dashboard를 App보다 먼저 완성한다.

2026-07-13: 기존 RS-005의 Backend proof와 미완료 Frontend proof를 분리해
`RS-007 / FE-WEB-DASHBOARD-001`로 재진입한다. 준비된 디자인 소스는 없으며
현재 component library, 인접 dashboard 화면, 실제 배포 화면을 fallback basis로 사용한다.

2026-07-13: overview/tasks/settings focused 4 files/21 tests, full frontend
55 files/413 tests, lint, changed/all rule-gate, independent Check, deployed
read-only Playwright, and local-current-source mocked-failure Playwright passed.
Final execution matrix is PASS 4 / FAIL 0 / BLOCKED 0 / NOT_RUN 0.

## 18. 관련 문서
`FE-WEB-DASHBOARD`, `BE-DASHBOARD`, `QA-WEB-BACKEND-SMOKE`.
