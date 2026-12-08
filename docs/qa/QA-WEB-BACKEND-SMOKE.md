---
schema_version: hwi.qa-scenario/v0
id: QA-WEB-BACKEND-SMOKE
type: qa_scenario
domain: fullstack
name: Web Backend Full Template Smoke and Prove Scenario
status: archived
owner: myweb-template
updated_at: 2026-07-13
links:
  - COMMON-INDEX
  - FE-WEB-PUBLIC-001
  - FE-WEB-AUTH-001
  - FE-WEB-AUTH-002
  - FE-WEB-AUTH-003
  - FE-WEB-DASHBOARD-001
  - FE-WEB-PLATFORM-001
  - BE-SAMPLE-001
  - BE-AUTH-001
  - BE-AUTH-002
  - BE-AUTH-003
  - BE-DASHBOARD-001
  - BE-PLATFORM-001
---

# Web Backend Full Template Smoke and Prove Scenario

## 1. Scope

Active: v1 archive only (`archive/v1-next`); 아래 실행 대상·포트·결과는 역사 기록이다.

Deferred: `frontend-app/**`.

The v1 scenario was set for the historical 2026-06-04 queue only. v2의 활성 계약은 `docs/ops/qa-master-test-cases.md`와 `docs/set/READY-SET-GO-CHECK-QUEUE-20261207_v2-clean-rewrite.md`의 13개 QA 문서다.

Because MyWebTemplate is a template, this scenario covers the full default Web + Backend behavior surface, not only a minimal health/login/dashboard smoke. Required coverage includes public routes, portfolio, component catalog, sample app routes, login/signup/forgot-password/reset-password/session behavior, protected dashboard/tasks/settings, frontend runtime helpers, and backend API contracts.

UI component QA is a first-class requirement. A component cannot pass by screenshot/render alone or by a representative family sample. PASS requires every public/documented behavior offered by that component to be executed or explicitly dispositioned: docs examples, public props, variants, events/callbacks, controlled/bound state, disabled/readOnly/error/loading states, keyboard/focus/a11y, responsive behavior where applicable, overlay/timer/listener cleanup, and zero unexpected browser console errors.

Go-Check start guard:

- Baseline-review or otherwise separate existing dirty changes before new implementation edits.
- Keep `frontend-app/**` deferred and excluded unless App porting is explicitly reactivated.
- Treat missing live credentials, DB fixture, browser bridge, or auth fixture as `BLOCKED`, not product `FAIL`.

## 2. Execution Targets

The tester must record which target was used before executing any row.

| Target | Web base | API base | When to use |
| --- | --- | --- | --- |
| local-dev | `http://127.0.0.1:4000` | `http://127.0.0.1:4001` | local service smoke while dev servers are running |
| deployed-loopback | `https://hwiserver.duckdns.org` with loopback/host proof when needed | `https://hwiserver-api.duckdns.org` with loopback/host proof when needed | hwiServer nginx/service prove |

Required target evidence:

- service/process state when using deployed target;
- exact URL/API base;
- browser route used: hwiServer Computer Use via `mcp__hwiserver_computer_use__*` on native `DISPLAY=:0` Chrome, or explicit `BLOCKED` reason;
- fixture account source. Use only demo/test fixtures; never paste real credentials into evidence.

## 3. Fixture Contract

| Fixture | Required for | PASS condition | BLOCKED condition |
| --- | --- | --- | --- |
| Browser route | all `PW` rows | Chrome bridge connected, page can load, screenshots/logs can be captured when required | bridge unavailable after official connection check |
| Demo auth fixture | valid login and dashboard rows | login succeeds and protected dashboard/API can be reached | fixture missing, password unknown, auth store unavailable, or DB unreachable |
| Backend DB | `/readyz`, dashboard/profile/sample API rows | DB reports ready and rows/API fixtures exist or can be created safely in test scope | DB unreachable, schema missing, or destructive mutation not approved |
| API failure fixture | `TC-DASH-004` | failure can be induced without changing production data or secrets | no safe failure injection path; row is `BLOCKED`, not `PASS` |
| Component catalog | `TC-UICOMP-001~010` | `/component` opens and every exported/documented component behavior can be operated or dispositioned, with source-only files dispositioned | browser route unavailable, component fixture such as PDF sample missing, or repo inventory cannot be read |

