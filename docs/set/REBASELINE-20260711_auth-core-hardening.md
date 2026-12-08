---
schema_version: hwi.set-report/v0
stage: set
status: prove_pass
closure_row_id: RS-003
unit_id: BE-AUTH-001
profile_id: myweb-hwi-work-profile
updated_at: 2026-07-11
set_execution_mode: answers_inferred
user_approval: explicit_implementation_request_2026-07-11
prior_proof_status: rs002_rs004_historical_prove_pass_preserved
new_execution_status: prove_pass
implementation_ready: true
row_state: prove_pass
verified_source_revision: eb6e569bdc87d2f338f44141da78455962412222
verified_source_fingerprint: bf70648023543c52a07447ee4cd4f54d605a48e6eac1570c2d0d840e4fb06f6c
verified_source_worktree: dirty_preserved_user_access_log_plus_auth_core
---

# RS-003 Auth Core Hardening Rebaseline

## Set decision

- The user's explicit implementation request on 2026-07-11 authorizes a bounded Codex GPT implementation worker for this backend-only Auth core slice.
- No deploy, remote server, production operation, browser side effect, external sharing, dependency change, or VCS mutation is authorized.
- The orchestrator may run the isolated DB-approved regression under the user's existing approval. Production data and production DB operations remain excluded.
- `frontend-web/**` and `frontend-app/**` are not implementation targets for this slice. FE-WEB-AUTH browser/session Prove remains separate.
- Completed `RS-002` and `RS-004` `prove_pass` evidence remains historical proof and is not rewritten as evidence for this slice.

## Source snapshot

- HEAD: `eb6e569bdc87d2f338f44141da78455962412222`.
- Current source fingerprint: `bf70648023543c52a07447ee4cd4f54d605a48e6eac1570c2d0d840e4fb06f6c` (pre-Auth Set fingerprint: `35e8fa410395a6bfcc6b5f892dbdf636bc00c915f3cd168504ed57890ffcbfa2`).
- Worktree: dirty for the preserved UserAccessLog slice plus the bounded Auth core slice (`backend/lib/Auth.py`, `backend/server.py`, `backend/service/AuthService.py`, the Auth portion of `backend/config.example.ini`, and `backend/tests/test_auth_core.py`).
- Auth core implementation preserved that existing slice and kept its diff bounded to the five Auth files named below.

## Acceptance scope

1. Token authentication may be disabled only in `TEST` or `CI`; every other runtime must fail closed during startup instead of serving protected routes as an anonymous user.
2. `ALLOW_WEAK_AUTH_SECRET` may be honored only in `TEST` or `CI`; any attempt to use the override in another runtime must be rejected explicitly.
3. Access and refresh JWT verification must require `exp`, `iat`, `jti`, `sub`, and `typ`, require nonempty subject and jti values, enforce the expected token type, and reject an `iat` beyond the documented bounded clock-skew allowance.
4. Access and refresh expiry configuration must reject nonpositive, sub-minute or non-minute-aligned, and excessive durations instead of silently floor-dividing seconds into minutes.
5. Routine invalid-token failures must return 401 without ERROR log amplification, exception/token leakage, or a change to server-misconfiguration handling.

## Allowed implementation scope

- `backend/lib/Auth.py`
- `backend/server.py`
- `backend/service/AuthService.py`
- `backend/config.example.ini` only for the bounded Auth configuration contract while preserving its existing UserAccessLog edit
- `backend/tests/test_auth_core.py`

No router/API shape, schema, migration, frontend, profile, module, or QA-master expansion is authorized by this Set.

## Required validation matrix

| layer | required evidence | current state |
| --- | --- | --- |
| implementation | bounded GPT worker patch and orchestrator diff audit for the exact five acceptance items | PASS: accepted recovery worker; initial contradictory-contract output quarantined |
| focused tests | startup fail-closed, weak-secret runtime boundary, required claims/type/content/future-iat, expiry validation, invalid-token 401/log behavior | PASS: 65 passed |
| backend regression | safe full backend pytest and isolated DB-approved suite | PASS: 218 passed / 102 skipped; 320 passed |
| rule gate | changed and all scans with `--fail-on-warn` | PASS: 6 and 264 files, error 0 / warning 0 / info 0 |
| Check | fresh independent GPT findings-first review of implementation and regression evidence | PASS: findings none; direct-`onStartup` negative-test gap is nonblocking |
| TC-BEAUTH | `TC-BEAUTH-001~004` disposition with named evidence; non-core fixture rows may be BLOCKED but never omitted | PASS: targeted 5 selected tests plus full 320-test suite |
| adapter validator | HWI adapter validation | PASS: fingerprint `bf70648023543c52a07447ee4cd4f54d605a48e6eac1570c2d0d840e4fb06f6c`, 0 errors / 0 warnings |
| document sync | PST document synchronization | PASS: 0 errors / 0 warnings |
| QA trace sync | Unit-to-QA trace synchronization | PASS: 8 units, 51 test cases, 0 errors / 0 warnings |

## Ready-Set disposition

- `implementation_ready: true` only for the exact backend Auth core slice above.
- `RS-003: prove_pass`; implementation, tests, targeted smoke matrix, independent Check, adapter validation, document sync, and QA trace sync passed.
- `BE-AUTH-001` is closed for this bounded backend Auth core slice.
- `RS-002` and `RS-004` retain historical `prove_pass`; no other row is reopened.
- Go-Check evidence: `output/go-check/20260711-auth-core-hardening.md`. This bounded backend Auth core slice is `prove_pass`.

## Go-Check closure guard

- The exact five acceptance outcomes, focused and regression evidence, warning-free changed/all rule-gates, independent Check, and `TC-BEAUTH-001~004` execution matrix have passed.
- Missing auth fixtures are `BLOCKED`, not PASS; no required current-slice row remained `NOT_RUN` at closure.
- Adapter validation, PST document sync, and Unit-to-QA trace sync passed against the final documentation state.
- Deploy/server/production/VCS mutation remains outside approval even after local validation passes.
