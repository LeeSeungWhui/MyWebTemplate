---
id: BE-MODULES
type: index
domain: backend
name: Backend Module Index
spec_status: set
build_status: active
verification_status: ready_for_go_check
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-12-07
last_verified_at: 2026-12-07
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/**
entrypoints:
  - N/A
interfaces:
  - N/A
verification:
  - bash -lc "source ./env.sh && python3 scripts/cli/doc_sync_check_pst.py ."
links:
  - BE-SAMPLE
  - BE-AUTH
  - BE-DASHBOARD
  - BE-PLATFORM
---

# Backend Module Index

- `BE-SAMPLE`: v1 보존. 활성 v2 PROD sample 차단: `BE-AUTH-004`; 모든 환경의 Showcase는 실 API 대신 fixture 전용.
- `BE-AUTH`: auth/session API including password-reset request and completion.
- `BE-DASHBOARD`: v1 proof 보존. v2 API/소유권 검증은 `BE-PLATFORM-003/004`와 `FE-WEB-DASHBOARD-002`.
- `BE-PLATFORM`: runtime, DB, SQL, transaction, observability.
- 2026-12-12 공개 HTTP 계약: 업무 operation은 `GET`/`POST`만(`/{id}/update`, bodyless `/{id}/delete`), 오류는 `{code,message,requestId}` 정본이며 BFF가 승인 필드만 투영한다. HTTP/DTO 정본은 `BE-PLATFORM-004`다.

Active v2 clean-rewrite queue: `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`. Historical `RS-001~RS-009` proofs remain archived.
