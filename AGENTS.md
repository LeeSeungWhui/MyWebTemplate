# AGENTS (MyWebTemplate HWI Work Harness)

This file is a thin execution adapter for MyWebTemplate. It inherits the shared `hwi-work-harness` lifecycle and the global OMP instructions (`/home/hwi/.omp/agent/AGENTS.md`), including AnchorMind, OMP task routing, and hwiServer Computer Use defaults. This adapter defines only project paths, active scope, commands, approvals, and evidence policy through `docs/hwi-work-profile.md`; it must not duplicate or override the common execution/lifecycle policy.

## Basic Paths

- Project root: `.`
- HWI project profile: `docs/hwi-work-profile.md`
- Docs root: `docs/`
- Previous docs archive: `docs_old/`
- Older CU/archive docs: `docs_old_legacy_cu_20260306/`
- Frontend web code: `frontend-web/`
- Backend code: `backend/`
- Frontend app code: `frontend-app/` (inactive; port after frontend-web is complete)
- Automation scripts: `scripts/cli/`
- Environment setup: `source ./env.sh`
- Runtime/evidence outputs: `output/`, `logs/`; historical outputs: `codex-state/`
- Version control: `git`

## Active Scope

- Default active scope is `frontend-web/**`, `backend/**`, and their docs.
- `frontend-app/**` is not an implementation or QA target until the user explicitly reactivates app work.
- The current product path is: complete and prove Web + Backend first, then port the finished Web contract to App.
- Do not mix App tasks into Web/Backend Ready-Set, Go-Check, rule-gate, or QA master unless the user explicitly changes the scope.

## Harness Routing

- Use `hwi-work-harness` for non-trivial planning, docs, implementation, review, QA, evidence, rule-gate, migration, or artifact intake.
- Use the bundle model:
  - `ready-set`: write/close planning docs before implementation.
  - `go-check`: implement and review one set unit at a time.
  - `prove`: run final evidence-backed QA only after the relevant Go-Check queue is complete.
- Before execution, follow OMP approval rules and the host approval boundaries in
  the global OMP instructions. The main task owns planning, scope, acceptance,
  final validation, and reporting. Use OMP's `task` tool with `scout` for read-only
  exploration, `task` for the single implementation writer per checkout, and
  `reviewer` for independent read-only review. Follow the harness worker ownership
  contract when active.
- A user's explicit implementation request authorizes bounded work in that
  scope. Ask separately only for external sharing,
  destructive browser actions, production operations, DB mutation, VCS
  mutation, or scope expansion. A current task's named non-production dev
  deploy/restart/diagnostics use global standing authorization.

## Source Of Truth Order

1. Current user instruction.
2. This `AGENTS.md` and `docs/hwi-work-profile.md`.
3. `docs/index.md`.
4. Relevant domain README.
5. Relevant module docs.
6. Relevant unit docs.
7. Existing code, tests, logs, browser/API evidence, and archived docs.

If docs and code disagree, report the drift. Do not silently merge the two states.

## AnchorMind

- Follow the global AnchorMind MCP instructions (`anchormind`, workspace `hwi-global`).
- Include `MyWebTemplate` plus the feature/domain in topic and keywords.
- Store only confirmed project-specific settings, repeated QA procedures, deployment procedures, decisions, or resolved errors.

## Document Sources

- HWI profile: `docs/hwi-work-profile.md`
- Project index: `docs/index.md`
- Frontend web docs: `docs/frontend-web/`
- Backend docs: `docs/backend/`
- App deferral note: `docs/frontend-app/README.md`
- Framework/version decision: `docs/architecture/framework-version-decision.md`
- QA master: `docs/ops/qa-master-test-cases.md`
- Ready-Set reports and row closure: `docs/set/`
- Full QA scenarios: `docs/qa/`

Do not delete legacy specs immediately. During Ready-Set, treat archived docs as source inputs and decide where their content belongs in the HWI structure.

## Rule Preset / Rule Gate