## 4. Full Template Surface Matrix

Every Prove run must include these route families unless an explicit `SKIPPED` or `BLOCKED` disposition is recorded in the execution matrix.

| Family | Case ids | Required target surfaces | Required evidence |
| --- | --- | --- | --- |
| Public/site | TC-PUB-001~004, TC-TPL-001 | `/`, `/portfolio` | screenshots, route anchors, public navigation, console count |
| Component catalog | TC-TPL-002, TC-UICOMP-001~010 | `/component` plus repo component inventory | section anchors, per-component behavior ledger, interaction trace, focused Vitest slices, screenshots, console count, source-only disposition |
| Sample app | TC-TPL-003~006, TC-BESAMPLE-001~003 | `/sample`, `/sample/dashboard`, `/sample/crud`, `/sample/form`, `/sample/admin`, `/sample/portfolio`, sample APIs | route screenshots, safe action trace, API response summaries |
| Auth/session | TC-AUTH-001~004, TC-SESSION-001~004, TC-BEAUTH-001~004, TC-RESET-001~004, TC-PWCHANGE-001~004 | `/login`, `/signup`, `/forgot-password`, `/reset-password`, authenticated settings password-change surface, protected redirects, auth APIs | visible validation/login/reset/password-change state, one-time token/session invalidation proof, redacted response/cookie summary |
| Protected dashboard | TC-DASH-001~004, TC-BEDASH-001~004 | `/dashboard`, `/dashboard/tasks`, `/dashboard/settings`, dashboard/profile APIs | screenshots, query/tab state, API readback/error envelope |
| Platform/runtime | TC-FEPLAT-001~004, TC-BEPLAT-001~004 | middleware/BFF/runtime tests, `/healthz`, `/readyz`, SQL/logging/platform tests | command logs, health/ready JSON, masking/requestId evidence |

## 5. Evidence Matrix Template

Every Go smoke, Check closure, and Prove report must include a matrix with these columns.

| field | required content |
| --- | --- |
| `case_id` | ID from `docs/ops/qa-master-test-cases.md` |
| `stage` | `go-smoke`, `check`, or `prove` |
| `target` | `local-dev` or `deployed-loopback` |
| `auto` | `PW`, `PY`, `VT`, or `MANUAL` |
| `status` | `PASS`, `FAIL`, `BLOCKED`, or `SKIPPED`; `NOT_RUN` is allowed only before closure |
| `steps_summary` | exact page/API/test command steps actually executed |
| `evidence` | screenshot path, JSON path, command log, or response shape |
| `failure_or_blocker` | product divergence for `FAIL`, environment/fixture/tooling reason for `BLOCKED` |
| `owner_next_action` | code fix, fixture setup, doc correction, or none |

## 6. UI Component Prove Contract

The `/component` route is treated as a shipped template app surface. During Prove, the runner must operate every public/documented behavior each component provides. Focused Vitest can satisfy model/binding assertions, but browser evidence is still required for visible behavior unless the browser route is `BLOCKED`.

Current inventory source of truth:

- exported library: `frontend-web/app/lib/index.jsx`;
- source implementation files: `frontend-web/app/lib/component/**`;
- docs route components/examples: `frontend-web/app/component/docs/components/**` and `frontend-web/app/component/docs/examples/**`.

Current exported/documented inventory to cover:

