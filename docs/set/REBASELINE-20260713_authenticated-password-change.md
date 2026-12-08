---
schema_version: hwi.set-report/v0
stage: set
status: ready_set_complete
closure_row_id: RS-009
unit_id: BE-AUTH-003, FE-WEB-AUTH-003
profile_id: myweb-hwi-work-profile
updated_at: 2026-07-13
set_execution_mode: answers_inferred
user_approval: explicit_gg_2026-07-13
implementation_ready: true
row_state: ready_for_go_check
verified_source_revision: cf96852082a7ce3f08290121426d92a5ad2e1372
verified_source_fingerprint: ed6192b61df606a428821b3f46ddf290c09adb1ed8be6ac45a8f639230b59349
verified_source_worktree: clean
external_review_status: current_final_review_complete
external_review_evidence_ref: output/review/20260713-rs009-set-final-review.md
---

# RS-009 Authenticated Password Change Rebaseline

## Set decision

- The short approval was interpreted from the active conversation: add authenticated password change as the next bounded Web + Backend feature after `RS-008`; do not reopen App or outbound email.
- No prepared Figma/PPT source exists. UI Set uses the current auth cards, dashboard settings patterns, shared controls, and existing accessibility/error conventions as the no-design fallback.
- Active scope is `backend/**`, `frontend-web/**`, their focused tests, and corresponding docs/evidence. `frontend-app/**`, OAuth/SNS, provider mail, dependency upgrades, deploy, DB application, browser side effects, and VCS mutation remain excluded until separately approved.
- A prior Set worker did not return an acceptable sentinel before the bounded retry and is quarantined. No claim in this contract depends on that output.
- External ChatGPT collaboration was not approved. An internal session-bound GPT final Set review closed P0/P1/P2 at 0/0/0; evidence is `output/review/20260713-rs009-set-final-review.md`.

## Source baseline

- Clean revision: `cf96852082a7ce3f08290121426d92a5ad2e1372`.
- Clean fingerprint: `ed6192b61df606a428821b3f46ddf290c09adb1ed8be6ac45a8f639230b59349`.
- `RS-001~RS-008` remain historical `prove_pass`; no prior status is reopened by this row.

## Product contract

1. Add an authenticated Backend endpoint and Web settings surface that require the current password and two matching new-password inputs.
2. Preserve the centralized minimum-eight-character password policy, accessible field errors, deterministic focus, loading state, and double-submit protection.
3. A wrong current password returns a safe auth error and must not change password, auth version, sessions, cookies, or password-reset token state.
4. Success updates the password and increments the user's auth version atomically, clears current auth cookies, performs no auto-login, invalidates the old password plus all old access/refresh sessions, and preserves an unaffected user's session.
5. Success supersedes outstanding password-reset tokens for that user so a pre-change recovery link cannot overwrite the new credential.
6. The endpoint remains protected by authentication, Origin and JSON media policy, standard/OpenAPI error envelopes, requestId/masking rules, and existing settings/BFF boundaries.

## Risk and approval boundaries

- Highest risk is partial mutation: password, auth version, reset-token supersession, and cookie/session invalidation must produce one coherent outcome.
- Authentication errors must not expose password hashes, tokens, cookies, or internal exception text.
- Browser and PostgreSQL proof require isolated fixtures and explicit mutation approval. Planning/trace sync alone cannot satisfy these rows.
- No implementation, test, migration, browser, deploy, DB, VCS, or external-review PASS is claimed by this Set report.

## QA entry matrix

| case | stage | initial status | required evidence |
| --- | --- | --- | --- |
| TC-PWCHANGE-001 | go-smoke/prove | NOT_RUN | Web validation, focus/loading, mismatch/min-length behavior, and duplicate-submit suppression |
| TC-PWCHANGE-002 | go-smoke/prove | NOT_RUN | wrong-current-password response with no password/session/reset-token mutation |
| TC-PWCHANGE-003 | go-smoke/prove | NOT_RUN | atomic success, cookie clear, old credential/tokens invalid, new login, unaffected user, reset-token supersession |
| TC-PWCHANGE-004 | go-smoke/prove | NOT_RUN | unauthenticated, Origin/media/OpenAPI/error masking, BFF, and neighboring settings regression |

## Go queue and gates

1. `BE-AUTH-003` — Backend contract, transaction/session/reset-token behavior, focused tests.
2. `FE-WEB-AUTH-003` — authenticated settings UI and BFF interaction after Backend contract is stable.
3. Focused and full safe tests, lint/build where applicable, changed/all rule-gate, diff check, independent findings-first Check, and a complete four-row QA matrix.
4. Isolated PostgreSQL/browser Prove only after separate approval; record unavailable fixtures as `BLOCKED`, never PASS.

## Entry verdict

The row contract is `ready_for_go_check`, the final Set review is current, and the Ready-Set gate is `ready_set_complete` with `implementation_ready: true`. Begin with `BE-AUTH-003`; all four QA rows remain `NOT_RUN` until execution evidence exists.
