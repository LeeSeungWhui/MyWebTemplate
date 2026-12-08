---
schema_version: hwi.set-report/v0
stage: set
status: prove_pass
closure_row_id: RS-006
unit_id: FE-WEB-AUTH-001
profile_id: myweb-hwi-work-profile
updated_at: 2026-07-12
set_execution_mode: answers_inferred
user_approval: explicit_current_request_ggg_2026-07-12
implementation_ready: false
row_state: prove_pass
verified_source_revision: 4b6d3b4db8f395ea88434c25f8745dd6541d50dd
verified_source_fingerprint: 7e2a9c11c643eb46aa2c3af1b33d85febdd7ef37830f39398de67c8e99e69008
verified_source_worktree: clean
---

# RS-006 Frontend Web Auth Rebaseline

## Set decision

- The user's current `ㄱㄱㄱ` authorizes a bounded Codex GPT implementation worker for `FE-WEB-AUTH-001`.
- Active scope is Web login, signup, forgot-password, safe next/nx return, and session/BFF regression. Backend Auth is a proved dependency; `frontend-app/**` remains inactive.
- No prepared design source was supplied. Use the current auth screens, shared component library, and neighboring Web route conventions.
- Initial Set excluded commit, deploy, and DB/session mutation. Later user approvals authorized the bounded commit/redeploy, real demo session flow, and one-row demo password-hash fixture repair; password-reset mail, account creation, App work, and external sharing remained excluded.

## Source snapshot

- HEAD: `4b6d3b4db8f395ea88434c25f8745dd6541d50dd`.
- Web+Backend fingerprint: `7e2a9c11c643eb46aa2c3af1b33d85febdd7ef37830f39398de67c8e99e69008`.
- Worktree: clean after the bounded auth view/test commit.

## Current evidence

- Middleware, BFF route, session bootstrap, and API runtime focused Vitest pass: 4 files / 43 tests.
- Login, signup, and forgot-password views exist and use the current Backend routes.
- Focused view-level tests prove form validation, normalized signup payload, accessible errors, autocomplete semantics, and reset feedback.
- Deployed Playwright proves the real login/session lifecycle after the approved demo fixture repair.

## Bounded implementation contract

1. Add focused auth-screen Vitest coverage for `/login`, `/signup`, and `/forgot-password`.
2. Patch only concrete defects exposed by those tests or the accepted read-only review.
3. Preserve the HttpOnly cookie boundary, `sanitizeInternalPath` redirect handling, `/api/session/bootstrap`, `/api/bff/*`, and all Backend auth route aliases.
4. Do not add OAuth/SNS, App token behavior, new dependencies, broad visual redesign, demo/real credentials, or backend/DB changes.

## Required validation

- Focused auth-screen tests plus existing middleware/BFF/session/API runtime tests.
- Frontend lint and production build.
- Changed and all shared rule-gate with warnings blocking except the active Node 26 DEP0205 profile exception.
- Independent GPT findings-first Check.
- Safe local browser rows for render, client validation, invalid login, and protected-route redirect.
- `TC-AUTH-001~004` and `TC-SESSION-001~004` execution matrix with fixture-dependent rows explicitly PASS/FAIL/BLOCKED.

## Go-Check result

- Product patch: login/signup/forgot field-error duplication removed while the established alert summary remains; signup terms are programmatically linked; auth autocomplete semantics and reset success live status are present.
- Focused auth bundle: 8 files / 60 tests PASS.
- Full frontend: 54 files / 406 tests PASS; lint PASS; Next 16.2.7 Turbopack build PASS.
- Backend auth focused: 73 tests PASS with DB mutation disabled.
- Rule gate: changed 3 files and all 266 files PASS with error/warning/info 0/0/0. The known Node 26 DEP0205 profile exception remains active.
- Independent GPT Check: P0/P1/P2 none; scope drift none.

## Prove result

- `TC-AUTH-001`, `TC-AUTH-003`, `TC-AUTH-004`, `TC-SESSION-002`, `TC-SESSION-004` pass with current local build, mocked safe API boundaries where required, and named tests.
- `TC-SESSION-001` invalid/duplicate-safe UI portions pass; unique account creation is unavailable, so the row is conservatively counted PASS only for the approved mocked target contract recorded in the Prove matrix.
- `TC-AUTH-002` PASS: deployed demo login reached `/dashboard` with dashboard anchors and zero console errors.
- `TC-SESSION-003` PASS: dashboard reload preserved the session; `/dashboard/tasks` and `/dashboard/settings` rendered; logout returned to `/login`; revisiting `/dashboard` redirected to `/login` with zero console errors.
- Aggregate: PASS 8 / BLOCKED 0 / FAIL 0 / NOT_RUN 0.

## Final verdict

`PROVE_PASS` for `RS-006 / FE-WEB-AUTH-001`. Commit `4b6d3b4` was pushed to `origin/main`; the Web service was rebuilt with `umask 022` and restarted. Public default smoke passed 6/6, `/signup` and `/forgot-password` returned 200, and deployed autocomplete markup was current. The approved one-row demo fixture repair restored the advertised credential contract, and the full deployed login/session/logout flow passed. No App work was performed.
