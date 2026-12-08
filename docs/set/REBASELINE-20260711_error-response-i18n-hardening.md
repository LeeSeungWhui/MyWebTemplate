---
schema_version: hwi.set-report/v0
stage: set
status: prove_pass
closure_row_id: RS-002
unit_id: BE-PLATFORM-001
profile_id: myweb-hwi-work-profile
updated_at: 2026-07-11
set_execution_mode: answers_inferred
user_approval: explicit_fix_request
implementation_ready: true
---

# RS-002 Error Response and I18n Hardening Rebaseline

## Set decision

- The user's current `ㄱㄱㄱ` approves a bounded Codex GPT implementation worker for this backend-only follow-up.
- No external sharing, browser action, deploy/server operation, DB mutation, VCS mutation, dependency change, or frontend-app work is authorized.
- Completed Database/Transaction, Middleware, UserAccessLog, Auth, and CI evidence remains historical or separate and does not prove this follow-up.
- Two docs-worker attempts were quarantined after producing no mutation within their patch-only timeboxes; this single Set file used a bounded local takeover.

## Acceptance scope

1. Normalize `HTTPException` detail, message, and code to public string fields so arbitrary raw detail is not exposed and a malformed detail cannot turn an intended 4xx into a 500.
2. Apply `Cache-Control: no-store` to standard `HTTPException` error responses while preserving unrelated caller headers and the `WWW-Authenticate` contract.
3. Parse `Accept-Language` preferences for supported `ko` and `en` language ranges with q-value ordering and q=0 exclusion.
4. Keep the English and Korean catalogs complete for every translation key currently used by `AuthRouter`.
5. Add regression coverage proving response-body and `X-Request-Id` consistency for validation, `HTTPException`, and mapped `ServiceError` responses.

## Allowed implementation scope

- `backend/lib/I18n.py`
- `backend/server.py`
- `backend/tests/test_i18n.py`
- `backend/tests/test_i18n_unit.py`
- `backend/tests/test_i18n_observability.py`
- `backend/tests/test_operational_hardening.py`

## Required validation matrix

| layer | required evidence | current state |
| --- | --- | --- |
| implementation | bounded GPT worker patch and local diff audit | NOT_RUN |
| focused tests | i18n, exception normalization, cache policy, requestId propagation | NOT_RUN |
| backend regression | safe full backend pytest with DB mutation disabled | NOT_RUN |
| rule gate | changed and all with fail-on-warn | NOT_RUN |
| Check | fresh independent GPT findings-first review | NOT_RUN |
| TC-BEPLAT | TC-BEPLAT-001~004 execution disposition | NOT_RUN |

## Ready-Set disposition

- `implementation_ready: true` only for this exact `RS-002` / `BE-PLATFORM-001` follow-up.
- The row remains `ready_for_go_check` until every new execution layer is PASS, FAIL, or BLOCKED with named evidence.
- No implementation, test, rule-gate, Check, or Prove result is claimed by this document.

## Go-Check / Prove result

- Implementation: PASS for all five acceptance items.
- Focused tests: PASS, 24 passed / 3 DB-integration skips.
- Safe backend regression: PASS, 236 passed / 102 DB-integration skips.
- Rule-gate changed/all: PASS, error 0 / warning 0 / info 0.
- Fresh GPT Check: final R4 PASS with no P0/P1/P2 findings after locale-parser edge refinements.
- `TC-BEPLAT-001~004`: PASS with current named evidence.
- Evidence: `output/go-check/20260711-error-response-i18n-hardening.md`.
