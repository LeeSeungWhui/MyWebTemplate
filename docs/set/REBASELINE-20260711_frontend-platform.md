---
schema_version: hwi.set-report/v0
stage: set
status: prove_pass
closure_row_id: RS-001
unit_id: FE-WEB-PLATFORM-001
profile_id: myweb-hwi-work-profile
updated_at: 2026-07-12
set_execution_mode: answers_inferred
implementation_ready: true
row_state: prove_pass
verified_source_revision: a7dc2f718cc1102e42b3cb0c5216f340065703b7
verified_source_fingerprint: 83bb345a2178477ef5a8b67a7ee41cbbc81e3d1eca1fe2a0da3d8815bc7cd762
verified_source_worktree: dirty
current_coverage_source_revision: a7dc2f718cc1102e42b3cb0c5216f340065703b7
current_coverage_source_fingerprint: 83bb345a2178477ef5a8b67a7ee41cbbc81e3d1eca1fe2a0da3d8815bc7cd762
baseline_validation_status: pass_rule_gate_changed_30_files_all_266_lint_vitest_53_402_build
go_smoke_status: pass_local_production_browser_uicomp_001_010
browser_qa_status: pass_rs001_production_build_desktop_mobile_console_clean
check_status: pass_gpt_rs001_final_p0_p1_p2_0_0_0
prove_status: PASS_RS001_ALL_14_REQUIRED_ROWS
go_check_evidence_ref: output/go-check/20260712-rs001-uicomp-003-010-coverage-closure.md
prove_evidence_ref: output/prove/20260712-rs001-frontend-platform-r4.md
toolchain_warning_status: active_MYWEB_TOOLCHAIN_NODE26_DEP0205
---

# RS-001 Frontend Platform Rebaseline

## Set decision

- `RS-001` / `FE-WEB-PLATFORM-001` is closed at `prove_pass`.
- Active scope is the Next runtime, BFF/session boundary, shared component system, and the exact frontend tests and evidence required by the unit and QA contract.
- `frontend-app/**`, backend product work, dependency major upgrades, deploy/server/DB operations, VCS mutation, external sharing, and unapproved browser side effects remain excluded.
- Completed `RS-002~RS-005` rows remain historical `prove_pass` evidence and did not substitute for RS-001 execution.

## Current closure evidence

- Shared all-mode rule-gate: PASS, 266 files, errors 0, warnings 0, info 0.
- Frontend lint: PASS.
- Frontend Vitest: PASS, 53 files / 402 tests.
- Frontend production build: PASS on Next 16.2.7 Turbopack.
- Node 26 `[DEP0205] module.register()` originates from `@tailwindcss/node` 4.3.0 calling `module.register` and remains an active external toolchain warning under profile exception `MYWEB-TOOLCHAIN-NODE26-DEP0205`; it is not fixed or generally waived.
- The first aggregate RS-001 proof historically passed lint, 44-file / 186-test Vitest, production build, deploy smoke, and deployed `/component` checks but closed as FAIL (PASS 1 / FAIL 9). Its keyboard/focus/state defects and coverage omissions were remediated by the later P1/P2/R3/R4 slices; the report remains preserved as superseded evidence.
- The 2026-07-12 P1 remediation closed all eight P1 findings with lint 0/0, 45-file / 199-test Vitest, Next build, changed rule-gate 0/0/0, local Playwright regression actions, and independent GPT Check 0/0/0.
- The 2026-07-12 P2 remediation closes all nine original P2 findings plus the locally discovered `#tab-variants` anchor. Current evidence is focused P2 8 files / 48 tests, full Vitest 48 files / 210 tests, lint 0/0, Next 16.2.7 build PASS, changed rule-gate 13 source files with 0/0/0 findings, QA sync 8 units / 51 test cases with 0/0, local Playwright missing targets `[]` plus Input/Loading/EasyEditor accessibility proof, browser console 0/0, and accepted independent GPT Check P0/P1/P2 = 0/0/0.
- The bounded R3 coverage closure at revision `a7dc2f718cc1102e42b3cb0c5216f340065703b7`, dirty fingerprint `5ca179d7f32b570889fa710d6d551f19c7a485b7b5addfbcc16158b12013a103`, closes `TC-UICOMP-001~002`: the full documented Button matrix; NumberInput real long-press, locked states, controlled/EasyObj, dynamic and synchronous lock/unlock, and cleanup; and independent callback payloads for Checkbox, CheckButton, RadioButton, Radiobox, and Switch. NumberInput stale long-press/lock/timer lifecycle and CheckButton `event.detail` defects are closed.
- R3 validation is focused 3 files / 56 tests PASS, full frontend Vitest 49 files / 261 tests PASS, lint PASS, Next 16.2.7 Turbopack build PASS, changed rule-gate 9 source files 0/0/0, all rule-gate 264 files 0/0/0, `git diff --check` PASS, local production-build browser proof PASS, and accepted independent GPT Check P0/P1/P2 = 0/0/0.
- R4 at dirty fingerprint `83bb345a2178477ef5a8b67a7ee41cbbc81e3d1eca1fe2a0da3d8815bc7cd762` closes `TC-FEPLAT-001~004` and `TC-UICOMP-003~010` while preserving the R3 PASS for `TC-UICOMP-001~002`.
- R4 validation is full frontend Vitest 53 files / 402 tests PASS, lint PASS, Next 16.2.7 Turbopack build PASS, changed rule-gate 30 files 0/0/0, all rule-gate 266 files 0/0/0, QA sync 8 units / 51 cases / 0/0, `git diff --check` PASS, production-build desktop/mobile browser proof PASS, and accepted independent GPT Check P0/P1/P2 = 0/0/0.
- Exact public inventory is 33 components plus EasyObj, EasyList, and `useEasyEditor`; all 36 public items are dispositioned. `Slider` is absent and removed/not public. EasyTable sort and selection are `N/A_NOT_PUBLIC_CONTRACT`, not skipped.
- Overall RS-001 is PASS: required QA rows PASS 14 / FAIL 0 / BLOCKED 0 / SKIPPED 0 / NOT_RUN 0. The original aggregate FAIL report and bounded R3 remain historical evidence; R4 is canonical for the aggregate.

## Go-Check acceptance result

1. `/api/session/bootstrap` and `/api/bff/*` response, cookie, authentication, and runtime boundaries pass current tests.
2. The exported/documented component inventory and per-family behavior ledger are reconciled with no missing public behavior.
3. R3 PASS for `TC-UICOMP-001~002` is preserved; every remaining FEPLAT/UICOMP row has current PASS evidence.
4. Lint, full Vitest, production build, changed/all rule-gate, QA sync, diff check, and final GPT Check pass.
5. Production-build `/component` browser evidence covers desktop/mobile interactions, focus/a11y, PDF success/error, responsive width, and clean unexpected console output.

## Approval boundary

This record closes RS-001 Check and Prove. Safe local production-build browser QA was executed for the proof. It does not authorize deploy, remote server/DB operations, VCS mutation, external sharing, or activation of `frontend-app/**`.
