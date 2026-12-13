---
id: BE-README
type: index
domain: backend
name: Backend v2 Ready-Set README
spec_status: set
build_status: planned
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
  - backend/server.py
  - backend/internal/session_router.py
interfaces:
  - GET /healthz
  - GET /readyz
  - POST /api/v1/auth/login (Stage 1 PoC; final 410)
  - POST /api/v1/auth/signup
  - POST /api/v1/auth/refresh (final 410)
  - POST /api/v1/auth/logout (final 410)
  - GET /api/v1/auth/me
  - POST /api/v1/auth/password-change
  - POST /api/v1/auth/passwordResetRequest
  - POST /api/v1/auth/password-reset/request
  - POST /api/v1/auth/passwordReset/request
  - POST /api/v1/auth/password-reset/complete
  - POST /api/v1/auth/passwordResetComplete
  - POST /api/v1/auth/app/login
  - POST /api/v1/auth/app/refresh
  - POST /api/v1/auth/app/logout
  - GET /api/v1/dashboard
  - GET /api/v1/dashboard/stats
  - GET /api/v1/dashboard/{dataId}
  - POST /api/v1/dashboard
  - POST /api/v1/dashboard/{dataId}/update
  - POST /api/v1/dashboard/{dataId}/delete
  - GET /api/v1/profile/me
  - POST /api/v1/profile/me/update
  - INTERNAL /internal/bff-session/* (loopback-only: dev 4102 / prod 4002)
verification:
  - bash -lc "source ./env.sh && cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest"
  - Full PostgreSQL integration pytest requires explicit user approval and `MYWEB_TEST_DB_MUTATION_APPROVED=1`.
links:
  - BE-MODULES
---

# Backend v2 Ready-Set README

## Scope

Backend v2 is active under the 2026-12-07 clean-rewrite decision (amended 2026-12-08 to remove Redis/Valkey in favor of a PostgreSQL 17 single store): `uv` + Python 3.15 (CI 3.14 matrix), FastAPI/Starlette security patch with `lifespan`, PROD docs lockdown, SQLAlchemy 2.1 async + `asyncpg` + Alembic (`0001_v2_initial`, `0002_runtime_state_store`, `0003_bff_session_store`, zero runtime DDL), PostgreSQL 17 single store (multi-worker rate-limit, hop nonce, idempotency, refresh grace, `__Host-sid` AEAD encrypted sessions via private loopback listener `backend/internal/session_router.py`), `pwdlib` Argon2id, PyJWT, and Pydantic v2 DTOs.

Stage 2 starts only after Stage 1 (`FE-WEB-START-001`~`003`) passes all 7 PoC gates (`G1`–`G7`). Historical `RS-001~RS-009` proofs remain archived.

## Runtime Notes

- HTTP contract (2026-12-12): public business operations are `GET`/`POST` only. Updates use `POST /api/v1/**/{id}/update`, deletes use bodyless `POST /api/v1/**/{id}/delete`; `PUT`/`PATCH`/`DELETE` business operations are 0. CORS allows `GET`/`POST` only.
- Error contract: `{status:false,code,message,requestId}` with approved Korean-safe messages. Unknown failures become a sanitized `500`; 422 keeps domain codes and never echoes raw `input`/`ctx`. The Core BFF projects only these approved fields (`FE-WEB-START-004`).
- Console logging emits JSON lines; file logging under `LOG_DIR`/`backend/logs` is best-effort.
- Private BFF session listener runs on `BFF_SESSION_STORE_ORIGIN` (`127.0.0.1:4102` dev / `127.0.0.1:4002` prod) and is never registered on the public ASGI app or OpenAPI schema.
- Development/PoC/integration tests use only `mywebtemplate_test` on PostgreSQL 17, including PROD-mode probes (no Redis/Valkey dependency; credentials never recorded). Showcase는 dev/test/prod 모두 독립 픽스처로만 동작하며 Backend를 호출하지 않는다. Stage 4 동시 공개는 필수다. Backend 자체의 PROD sample 미등록 계약은 별개다.

## Read Order

1. `docs/backend/modules/index.md`
2. Related module doc
3. Related unit doc
4. Mapped `docs/qa/QA-<UNIT_ID>.md`