- Active common rule presets come from `docs/hwi-work-profile.md`.
- Rule documents, rule-gate templates, and policy text are inherited from the HWI Work Harness and related shared skills. Do not duplicate local rule documents under project docs unless the user explicitly asks for a project-specific override.
- Warning policy: warnings block completion unless an active unit/profile records a narrower exception.
- Before running project commands, apply `source ./env.sh` in the same shell invocation.
- Baseline commands:
  - `python3 scripts/cli/doc_sync_check_pst.py .`
  - `python3 scripts/cli/qa_case_sync_pst.py .`
  - `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
  - `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-rule-preset --all --fail-on-warn` (Stage 1 FE baseline)
  - `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn` (Stage 2+ full baseline)
  - Shared UI: `pnpm -C frontend-web --filter @myweb/ui run quality`
  - Core: `pnpm -C frontend-web --filter @myweb/web exec biome check . --error-on-warnings && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/web exec vitest run && pnpm -C frontend-web --filter @myweb/web run compiler:check`
  - From V2-011, also run Showcase: `pnpm -C frontend-web --filter @myweb/showcase exec biome check . --error-on-warnings && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/showcase exec vitest run && pnpm -C frontend-web --filter @myweb/showcase run compiler:check`
  - Core OFF artifact/SBOM: `python3 -B scripts/cli/check_ui_artifact.py ssr NITRO_DIR --app web --showcase-url '' --sbom FILE --retired valtio`
  - `pnpm -C frontend-web --filter @myweb/api-codegen run verify-generated`
  - `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest` (safe default; before `BE-PLATFORM-002` use `pytest`)
  - `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest` (explicit DB-mutation approval required)

## Framework Version Policy

- Current Web + Backend v2 framework baseline and clean-rewrite decisions are recorded in `docs/architecture/framework-version-decision.md`.
- Active v2 Web target: Node 26 LTS, TanStack Start + Vite 8 + React 19.3 + React Compiler 1.0 + Tailwind v4, TypeScript 7 (`tsgo`) in `frontend-web/apps/web`, `frontend-web/apps/showcase` (from V2-011), and `frontend-web/packages/ui`; TypeScript 6 remains isolated in `frontend-web/packages/api-codegen`.
- Active v2 Web contract (2026-12-12): rule preset `tanstack-start-rule-preset` (React Common Base v1.1 `RC-00`–`RC-29` + TanStack Start Extension v1.0 `TS-01`–`TS-10`). Public business HTTP is `GET`/`POST` only (`/{id}/update`, bodyless `/{id}/delete`). API runtime is the `Api.loadData`/`Api.useGet`/`Api.usePost` facade with central `QueryCache`/`MutationCache` `{code,message}` alarms and BFF safe error projection. Forms use the shared `@myweb/ui/form` `useAppForm` factory (+ Showcase `extendForm`) with Zod `parse()`. State is `useState`/`useImmer` plus SSR-isolated `Zustand` (`createStore` + Provider); Valtio `useEasyObjRef`/`useEasyListRef`/`bind` are removed. Styling is `rem`-only (1–2px hairline and DPR canvas geometry excepted) with `@theme` breakpoints 768/1280/1468px, and every component keeps the 7 section markers.
- Active v2 Backend target: `uv`, Python 3.15 default (CI 3.14 compatibility matrix), FastAPI/Starlette latest security patch with `lifespan`, SQLAlchemy 2.1 async + `asyncpg` + Alembic (PostgreSQL 17 single store for rate-limit, hop nonce, idempotency, refresh grace, and AEAD BFF sessions; Redis/Valkey removed per 2026-12-08 decision), `pwdlib` Argon2id, PyJWT.
- Legacy Next.js v1 is preserved at git tag `archive/v1-next`; no Next v1 coexistence or rollback path is maintained in v2.
- App dependency updates remain deferred until App porting is explicitly reactivated.

## TanStack Start & Build Policy

- Core (`frontend-web/apps/web`) and the separate Showcase (`frontend-web/apps/showcase`, introduced in V2-011) each use TanStack Start on Vite 8 (`@rolldown/plugin-babel` + `reactCompilerPreset()` before `@vitejs/plugin-react`). The single project profile scans both app/route roots, `frontend-web/packages/ui/src/{components,form,styles}`, and the Showcase-only component/`controls`/`form` roots. Require shared UI quality plus separate quality, Vitest and Compiler results for each app (exact Core 8 and Showcase 9 view identities plus every reached UI/form adapter).
- Loaders preload through `Api.loadData` only; views use `Api.useGet`/`Api.usePost`. `QueryClient` is per router/request, never a module singleton.
- Production server adapter (Nitro vs srvx) is decided in Stage 1 (`FE-WEB-START-003`) via the 7-gate PoC (`G1`–`G7`).
- Formatting/general lint uses Biome with `--error-on-warnings`; React Compiler/Hooks + TanStack Query/Router rules run via minimal blocking ESLint (`--max-warnings 0`) plus `hwi-rule-gate` (`tanstack-start-rule-preset`, `fastapi-backend-rule-preset`, `db-naming-rule-preset`).

## Browser / Design Evidence

- UI/design work uses Figma first when a Figma URL or node-id is provided.
- When no prepared design source exists, Set must record the fallback basis: current component library, neighboring route pattern, existing screen, or user-described intent.
- Functional smoke can use Playwright.
- Full browser QA uses hwiServer Computer Use (`mcp__hwiserver_computer_use__*`)
  against the real product route in the native `DISPLAY=:0` Chrome session.
  Playwright remains focused-smoke support and is not substitute Prove evidence.

## Completion Criteria

- Report the active profile, module/unit/QA docs used, changed files, commands run, results, skipped checks, and remaining risks.
- Keep Web + Backend evidence separate from App deferral.
- Separate environment blockers from product failures.
- Do not run production deploy/server operations, DB mutation, commit, stash, branch, or revert without explicit user approval. Named non-production dev operations in the current task use global standing authorization.
- `git commit` and `svn commit` messages must be Korean unless the user specifies otherwise.

## Local / Server Notes

- Local: `ssh hwibuntu`
- Server: `hwiServer` (this session)
