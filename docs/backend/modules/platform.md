---
id: BE-PLATFORM
type: module
domain: backend
name: Backend v2 Runtime, Async DB/Alembic, DTO & Clean Reproducibility
spec_status: set
build_status: implemented
verification_status: check_passed
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-12-08
last_verified_at: 2026-12-08
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/pyproject.toml
  - backend/uv.lock
  - backend/.python-version
  - backend/alembic.ini
  - backend/alembic/**
  - backend/db/**
  - backend/dto/**
  - backend/lib/**
  - backend/query/**
  - backend/server.py
  - .github/workflows/**
entrypoints:
  - /healthz
  - /readyz
interfaces:
  - GET /healthz
  - GET /readyz
  - docs/contracts/api-v1.openapi.json
  - JSON console logs
verification:
  - docs/qa/QA-BE-PLATFORM-002.md
  - docs/qa/QA-BE-PLATFORM-003.md
  - docs/qa/QA-BE-PLATFORM-004.md
  - docs/qa/QA-BE-PLATFORM-005.md
  - TC-BEASYNC-001~004
  - TC-BEASYNC-008~010
links:
  - BE-PLATFORM-001
  - BE-PLATFORM-002
  - BE-PLATFORM-003
  - BE-PLATFORM-004
  - BE-PLATFORM-005
---

# Backend v2 Runtime, Async DB/Alembic, DTO & Clean Reproducibility

HTTP/DTO·오류 정본은 `BE-PLATFORM-004`이며 공개 업무 operation은 `GET`/`POST`만 쓴다(`FE-WEB-START-004`). Owns `uv`/Python 3.15 (CI 3.14 matrix), FastAPI/Starlette security patch with `lifespan`, PROD docs lockdown, SQLAlchemy 2.1 async + `asyncpg` + Alembic `0001_v2_initial` (zero runtime DDL), Pydantic v2 DTOs & `docs/contracts/api-v1.openapi.json` SSOT, CI, and clean-checkout reproducibility.

Included units:

- `BE-PLATFORM-001`: v1 API runtime and data safety (historical).
- `BE-PLATFORM-002`: `uv` + Python 3.15/3.14 matrix, FastAPI/Starlette security patch, `lifespan`, PROD docs/OpenAPI closed, and `FASTAPI-BE-*` rule-gate cleanup.
- `BE-PLATFORM-003`: SQLAlchemy 2.1 async + `asyncpg` + Alembic `0001_v2_initial` + legacy SQL migration consolidation + zero runtime DDL + DDL-free app DB role verification.
- `BE-PLATFORM-004`: Pydantic v2 DTO migration across all routers, removal of manual `OpenAPI.py`, `docs/contracts/api-v1.openapi.json` SSOT, and FE SDK/consumer sync.
- `BE-PLATFORM-005`: VCS tracking cleanup, `.gitignore`, `env.sh`, GitHub Actions CI, `doc_sync`/`qa_sync`, and clean-checkout reproducibility.
