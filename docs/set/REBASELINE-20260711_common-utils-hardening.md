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
go_check_evidence_ref: output/go-check/20260711-common-utils-hardening.md
---

# RS-002 Common Utils Hardening Rebaseline

## Set decision

- The user's current fix approval opens a bounded Codex GPT implementation worker for three backend common-utility findings only.
- The multi-`@` identifier masking behavior is explicitly retained as an intentional log-diagnostics policy and is not an actionable finding in this slice.
- No external sharing, browser action, deploy/server operation, DB mutation, VCS mutation, dependency change, or `frontend-app/**` work is authorized.
- Completed Error Response/I18n, Database/Transaction, Middleware, UserAccessLog, Auth, CI, and other proof remains historical or separate and does not prove this follow-up.

## Acceptance scope

1. `successResponse` always emits a `result` field, including the JSON `null` case, while preserving list `count` behavior.
2. `errorResponse` requires a non-empty string `code` at the helper boundary. HTTP responses continue to require a validated `requestId` in both body and `X-Request-Id`; helper use outside an HTTP request may have no request context, but the OpenAPI HTTP contract remains required.
3. `convertKeysToCamelCase` detects two source keys that normalize to the same output key and fails deterministically before silently overwriting data, including nested mappings.
4. `resetRequestId` catches only the expected ContextVar token-reset failures and clears the current requestId on those failures so stale request scope cannot survive. Unexpected failures are not swallowed.
5. Add focused regression coverage for success/error response serialization and OpenAPI parity, key-collision rejection, valid requestId reset, invalid/reused/wrong-context token fail-closed behavior, and unchanged ordinary camelCase conversion.

## Explicitly retained policy

- `maskUserIdentifierForLog` continues to split on the first `@` and preserve the remainder for log diagnostics.
- `backend/lib/Masking.py` and the multi-`@` behavior are outside the implementation and test scope of this slice.

## Allowed implementation scope

- `backend/lib/Response.py`
- `backend/lib/OpenAPI.py`
- `backend/lib/Casing.py`
- `backend/lib/RequestContext.py`
- `backend/tests/test_response.py`
- `backend/tests/test_casing.py`
- `backend/tests/test_request_context.py`
- `backend/tests/test_openapi_contract.py`

## Required validation matrix

| layer | required evidence | current state |
| --- | --- | --- |
| implementation | bounded GPT worker patch and local diff audit | PASS: `Response.py`, `Casing.py`, `RequestContext.py` plus focused tests; `OpenAPI.py` and `Masking.py` unchanged |
| focused tests | Response/OpenAPI, Casing collision, RequestContext reset | PASS: 29 passed |
| backend regression | safe full backend pytest with DB mutation disabled | PASS: 256 passed / 102 skipped |
| rule gate | changed and all with fail-on-warn | PASS: changed 8 files and all 264 files, findings 0/0/0 |
| Check | fresh independent GPT findings-first review | PASS: initial P2 BaseModel result overwrite closed with `setdefault` plus regression; final R2 P0/P1/P2 none |
| TC-BEPLAT | TC-BEPLAT-001~004 execution disposition | PASS: platform slice 81 passed / 22 skipped; all four rows PASS |

## Ready-Set disposition

- `implementation_ready: true` applies only to this exact `RS-002` / `BE-PLATFORM-001` common-utils follow-up.
- Final source state is revision `34ca71bbc9e404359f1d34172f5ace352e2ed1a9`, post-Go fingerprint `3a7adf043bd52da345fe31c48b71a1c6e1ba3cc815bdacb64459b9e2cac333d5`, dirty as expected at `2026-07-11T20:47:23+09:00`.
- The row is `prove_pass`; implementation, focused tests, safe regression, rule-gate, final Check, and `TC-BEPLAT-001~004` evidence is recorded in `output/go-check/20260711-common-utils-hardening.md`.
- DB mutation, deploy/server/browser/VCS operations, and external sharing were not authorized and remain `NOT_RUN`.
- The initial Set docs worker returned `BLOCKED` after a delayed/no-op patch and was not accepted as PASS. Retry detected preexisting target content; after an audited docs-only local takeover corrected one stale link, doc sync, QA sync, and adapter validation passed.