| Inventory group | Components/items |
| --- | --- |
| Form controls | Input, Textarea, NumberInput, DateInput, TimeInput |
| Choice controls | Select, Combobox, Checkbox, CheckButton, RadioButton, Radiobox, Switch |
| Action/overlay controls | Button, Dropdown, Modal, Confirm, Drawer, Toast, Tooltip |
| Display/feedback controls | Alert, Badge, Card, Stat, Skeleton, Empty, Loading, Icon |
| Data/rich widgets | EasyTable, Table, Pagination, EasyChart, Tab, EasyEditor, PdfViewer |
| Data helpers/docs sections | EasyObj, EasyList, DataClass, useEasyEditor |
| Catalog aliases/compound docs | DateTime |
| Removed/dispositioned items | Slider — source/export/catalog에서 제거되어 활성 인벤토리에서 제외 |

`Slider` was removed from the source implementation, `Lib` export, and `/component` catalog. It is not part of the active Prove inventory and needs no behavior-ledger row unless the product reintroduces it.

Each component requires a behavior ledger. The ledger must be generated from source signature, docs section, examples file, and current tests. A component is not PASS until every behavior row is PASS or explicitly `BLOCKED`/`SKIPPED`.

| Ledger field | Required content |
| --- | --- |
| component | component/helper name |
| inventory source | export/docs/example/source path proving the behavior exists |
| behavior | prop, variant, event, state, binding mode, lifecycle, responsive, accessibility, or docs example |
| execution type | `VT`, `PW`, `MANUAL`, or combined |
| steps | exact test/browser/manual operation used |
| expected | visible state, DOM/model state, callback payload, API/binding effect, or cleanup expected |
| status | PASS, FAIL, BLOCKED, or SKIPPED |
| evidence | screenshot/log/test name/DOM assertion/console count |
| blocker_or_exception | required for BLOCKED/SKIPPED |

Minimum behavior dimensions per applicable component:

| Dimension | Required check |
| --- | --- |
| import/render | exported `Lib` import when applicable, docs mount, SSR/CSR/hydration safety |
| all docs examples | every item in `*Examples.jsx` is executed or dispositioned |
| public props | every prop exposed by source signature or docs is covered |
| variants | type, size, color, status, position, toolbar, layout, empty/loading variants |
| controlled/bound state | `value`, `checked`, `dataObj`, `dataKey`, EasyObj/EasyList, and controlled/uncontrolled warnings |
| events/callbacks | click/change/confirm/close/page/sort/upload-like callbacks and payloads |
| disabled/readOnly/loading | non-interactive or altered behavior is verified |
| validation/error/success | invalid/error/success/helper states are safe and visible |
| keyboard/focus/a11y | label, aria, Tab, Enter, Space, Escape, focus restore, focus trap |
| cleanup | overlays, timers, body scroll lock, listeners, and unmount cleanup |
| responsive/mobile | narrow/mobile layout and mobile TOC interactions where applicable |
| console/runtime | zero unexpected console errors, hydration errors, or React warnings |

