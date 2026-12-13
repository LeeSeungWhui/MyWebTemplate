---
id: BE-DASHBOARD
type: module
domain: backend
name: Backend Dashboard and Profile API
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
  - GET /api/v1/profile/me
  - POST /api/v1/profile/me/update
verification:
  - QA-WEB-BACKEND-SMOKE
links:
  - BE-DASHBOARD-001
---

# Backend Dashboard and Profile API

v1 기록: 이 문서의 경로와 prove_pass는 archive/v1-next 시점이며 v2 PASS가 아니다. v2 async/API 소유권은 `BE-PLATFORM-003/004`, UI/2계정 검증은 `FE-WEB-DASHBOARD-002`.

Profile persistence policy:

- `userNm`, `notifyEmail`, `notifySms`, and `notifyPush` are persisted on `T_USER`.
- Profile notify settings are user preferences, not process-local state.

Included units:

- `BE-DASHBOARD-001`: dashboard profile API.
