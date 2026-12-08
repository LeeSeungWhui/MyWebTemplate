---
schema_version: hwi.set-output/v0
id: MYWEB-REBASELINE-20260710-SAMPLE-DISPLAY-POLISH
type: set-output
stage: set
status: set
implementation_ready: true
profile_id: myweb-hwi-work-profile
source_revision: 65a2b409536fdc32e6ffdb6785ad5600bf539a01
source_fingerprint: 2aaa9f79072ad1906c58dbb1456c237a3c1a9a2ac8c48501ae8a20a82c23dc89
source_worktree: dirty
source_snapshot_verified_at: 2026-07-10T12:39:33+09:00
updated_at: 2026-07-10
---

# Sample Display Polish Rebaseline

## 1. Set Verdict

- Selected row: `RS-004 / FE-WEB-PUBLIC-001`.
- Set execution mode: `answers_inferred` from the user's explicit `수정 가자` after the sample-quality review.
- Status: `set`; `implementation_ready: true` applies only to `RS-004` and the exact file/scope contract below.
- External ChatGPT sharing was not approved and was not used.
- The protected dashboard row `RS-005` is not in scope. `/sample/dashboard` belongs to the public sample funnel.

## 2. Design Basis

No prepared Figma/PPT design source was supplied. The approved fallback basis is:

- the current MyWebTemplate component library and neighboring sample routes;
- deployment screenshots captured on 2026-07-09;
- the current code diagnosis of `EasyChart`, `EasyTable`, `/sample/dashboard`, and `/sample/portfolio`;
- the user's direction to fix the identified component and page-level quality gaps.

The visual target is a quiet, professional SaaS/admin sample suitable for a public portfolio link. This pass must improve polish without introducing a new unrelated design language.

## 3. Included Scope

1. `frontend-web/app/lib/component/EasyChart.jsx`
   - make chart margins and axis width safe for rendered tick labels;
   - provide an explicit legend font-size contract instead of accepting an ignored prop;
   - prevent donut labels and the bottom legend from overlapping at compact heights;
   - preserve tooltip, loading, empty, and error behavior.
2. `frontend-web/app/lib/component/EasyTable.jsx` and public-sample consumers only when required
   - preserve horizontal scrolling;
   - expose a clear mobile scroll affordance or an equivalent responsive presentation without hiding data.
3. `frontend-web/app/sample/dashboard/**`
   - consume the corrected chart/table contracts;
   - keep sample values and dates human-readable;
   - avoid clipping, label collisions, and incoherent mobile truncation.
4. `frontend-web/app/sample/portfolio/**`
   - keep real preview assets visible and stable during ordinary navigation and portfolio capture;
   - replace hardcoded emoji architecture symbols with the existing icon system;
   - sharpen offer/CTA copy only as needed to make the public sample purpose immediately clear.
5. Focused component and sample-view tests for the changed contracts.
6. Browser-warning recovery may add a per-link prefetch control to the shared Footer and disable prefetch only for the sample shell's heavy `/component` link.

## 4. Excluded Scope

- `frontend-app/**`, backend behavior, protected `/dashboard/**`, authentication, database, deployment, server operations, and VCS mutation;
- major dependency upgrades, a new design system, broad page redesign, or invented customer/production claims;
- edits to pre-existing dirty files unless a later re-gate explicitly adds one.

## 5. Acceptance Criteria

| ID | Acceptance criterion | Evidence |
| --- | --- | --- |
| SDP-AC-01 | `EasyChart` no longer relies on the fixed `left: 4` / `YAxis width: 36` combination when formatted ticks need more room. | focused component test and source review |
| SDP-AC-02 | Legend font sizing is an implemented/documented prop or the dead consumer prop is removed; no ignored `legendFontSize` remains. | focused component/sample-view test |
| SDP-AC-03 | A compact 180px donut does not render full external slice labels into the same region as its bottom legend. Tooltip/detail access remains available. | focused test plus visible smoke |
| SDP-AC-04 | At mobile width, the recent-work table is either fully discoverable by an explicit horizontal-scroll affordance or rendered through an equally complete responsive mode. | visible smoke and accessibility/source review |
| SDP-AC-05 | `/sample/portfolio` uses repository-native icons/assets, its three preview images do not appear as unfinished blank panels during ordinary inspection, and the public offer/CTA remains truthful. | route smoke and screenshot |
| SDP-AC-06 | Existing loading, empty, error, tooltip, navigation, and public-auth boundary behavior has no regression. | lint, focused/full tests, QA rows |
| SDP-AC-07 | Rule-gate, lint, and tests finish with no unapproved warning. The tracked Node 26 `DEP0205` exception remains the only permitted toolchain warning. | command output |

## 6. QA Mapping

- `TC-TPL-003`: `/sample`, `/sample/dashboard`, and `/sample/portfolio` stable public rendering.
- `TC-UICOMP-005`: `EasyChart` legend/tooltip/responsive behavior and `EasyTable` responsive behavior.
- `TC-PUB-003`: concrete sample detail route stability and console/runtime error check.
- `TC-PUB-001~004`: public route/auth boundary and navigation regression where applicable.

Go smoke must disposition every in-scope row as `PASS`, `FAIL`, or `BLOCKED`. Trace sync alone is not execution evidence.

## 7. Dirty Baseline Separation

The pre-Go worktree already contains unrelated edits in backend auth/OpenAPI tests and several frontend shell/runtime/auth files. This task must not overwrite or absorb those changes. Its product-code allowlist is limited to the files named in Included Scope plus directly corresponding focused test/docs files that the Go gate records before launch.

## 8. Stage Routing

- Set write: two `codex-gpt-5/high` attempts produced no edit and no sentinel; both outputs are quarantined. A documented local takeover created this narrow contract.
- Set review: one `codex-gpt-5/high` read-only review attempt also produced no sentinel. Repeated adapter unavailability triggered the shared guard's documented local-review exception.
- Go: registered Codex GPT implementation worker, patch-only, exact file allowlist.
- Check: findings-first registered Codex GPT review worker or a documented local exception.
- Prove: execute current QA rows with original browser/command evidence; browser unavailability is `BLOCKED`, not PASS.

## 9. Set Review Disposition

- Worker acceptance: three worker attempts are `quarantined` for missing sentinel/no output; none changed a repository file.
- Local findings-first review: P0 none, P1 none, P2 none.
- Doc sync: PASS, `0 errors / 0 warnings`.
- QA trace sync: PASS, `8 units / 51 cases / 0 errors / 0 warnings`.
- Local-only basis: external sharing was not approved; the user explicitly requested implementation after reviewing the concrete defects; scope is restricted to `RS-004` and excludes existing dirty files.
- Verdict: `READY_FOR_GO` for `RS-004` only.

## 10. Go Entry Conditions

- Run `delegation-guard` again with a new implementation-worker contract before product-code edits.
- If the GPT worker route repeats the missing-sentinel/no-output failure, use a documented Go local-takeover exception rather than a forbidden adapter.
- Preserve the exact product-code/test allowlist and the existing dirty baseline separation.
