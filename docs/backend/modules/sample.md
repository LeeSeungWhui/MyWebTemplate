---
id: BE-SAMPLE
type: module
domain: backend
name: Backend Public Sample API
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
  - POST /api/v1/sample/forms
  - GET /api/v1/sample/admin/users
verification:
  - QA-WEB-BACKEND-SMOKE
links:
  - BE-SAMPLE-001
---

# Backend Public Sample API

v1 기록: 이 문서의 경로와 prove_pass는 archive/v1-next 시점이며 v2 PASS가 아니다. v2 운영에서는 sample router 기본 비등록; Showcase 정적/클라이언트 데모에는 실 API 읽기/쓰기가 없다(`BE-AUTH-004`, `FE-WEB-PUBLIC-002`).

Included units:

- `BE-SAMPLE-001`: public sample API.

2026-07-10 Go-Check에서 기존 운영 시드의 고객용 표시 호환, 신규 시드 문구, 관리자 예시 데이터, 검색/편집 계약을 검증했고, 공개 API/브라우저 Prove까지 통과해 `prove_pass`로 닫았다.
