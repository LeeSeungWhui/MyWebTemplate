---
schema_version: hwi.set-report/v0
stage: set
status: prove_pass
closure_row_id: RS-008
unit_id: BE-AUTH-002, FE-WEB-AUTH-002
profile_id: myweb-hwi-work-profile
updated_at: 2026-07-13
set_execution_mode: answers_inferred
user_approval: explicit_gg_2026-07-13
implementation_ready: true
row_state: prove_pass
verified_source_revision: cf96852082a7ce3f08290121426d92a5ad2e1372
verified_source_fingerprint: ed6192b61df606a428821b3f46ddf290c09adb1ed8be6ac45a8f639230b59349
verified_source_worktree: clean
---

# RS-008 Password Reset Completion Rebaseline

## Set decision

- Active scope is `backend/**`, `frontend-web/**`, and their docs/tests for password-reset completion only.
- At Set entry, `frontend-app/**`, OAuth/SNS, dependency upgrades, production DB mutation, SMTP secret injection, deploy, commit/push, remote/server mutation were excluded. A later explicit operational approval authorized migration, isolated DB/browser mutation, deploy, and VCS. On 2026-07-13 the user explicitly kept SMTP/provider configuration and real external mail outside the active product baseline because no outbound mail infrastructure exists.
- User approval authorizes bounded GPT implementation workers for product code. Docs-only Set uses local `no_delegation` after the initial docs worker made no file progress within the timebox.
- Read-only security scout output is `needs-evidence` because the platform exposed only its final sentinel, not a full command transcript. Its material findings were independently verified locally and are inputs, not PASS evidence.

## Confirmed baseline

- Request route exists with canonical plus two compatibility aliases and generic `accepted` response.
- Current service does not query the account, issue/store a token, or send mail.
- Current access token validation is stateless and logout revokes only one refresh JTI.
- No mail sender/configuration or `/reset-password` Web route exists.
- Existing password policy is minimum 8 characters and PBKDF2 storage.

## Exact Go scope

1. Add explicit PostgreSQL migration for `T_PASSWORD_RESET_TOKEN` and `T_USER.AUTH_VERSION`; do not apply it in this stage.
2. Generate 256-bit opaque token, store SHA-256 only, supersede old tokens, expire at 30 minutes, and consume atomically.
3. Add SMTP-ready injected sender with single configured public Web origin and production configuration validation.
4. Add canonical complete API plus the Web-only one-segment compatibility alias, generic invalid/expired/used error, cookie clearing, password update, and access/refresh version invalidation.
5. Add `/reset-password#token=...`, immediately scrub fragment/history state, retain `/reset-password?token=...` only as legacy compatibility input, validate two new-password inputs, and provide safe success/recovery states.
6. Change forgot-password Web request to the canonical API and remove the old sample-only no-mail copy.

## Go acceptance

| case | required evidence |
| --- | --- |
| TC-RESET-001 | existing/missing request equivalence; canonical/aliases; no raw token in response/DB/log capture |
| TC-RESET-002 | expiry, supersede, atomic double-submit, reuse rejection, reset UI validation/history scrub |
| TC-RESET-003 | old/new password login, old access/refresh rejection, unaffected user compatibility, cookies cleared |
| TC-RESET-004 | injectable mail capture, correct fixed-origin link, production config fail-close, public response unaffected by delivery failure |

## Approval boundary and open prerequisite

At Set entry, source migration and example configuration could be written while migration application, SMTP configuration, real email, browser mutation, deploy, and VCS each required separate approval. Approval was later granted for migration, isolated DB/browser mutation, deploy, and VCS, all of which were executed. On 2026-07-13 the user decided to skip SMTP/provider configuration and real external mail delivery in the active baseline. Production mail readiness is not claimed: current deployed runtime cannot send password-reset email and email-based self-service recovery is unavailable.

## Go entry decision

`READY_FOR_GO` for `RS-008 / BE-AUTH-002 + FE-WEB-AUTH-002` only. Backend and Web workers may edit only the unit-listed product/test paths and must not apply migration, send real mail, use browser/network, deploy, or mutate VCS.

## Post-Go / Check evidence

- Backend: focused auth 100 passed/49 PostgreSQL integration skipped; full safe 288 passed/106 skipped; py_compile PASS.
- Web: focused 3 files/20 tests; full 55 files/421 tests; lint PASS; Next 16.2.7 build PASS with `/reset-password` route.
- Rule-gate: changed 14 files 0/0/0; all 272 files 0/0/0. `git diff --check` PASS.
- Independent GPT Check: Backend R3 P0/P1/P2 none; Web R3 P0/P1/P2 none after history-state, transient retry, cookie forwarding, focus, malformed token query, lock-order, TLS, and timing refinements.
- Go-smoke matrix: `TC-RESET-001~004` source/test rows PASS 4, FAIL 0, NOT_RUN 0.
- At this historical Post-Go checkpoint, the Prove matrix recorded live PostgreSQL migration/race, real SMTP, Browser cookie/session/history/mobile, and access-log masking as BLOCKED 4 pending separate operational approval and configuration.
- Evidence: `output/go-check/20260713-password-reset-completion.md`.

## Operational Prove follow-up (2026-07-13)

- Main PostgreSQL migration PASS: before state lacked `AUTH_VERSION`, reset table, and indexes; after the transactional migration, `AUTH_VERSION` count is 1 and the reset table plus both indexes are present.
- Backend PASS: DB-approved isolated `_test` suite 394 passed; safe re-run 288 passed/106 skipped; fragment-focused 10 passed/71 deselected.
- Web PASS: fragment-focused auth view 11 passed; full 55 files/422 tests; lint/build PASS; changed gate 2 product files 0/0/0; fragment refinement Check P0/P1/P2 none.
- Link contract: generated links use `/reset-password#token=...`; Web consumes fragment first, accepts legacy query fallback, and scrubs query/hash/history state.
- Release PASS: commits `fee3dba`, `b4bf946`, and `cf96852` pushed to origin/main; API/Web services active; public deploy smoke 6/6.
- Browser/log/cleanup PASS: public Playwright at 390x844 proved immediate fragment scrub, completion, session invalidation, old/new password behavior, reuse 400, and generic request copy. nginx recorded `reset_requests=1`, `query_token_requests=0`; DB cleanup ended with users/tokens 0. Screenshot: `output/prove/20260713-password-reset-mobile.png`.
- Runtime mail `SKIPPED_BY_USER_SCOPE_DECISION`: actual config has no `[PASSWORD_RESET]` section, delivery audit is `disabled`, and no real external email was delivered. The optional SMTP adapter remains disabled and available for a future provider activation.
- Prove disposition: `TC-RESET-001~003` PASS, `TC-RESET-004` SKIPPED; PASS 3 / SKIPPED 1 / BLOCKED 0 / FAIL 0 / NOT_RUN 0. RS-008 is scoped `prove_pass` with machine status `rs008_go_pass4_prove_pass3_skipped1`.
- Product limitation: current deployed runtime cannot send password-reset email, so email-based self-service password recovery is unavailable. Configure a provider and reopen this unit plus `TC-RESET-004` before claiming delivery readiness.
- Sample disclosure PASS: `/forgot-password` shows the exact no-email disclaimer in both accessible inline status and a 5-second info toast. Focused 14/full 422, lint/build/gate, final Check, deployed Playwright, and console 0/0 pass; screenshot is `output/prove/20260713-forgot-password-sample-toast.png`.
- User scope decision date: 2026-07-13.
- Canonical Prove evidence: `output/prove/20260713-password-reset-completion.md`.