| Component family | Components/examples | Minimum checks |
| --- | --- | --- |
| Form text/time controls | Input, NumberInput, Textarea, DateInput, TimeInput | every documented/source prop, example, type/change/clear, invalid/error/helper, disabled/readOnly/loading, binding, keyboard, and console behavior |
| Choice controls | Select, Combobox, Checkbox, CheckButton, RadioButton, Radiobox, Switch | every documented/source prop, option/filter/toggle behavior, one-vs-many state, callback payload, disabled/error, keyboard/focus, and binding behavior |
| Actions and overlays | Button, Dropdown, Modal, Confirm, Drawer, Toast, Tooltip | every documented/source prop, click/disabled/loading, open/close, Escape/backdrop, focus restoration, scroll lock, timer/position/type, and cleanup behavior |
| Display and feedback | Alert, Badge, Card, Stat, Skeleton, Empty, Loading, Icon | every documented/source prop, variant/status/icon/loading/empty behavior, accessible labels, and ambiguous-state checks |
| Data visualization | EasyTable/Table, Pagination, EasyChart | every documented/source prop, sort/page/select/filter/empty/loading/chart tooltip/legend/responsive behavior |
| Rich/document widgets | EasyEditor, PdfViewer, Tab, CodeBlock | every documented/source prop, editor mode/toolbar/content/readOnly/error/loading/success, PDF toolbar/file/error, tab/copy behavior |
| Data/binding primitives | EasyObj, EasyList, useModelValue, page data helpers | every documented/source helper behavior, no stale reads/lost updates/proxy invariant breakage, no controlled/uncontrolled React warning |
| Accessibility/responsive | component catalog TOC/mobile TOC plus all interactive widgets | keyboard traversal, visible focus, aria labels, mobile TOC open/close by Escape/backdrop, console error count |
| Inventory completeness | exported library, docs catalog, examples catalog, source-only files | every exported/documented component is mapped to a family above; source-only files are explicitly dispositioned and not silently omitted |
| Behavior-ledger completeness | per-component source/docs/examples/tests inventory | every behavior row for every component is PASS/FAIL/BLOCKED/SKIPPED with evidence; no silent omission |

Component PASS is forbidden when:

- the component or any provided behavior was only rendered but not operated/dispositioned;
- state changed visually but controlled/bound model state or callback payload was not asserted by test or DOM evidence;
- any documented example or public prop/state/event path is missing from the ledger;
- a modal/drawer/dropdown/tooltip cannot be closed by its intended path;
- keyboard focus is trapped or lost without a documented exception;
- browser console shows an unexpected runtime error;
- fixture absence is recorded as PASS instead of `BLOCKED`.

## 7. Go-Check Smoke Matrix

Go-Check smoke is the focused evidence required before a row can pass Check. It is not the full Prove run. A Go report must include this matrix or an equivalent case-by-case matrix.

| Queue | Required rows | Minimum execution recipe | Closure rule |
| --- | --- | --- | --- |
| RS-001 FE-WEB-PLATFORM-001 | TC-FEPLAT-001~004, TC-UICOMP-001~010 | run `pnpm -C frontend-web lint`, targeted Vitest for middleware/BFF/components/page data/UI components, browser `/component` component behavior smoke, component inventory reconciliation, behavior-ledger reconciliation, rule-gate changed scan, dependency baseline note | every required row must be PASS/FAIL/BLOCKED; NOT_RUN blocks row closure |
| RS-002 BE-PLATFORM-001 | TC-BEPLAT-001~004 | run backend pytest platform/SQL/observability slices, call `/healthz` and `/readyz` on target, capture JSON response shape | every required row must be PASS/FAIL/BLOCKED; NOT_RUN blocks row closure |
| RS-003 BE-AUTH-001 / FE-WEB-AUTH-001 | TC-BEAUTH-001~004, TC-AUTH-001~004, TC-SESSION-001~004 | backend auth pytest, browser login/signup/forgot-password render, invalid login, protected redirect, valid login/session reset when demo fixture is available | auth fixture absence is BLOCKED; valid-login/session rows cannot be silently omitted |
| RS-004 BE-SAMPLE-001 / FE-WEB-PUBLIC-001 | TC-BESAMPLE-001~003, TC-PUB-001~004, TC-TPL-001~006 | backend sample pytest/API response, browser `/`, `/portfolio`, `/sample`, all sample detail routes, public navigation screenshot/log | browser/tooling absence is BLOCKED; public/sample route product mismatch is FAIL |
| RS-005 BE-DASHBOARD-001 / FE-WEB-DASHBOARD-001 | TC-BEDASH-001~004, TC-DASH-001~004 | backend dashboard/profile pytest/API readback, browser authenticated dashboard/tasks/settings, safe failure fixture for error UI if available | missing auth/API-failure fixture is BLOCKED; dashboard data crash is FAIL |
| RS-009 BE-AUTH-003 / FE-WEB-AUTH-003 | TC-PWCHANGE-001~004 | backend authenticated password-change tests first; then Web validation/focus/loading and one-request behavior; isolated wrong-password/no-mutation and success/session/reset-token readback; unauthenticated, Origin/media/OpenAPI/BFF/settings regression | all four rows begin NOT_RUN; missing isolated DB/browser mutation approval is BLOCKED; final Set review must clear before Go starts |

