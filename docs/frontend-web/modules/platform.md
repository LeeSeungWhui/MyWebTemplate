---
id: FE-WEB-PLATFORM
type: module
domain: frontend-web
name: Web Runtime and Component Platform
spec_status: set
build_status: complete
verification_status: prove_pass
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-07-13
last_verified_at: 2026-07-12
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - frontend-web/app/api/**
  - frontend-web/app/common/**
  - frontend-web/app/lib/**
  - frontend-web/proxy.js
  - frontend-web/package.json
entrypoints:
  - /api/session/bootstrap
  - /api/bff/*
interfaces:
  - GET /api/session/bootstrap
  - ALL /api/bff/*
verification:
  - QA-WEB-BACKEND-SMOKE
links:
  - FE-WEB-PLATFORM-001
---

# Web Runtime and Component Platform

v1 기록: 이 문서의 경로와 prove_pass는 archive/v1-next 시점이며 v2 PASS가 아니다. 활성 라우팅·BFF·테마는 `FE-WEB-START`/`FE-WEB-AUTH`.

Included units:

- `FE-WEB-PLATFORM-001`: Next runtime and component system.
