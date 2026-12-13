---
id: FE-WEB-MODULES
type: index
domain: frontend-web
name: Frontend Web Module Index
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
entrypoints:
  - N/A
interfaces:
  - N/A
verification:
  - bash -lc "source ./env.sh && python3 scripts/cli/doc_sync_check_pst.py ."
links:
  - FE-WEB-START
  - FE-WEB-PUBLIC
  - FE-WEB-AUTH
  - FE-WEB-DASHBOARD
  - FE-WEB-PLATFORM
  - FE-WEB-RELEASE
---

# Frontend Web Module Index

- `FE-WEB-START`: TanStack Start v2 workspace, CSRF/CSP/BFF, `Api` 3-method facade, and 7 PoC gates (`G1`–`G7`).
- `FE-WEB-AUTH`: `__Host-sid` BFF auth, login/signup/password-reset/password-change, Core 6 inputs + 16 UI primitives.
- `FE-WEB-DASHBOARD`: protected dashboard, tasks CRUD, protected settings (System tab removed).
- `FE-WEB-PUBLIC`: 별도 호스트 Showcase: Stage 3 로컬과 Stage 4 운영 공개 필수; 모든 APP_ENV에서 정적/클라이언트 데모 픽스처.
- `FE-WEB-PLATFORM`: historical v1 Next.js runtime/component record (`archive/v1-next`).
- `FE-WEB-RELEASE`: 로컬 3-way Prove + command, 독립 검토·사용자 승인 후 4종 앱 서비스(+PG 17) + 전용 nginx/TLS.

Active v2 clean-rewrite queue: `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`.
