---
id: BE-AUTH
type: module
domain: backend
name: Backend Auth, Rate-Limit & Internal BffSessionStore (v2)
spec_status: set
build_status: planned
verification_status: ready_for_go_check
priority: P0
source_of_truth: mixed
owner: myweb-template
updated_at: 2026-12-08
last_verified_at: 2026-12-07
required_rules:
  - docs/common-rules.md
  - docs/hwi-work-profile.md
code_paths:
  - backend/router/AuthRouter.py
  - backend/service/AuthService.py
  - backend/internal/session_router.py
  - backend/lib/BffSessionStore.py
  - backend/lib/RequestTrust.py
  - backend/lib/RateLimit.py
  - backend/lib/Idempotency.py
  - backend/lib/Auth.py
  - backend/dto/**
  - backend/query/auth.sql
entrypoints:
  - /api/v1/auth/signup
  - /api/v1/auth/password-change
  - /api/v1/auth/password-reset/request
  - /api/v1/auth/password-reset/complete
  - INTERNAL /internal/bff-session/* (127.0.0.1:4102 dev / 4002 prod)
interfaces:
  - POST /api/v1/auth/signup
  - POST /api/v1/auth/logout (final 410)
  - GET /api/v1/auth/me
  - POST /api/v1/auth/password-reset/request
  - POST /api/v1/auth/passwordReset/request
  - POST /api/v1/auth/passwordResetRequest
  - POST /api/v1/auth/password-reset/complete
  - POST /api/v1/auth/passwordResetComplete
  - POST /api/v1/auth/password-change
  - POST /api/v1/auth/app/login
  - POST /api/v1/auth/app/refresh
  - POST /api/v1/auth/app/logout
  - INTERNAL POST /internal/bff-session/login
  - INTERNAL POST /internal/bff-session/authorize
  - INTERNAL POST /internal/bff-session/logout
  - INTERNAL POST /internal/bff-session/revoke-all
verification:
  - docs/qa/QA-BE-AUTH-004.md
  - docs/qa/QA-BE-AUTH-005.md
  - TC-BEASYNC-005~007
  - TC-BFFSID-001~002
links:
  - BE-AUTH-001
  - BE-AUTH-002
  - BE-AUTH-003
  - BE-AUTH-004
  - BE-AUTH-005
---

# Backend Auth, Rate-Limit & Internal BffSessionStore (v2)

Owns v2 backend auth/session security: signed BFF→BE client-IP verification, PostgreSQL 17 atomic multi-worker rate-limit, hop nonce, refresh grace, and idempotency (fail-closed `503`; Redis/Valkey removed 2026-12-08), `pwdlib` Argon2id, PyJWT, Sample PII/PROD lockdown, and the private loopback-only `BffSessionStore` listener (`backend/internal/session_router.py`, dev 4102 / prod 4002) for `__Host-sid` opaque sessions.

Once `BE-AUTH-005` retires public Web raw-cookie `/api/v1/auth/{login,refresh,logout}` with 410, `FE-WEB-AUTH-004` uses the private listener; App JSON auth remains. Showcase (all APP_ENV) does not use any of these transports.

2026-12-12 표준: 인증 공개 operation은 `GET`(세션·me)·`POST`(login/signup/reset/password-change)만 유지하고 Hop Signature canonical method도 uppercase GET/POST다. 공개 오류는 승인된 `{code,message,requestId}`만 노출하며 private listener 진단은 공개 응답에 투영하지 않는다.

Included units:

- `BE-AUTH-001`: v1 auth session API (historical).
- `BE-AUTH-002`: v1 password-reset completion (historical).
- `BE-AUTH-003`: v1 authenticated password change (historical).
- `BE-AUTH-004`: v2 signed BFF→BE client IP, PostgreSQL 17 atomic multi-worker rate-limit/nonce/refresh-grace/idempotency (`0002_runtime_state_store`), `pwdlib` Argon2id, PyJWT, `/readyz` PG health check, and Sample PII/PROD write block (`P0-2`, `P0-3`).
- `BE-AUTH-005`: private loopback `BffSessionStore` listener (`backend/internal/session_router.py`, dev 4102 / prod 4002) for `__Host-sid` opaque sessions, PostgreSQL 17 AEAD encrypted sessions (`0003_bff_session_store`), single-flight refresh rotation, persistent revocation, and retirement of public Web raw-token cookies.