Required row statuses:

- `PASS`: expected behavior observed with named evidence.
- `FAIL`: product behavior diverges from this scenario or the unit contract.
- `BLOCKED`: environment, credentials, fixture, browser route, DB, or tooling prevents a product verdict.
- `NOT_RUN`: temporary planning/execution state only. Any required `NOT_RUN` row blocks Go-Check closure.

Trace sync, QA catalog sync, and Ready-Set row closure do not count as smoke execution.

## 8. Prove Route

Prove runs after all relevant Go-Check rows are complete.

1. Re-run service/API readiness for the selected target.
2. Execute all P0 rows in `docs/ops/qa-master-test-cases.md`, including all `TC-UICOMP-*` P0 component rows.
3. Execute P1 rows that have available fixtures; mark unavailable fixture rows `BLOCKED` with a concrete blocker.
4. Capture browser screenshots for public, portfolio, component catalog, sample routes, login, signup, forgot-password, dashboard, tasks, and settings rows when the browser route is available.
5. Capture component behavior-ledger rows for every UI component in section 6. Screenshots without action traces and per-behavior status are insufficient.
6. Capture API JSON summaries for health, ready, auth, sample, dashboard, and profile rows.
7. Record browser console errors separately from product failures.
8. Produce a Prove report under `output/prove/<date>-<scope>/`.

Prove may reuse Go smoke evidence only when the evidence is current for the same target, named, and sufficient for the Prove row.

## 9. FAIL vs BLOCKED Triage

| Situation | Status | Example |
| --- | --- | --- |
| Required route returns 404/500 while services and fixtures are available | FAIL | `/dashboard` loads but shows data fetch error with valid auth |
| hwiServer Computer Use unavailable before any page can be inspected | BLOCKED | Computer Use readiness and `doctor` recovery cannot reach the real route |
| Demo fixture login succeeds but dashboard table crashes | FAIL | visible React/runtime error or backend 500 |
| Demo fixture missing or auth DB unavailable | BLOCKED | valid-login row cannot establish credentials |
| API failure UI cannot be safely induced in current target | BLOCKED | no approved way to force dashboard API error |
| PDF component fixture is missing but `/component` otherwise works | BLOCKED for the PDF-specific row only | record fixture gap under TC-UICOMP-006 |
| Component renders but click/input/toggle does not change expected state | FAIL | render-only is not enough for PASS |
| Overlay opens but cannot close by intended close/Escape/backdrop path | FAIL | TC-UICOMP-003 product behavior mismatch |
| Exported or documented component is missing from QA evidence | FAIL | TC-UICOMP-009 inventory coverage mismatch |
| Public/documented component behavior is missing from the behavior ledger | FAIL | TC-UICOMP-010 behavior coverage mismatch |
| Source-only component exists but has no export/docs/test disposition | FAIL or BLOCKED pending product decision | an unresolved source-only item cannot be silently omitted |
| Trace sync passes but row was not executed | NOT_RUN | `qa_case_sync_pst.py` only |

## 10. Evidence Required

- command/gate name and result;
- URL/API/route touched;
- input fixture used, with secrets omitted/redacted;
- visible state or response shape;
- UI component family, operated control, and before/after state;
- screenshot/log/API output when needed;
- browser console error count for browser rows;
- blocker reason if credentials, DB fixture, toolchain, or browser route prevents a verdict;
- QA execution matrix with every required row marked PASS, FAIL, or BLOCKED before any Go-Check closure claim.
