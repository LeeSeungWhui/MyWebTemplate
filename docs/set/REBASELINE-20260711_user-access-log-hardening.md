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
prior_proof_status: database_transaction_and_middleware_historical_pass_preserved
new_execution_status: pass
implementation_ready: true
row_state: prove_pass
doc_sync_status: pass
qa_sync_status: pass
---

# RS-002 User Access Log Hardening Rebaseline

## Set decision

- The user's explicit `ㄱㄱㄱㄱ` approves a bounded Codex GPT implementation worker for the five accepted `UserAccessLog` findings.
- No external sharing, browser side effects, deploy/server operation, DB mutation, VCS mutation, dependency upgrade, or `frontend-app/**` work is authorized.
- The completed Database/Transaction and Middleware Go-Check/Prove results remain historical PASS evidence. They do not prove this follow-up.
- This report originated as planning-only Set evidence and now carries the completed Go-Check and closure evidence below. Adapter validation, document sync, and QA trace sync passed with 0 errors and 0 warnings.

## Acceptance scope

1. Failed IP-geolocation logs must not expose a raw client IP in the target URL, message, structured fields, or exception context; log output must follow the existing PII masking contract.
2. Persist the base authenticated-user audit row before starting optional remote IP-geolocation enrichment, so an unavailable or slow provider cannot prevent the base audit record from being attempted.
3. Coalesce concurrent cache misses for the same normalized public IP into one in-flight remote lookup and share its result without leaving failed in-flight state behind.
4. Bound the IP-geolocation cache and clean expired entries independently of a repeat lookup for the same IP, preventing indefinite growth from unique addresses.
5. Resolve timeout configuration with environment override first, then `OBSERVABILITY.ip_geo_timeout_ms`, then the legacy API-policy seconds fallback, while retaining a safe bounded default for absent or invalid values.

## Allowed implementation scope

- `backend/lib/UserAccessLog.py`
- `backend/query/common.sql` only if the existing audit row requires a separate optional enrichment statement; no schema or migration change is authorized
- focused backend tests for IP-geolocation logging, persistence ordering, single-flight behavior, cache bounds/expiry cleanup, and timeout precedence
- `backend/config.example.ini` only if implementation reveals a documentation mismatch; do not change runtime secrets or `backend/config.ini`

## Required validation matrix

| layer | required evidence | current state |
| --- | --- | --- |
| implementation | bounded GPT worker patch and orchestrator diff audit for the exact five acceptance items | PASS |
| focused tests | raw-IP masking, base-row-before-geo ordering, same-IP single-flight, bounded/expired cache cleanup, timeout precedence and invalid-value fallback | PASS: 16 passed |
| backend regression | safe full backend pytest and isolated DB-approved suite | PASS: safe 153 passed / 102 skipped; DB-approved 255 passed |
| rule gate | changed and all scans with `--fail-on-warn` | PASS: changed 3 files and all 264 files, findings 0/0/0 |
| Check | fresh independent GPT findings-first review of implementation and regression evidence | PASS: initial P2 race fixed; final findings none |
| TC-BEPLAT | `TC-BEPLAT-001~004` execution disposition with named evidence | PASS: all four rows |
| adapter validator | HWI adapter validation | PASS: 0 errors / 0 warnings |
| document sync | PST document synchronization | PASS: 0 errors / 0 warnings |
| QA trace sync | Unit-to-QA trace synchronization | PASS: 0 errors / 0 warnings |

## TC-BEPLAT trace

| QA row | follow-up evidence obligation | current state |
| --- | --- | --- |
| `TC-BEPLAT-001` | `/healthz` remains contract-compatible after the logging change | PASS: focused platform 4 passed / 17 deselected |
| `TC-BEPLAT-002` | `/readyz` and DB readiness remain contract-compatible; unavailable external geo is not a readiness dependency | PASS: focused platform 4 passed / 17 deselected |
| `TC-BEPLAT-003` | changed location UPDATE is parameter-bound and logs remain masked | PASS: DB-approved 255 plus changed/all rule-gate 0/0/0 |
| `TC-BEPLAT-004` | access-log persistence, requestId shape, PII masking, single-flight, cache, and timeout behavior | PASS: focused 16 and final Check findings none |

## Ready-Set disposition

- `implementation_ready: true` for this exact UserAccessLog follow-up.
- `RS-002: prove_pass`; implementation, automated validation, rule-gates, final Check, `TC-BEPLAT-001~004`, adapter validation, document sync, and QA trace sync are PASS.
- Prior Database/Transaction and Middleware PASS evidence remains historical and must not be rewritten as evidence for this slice.
- `frontend-app/**` remains deferred.

## Go-Check closure guard

- Product and Check evidence is recorded in `output/go-check/20260711-user-access-log-hardening.md`.
- Adapter validation, document sync, and QA trace sync passed with 0 errors and 0 warnings; final closure evidence is complete.
- External geo calls in tests must be stubbed; no real external sharing or network lookup is authorized.
