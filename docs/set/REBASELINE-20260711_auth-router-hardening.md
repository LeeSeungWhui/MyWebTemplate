---
schema_version: hwi.set-report/v0
stage: set
status: prove_pass
closure_row_id: RS-003
unit_id: BE-AUTH-001
profile_id: myweb-hwi-work-profile
updated_at: 2026-07-11
set_execution_mode: answers_inferred
user_approval: explicit_current_request_ggg_2026-07-11
prior_proof_status: auth_core_rs002_rs004_historical_prove_pass_preserved
new_execution_status: prove_pass
implementation_ready: true
row_state: prove_pass
verified_source_revision: 34ca71bbc9e404359f1d34172f5ace352e2ed1a9
verified_source_fingerprint: a970602c1f733c6783c28c323c6dd88c23b8a505666cfb4cd59087c3019ec6ff
verified_source_worktree: dirty_expected_auth_router_patch
---

# RS-003 AuthRouter Hardening Rebaseline

## Set decision

- The user's current `ㄱㄱㄱ` authorizes a bounded Codex GPT implementation worker for this backend-only AuthRouter follow-up.
- No commit, deploy, server/production operation, DB operation or mutation, browser side effect, external sharing, dependency change, or frontend expansion is authorized.
- The completed Auth core `prove_pass` remains historical evidence at `docs/set/REBASELINE-20260711_auth-core-hardening.md`; it is not rewritten or reused as execution proof for this follow-up.
- Completed `RS-002` and `RS-004` `prove_pass` evidence also remains historical. FE-WEB-AUTH browser/session work and `frontend-app/**` remain separate and inactive.

## Source snapshot

- HEAD: `34ca71bbc9e404359f1d34172f5ace352e2ed1a9`.
- Current source fingerprint: `a970602c1f733c6783c28c323c6dd88c23b8a505666cfb4cd59087c3019ec6ff` (Set baseline: `b5f78471148d8dbfa503c54e88888c85f89124a21d2dc847e1cebc7997412ffe`).
- Worktree: dirty as expected for the bounded AuthRouter patch.

## Exact eight-item acceptance scope

1. When `AuthConfig.runtime` is `PROD` or `PRODUCTION`, auth cookie set/delete options force `Secure=true` even when the internal application hop is HTTP; trusted forwarded HTTPS detection remains supported for other runtimes.
2. Signup has a namespaced rate-limit boundary keyed by both resolved client IP and normalized email, without colliding with login counters or allowing email-case/whitespace variants to bypass one logical user key.
3. If logout refresh-token revocation fails with the mapped 503 path, the response retains status 503 and its safe error body while clearing both access and refresh cookies.
4. AuthRouter Origin-regex acceptance uses full-string semantics consistent with the server CORS policy; a prefix-only regex match must not authorize an Origin.
5. Web login and App login use the same normalized username value for user-scoped throttle keys, preventing whitespace/case variants from splitting one logical counter.
6. Web login, signup, and password-reset request require a JSON media type and validate any supplied `Origin` or `Referer` against the Web allowlist. This blocks `text/plain` CORS-simple execution while preserving an explicit JSON-only App policy and the valid empty-body `appLogout` contract.
7. Signup maps only an explicit allowlist of public Auth error codes and never returns an arbitrary service/internal error string as the public response `code`.
8. Preserve and document `/api/v1/auth/passwordResetRequest` as a compatibility alias alongside canonical `/api/v1/auth/password-reset/request` and two-segment compatibility alias `/api/v1/auth/passwordReset/request`; removal or redirect is outside this slice.

## Allowed implementation scope

- `backend/router/AuthRouter.py`
- `backend/lib/RateLimit.py` only for the bounded namespaced auth-throttle contract
- `backend/lib/RequestPayloadValidator.py` only for reusable JSON media-type handling needed by these routes
- `backend/tests/test_auth_router_hardening.py` as the primary non-integration focused test target
- `backend/tests/test_auth.py` as existing integration regression only

No API response schema, database schema/query, frontend, QA-master row, profile, dependency, or unrelated router expansion is authorized.

## Required validation matrix

| layer | required evidence | current state |
| --- | --- | --- |
| implementation | bounded GPT worker patch and orchestrator diff audit for all eight outcomes plus two Check refinements | PASS: recovery implementation accepted; first skipped-only output non-accepted |
| focused tests | standalone non-integration AuthRouter assertions including final P2 tail | PASS: 8 passed in 0.37s |
| backend regression | safe full backend plus DB-approved chronology | PASS: final safe 226/102 skipped in 2.97s; DB-approved 327 in 86.41s before final P2 tail, which final focused/safe cover |
| rule gate | changed and all scans with `--fail-on-warn` | PASS: 3 and 264 files, error 0 / warning 0 / info 0 |
| Check | fresh independent GPT findings-first review | PASS: final accepted review findings none; initial interrupted no-sentinel output quarantined |
| TC-BEAUTH | `TC-BEAUTH-001~004` disposition with named current evidence | PASS: current backend/focused trace recorded in Go-Check evidence |
| adapter validator | HWI adapter validation | PASS: error 0 / warning 0; fingerprint matched |
| document sync | PST document synchronization | PASS: error 0 / warning 0 |
| QA trace sync | Unit-to-QA trace synchronization | PASS: 8 units / 51 test cases / error 0 / warning 0 |

## Ready-Set disposition

- `RS-003: prove_pass` for the backend-only AuthRouter follow-up.
- `BE-AUTH-001` implementation, focused/safe tests, rule gates, final Check, `TC-BEAUTH-001~004`, adapter completion validation, PST document sync, and QA-case sync all passed.
- `backend/tests/test_auth.py` is integration-marked by `conftest.py`; the first worker's safe-mode validation reported 54 skipped and is explicitly non-accepted. Go acceptance requires the new non-integration `backend/tests/test_auth_router_hardening.py` to execute real assertions.
- Prior Auth core, `RS-002`, and `RS-004` proof remains historical and cannot satisfy a current row.
- The password-reset alias decision is preserve-and-document; route removal is not authorized.

## Closure guard

- A final PASS requires all eight outcomes, focused and safe regression evidence, warning-free changed/all rule-gates, independent Check, and explicit `TC-BEAUTH-001~004` disposition.
- Missing DB approval remains `BLOCKED`/skipped for DB-mutating rows, not implicit permission.
- The standalone `backend/tests/test_auth_router_hardening.py` executed 8 assertions; the earlier 54-skipped integration run remains non-accepted.
- Adapter completion validation, PST document sync, and QA-case sync passed; the row is closed as `prove_pass`.
