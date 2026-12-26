# AGENTS (MyWebTemplate)

This file is a thin execution adapter for MyWebTemplate. It inherits the global OMP instructions (`/home/hwi/.omp/agent/AGENTS.md`), including AnchorMind, OMP task routing, and hwiServer Computer Use defaults. This adapter defines only project paths, active scope, commands, approvals, and evidence policy through `docs/hwi-work-profile.md`; it must not duplicate or override the common execution policy.

## Basic Paths

- Project root: `.`
- HWI project profile: `docs/hwi-work-profile.md`
- Docs root: `docs/spec/` (5-tab portal)
- Previous docs archive: `docs_old/`
- Older CU/archive docs: `docs_old_legacy_cu_20260306/`
- Frontend web code: `frontend-web/`
- Backend code: `backend/`
- Frontend app code: `frontend-app/` (V2-016 implemented; CI quality/3-platform bundle target; Android/iOS device QA blocked)
- Automation scripts: `scripts/cli/`
- Environment setup: `source ./env.sh`
- Runtime/evidence outputs: `output/`, `logs/`; historical outputs: `codex-state/`
- Version control: `git`

## Active Scope

- Default active code scope is `frontend-web/**`, `backend/**`, `frontend-app/**`, and their `docs/spec/` pages.
- `frontend-app/**` is implemented under V2-016 and CI-blocking (quality, lint, typecheck, tests, 3-platform Expo bundle); Android/iOS real-device QA remains BLOCKED. Expanding App feature scope requires explicit user request. The approved scope is V2-034 (`docs/spec/1-plan/v2-034.html`): Stage 1 approved and U0 docs frozen on 2026-12-26. Per-unit status lives in its `#units` table.
- Keep Web/Backend rule-gate and evidence separate from App; Web rule presets do not judge App.

## Execution Routing

- Workflow: `planner` → `coder` → independent `reviewer`.
  - Plan: update the affected `docs/spec/` pages before implementation.
  - Implement one approved unit at a time: scoped tests, `hwi-rule-gate`, and smoke of changed runtime paths.
  - Run full QA only after the relevant units are implemented and reviewed.
- Before execution, follow OMP approval rules and the host approval boundaries in
  the global OMP instructions. The main task owns planning, scope, acceptance,
  final validation, and reporting. Delegation follows the global
  `Execution And Elastic Role Dispatch` section.
- A user's explicit implementation request authorizes bounded work in that
  scope. Ask separately only for external sharing,
  destructive browser actions, production operations, DB mutation, VCS
  mutation, or scope expansion. A current task's named non-production dev
  deploy/restart/diagnostics use global standing authorization.

## Source Of Truth Order

1. Current user instruction.
2. This `AGENTS.md` and `docs/hwi-work-profile.md`.
3. `docs/spec/` (5-tab portal; `docs/spec/index.html`).
4. Existing code, tests, logs, browser/API evidence, and archived docs (`archive/v1-next`, `docs_old/`).

If docs and code disagree, report the drift. Do not silently merge the two states.

## AnchorMind

- Follow the global AnchorMind MCP instructions (`anchormind`, workspace `hwi-global`).
- Include `MyWebTemplate` plus the feature/domain in topic and keywords.
- Store only confirmed project-specific settings, repeated QA procedures, deployment procedures, decisions, or resolved errors.

## Document Sources

- HWI profile: `docs/hwi-work-profile.md`
- Spec portal: `docs/spec/index.html` (5 tabs: `1-plan`, `2-tech`, `3-api-impl`, `4-screen`, `5-screen-impl`)
- Hop Signature v1 vectors: `docs/contracts/hop-signature-v1-vectors.json`
- Archived docs: `docs_old/`, `docs_old_legacy_cu_20260306/` (historical only)

`docs/spec/` pages are part of the change contract: update every affected spec page in the same task, with `planner` before multi-layer/API/schema work and independent `reviewer` before completion.

## Rule Preset / Rule Gate

- Active common rule presets come from `docs/hwi-work-profile.md`.
- Rule documents, rule-gate templates, and policy text are inherited from the global OMP instructions and shared HWI skills. Do not duplicate local rule documents under project docs unless the user explicitly asks for a project-specific override.
- Warning policy: warnings block completion unless an active unit/profile records a narrower exception.
- Before running project commands, apply `source ./env.sh` in the same shell invocation.
- Baseline commands:
  - `python3 /home/hwi/.omp/agent/skills/hwi-spec-portal/scripts/publish_spec.py --source docs/spec --slug mywebtemplate --dry-run` (`--allow-draft` while portal status is `draft`)
  - `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --changed --fail-on-warn`
  - `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --preset tanstack-start-rule-preset --all --fail-on-warn` (Stage 1 FE baseline)
  - `python3 /home/hwi/.omp/agent/skills/hwi-rule-gate/scripts/rule_gate.py . --profile docs/hwi-work-profile.md --all --fail-on-warn` (Stage 2+ full baseline)
  - Shared UI: `pnpm -C frontend-web --filter @myweb/ui run quality && pnpm -C frontend-web --filter @myweb/ui run test`
  - Core: `(cd frontend-web/apps/web && pnpm exec biome check . ../../project.ts ../../tools --error-on-warnings) && pnpm -C frontend-web --filter @myweb/web exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/web exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/web exec vitest run --coverage && pnpm -C frontend-web --filter @myweb/web run compiler:check && node --test frontend-web/tools/*.test.mjs`
  - From V2-011, also run Showcase: `pnpm -C frontend-web --filter @myweb/showcase exec biome check . --error-on-warnings && pnpm -C frontend-web --filter @myweb/showcase exec eslint src tests --max-warnings 0 && pnpm -C frontend-web --filter @myweb/showcase exec tsgo --noEmit && pnpm -C frontend-web --filter @myweb/showcase exec vitest run --coverage && pnpm -C frontend-web --filter @myweb/showcase run compiler:check`
  - Core OFF artifact/SBOM: `python3 -B scripts/cli/check_ui_artifact.py ssr NITRO_DIR --app web --showcase-url '' --sbom FILE --retired valtio`
  - Route JS budget (200,000 gzip bytes per screen): `python3 -B scripts/cli/check_ui_artifact.py budget NITRO_DIR --app web|showcase`
  - G-ART, only in a separate copy with an isolated PG17 on a port other than 5432: `pnpm -C frontend-web --filter @myweb/web run artifact:test -- headers isolation trust dashboard ime adapters a11y showcase`
  - `python3 -B scripts/cli/check_manual_api.py .`
  - App (coverage 70 or more on all four metrics; the `live` export only checks addresses and is not a deploy): `pnpm -C frontend-app exec expo install --check && pnpm -C frontend-app run lint && pnpm -C frontend-app run typecheck && pnpm -C frontend-app test && MYWEB_APP_TARGET=local pnpm -C frontend-app exec expo export --platform all --clear --output-dir dist/local && MYWEB_APP_TARGET=live pnpm -C frontend-app exec expo export --platform all --clear --output-dir dist/live && python3 -B scripts/cli/check_app_bundle.py frontend-app/dist/local frontend-app/dist/live`
  - `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=0 uv run pytest` (safe default)
  - `cd backend && BACKEND_CONFIG=config.test.ini APP_ENV=test MYWEB_TEST_DB_MUTATION_APPROVED=1 uv run pytest` (explicit DB-mutation approval required)

## Framework Version Policy

- Current Web + Backend v2 framework baseline and clean-rewrite decisions are recorded in `docs/spec/2-tech/decisions.html`.
- Active v2 Web target: Node 26 LTS, TanStack Start + Vite 8 + React 19.3 + React Compiler 1.0 + Tailwind v4, TypeScript 7 (`tsgo`) in `frontend-web/apps/web`, `frontend-web/apps/showcase` (from V2-011), and `frontend-web/packages/ui`; TypeScript 6 remains in the ESLint runner and the separate App toolchain.
- Active v2 Web contract (2026-12-16): rule preset `tanstack-start-rule-preset` (React Common Base v1.1 `RC-00`–`RC-29` + TanStack Start Extension v1.0 `TS-01`–`TS-10`). Public business HTTP is `GET`/`POST` only (`/{id}/update`, bodyless `/{id}/delete`). API runtime is the `Api.loadData`/`Api.useGet`/`Api.usePost` facade with central `QueryCache`/`MutationCache` `{code,message}` alarms and BFF safe error projection. Forms use the shared `@myweb/ui/form` `useAppForm` factory (+ Showcase `extendForm`) with Zod `parse()`. State is `useState`/`useImmer` plus SSR-isolated `Zustand` (`createStore` + Provider); Valtio `useEasyObjRef`/`useEasyListRef`/`bind` are removed. Styling is `rem`-only (1–2px hairline and DPR canvas geometry excepted) with `@theme` breakpoints 768/1280/1468px, and every component keeps the 7 section markers.
- Active v2 Backend target: `uv`, Python 3.15 default (CI 3.14 compatibility matrix), FastAPI/Starlette latest security patch with `lifespan`, SQLAlchemy 2.1 async + `asyncpg` + Alembic (PostgreSQL 17 single store for rate-limit, hop nonce, idempotency, refresh grace, and AEAD BFF sessions; Redis/Valkey removed per 2026-12-08 decision), `pwdlib` Argon2id, PyJWT.
- Legacy Next.js v1 is preserved at git tag `archive/v1-next`; no Next v1 coexistence or rollback path is maintained in v2.
- V2-016 App is implemented and CI-blocking; Android/iOS real-device QA remains BLOCKED, and expanding App scope still requires explicit user request.
- V2-034 App target (approved; implemented unit by unit, see `docs/spec/1-plan/v2-034.html#units`): catalog and NativeWind removed, 100% strict TypeScript in `src/`, one-way layers `lib → features/**/*.ts → api → features/**/*.tsx → App` with no import cycles (type-only included), Biome plus minimal ESLint, Jest coverage ≥ 70% on all four metrics, HBC ≤ 3.0 MB, fonts ≤ 100 KB, `local` and `live` exports. Change App scripts or CI steps only together with `scripts/cli/check_manual_api.py`; move App files listed in `scripts/cli/column_identity/scope.json` only together with that file and the profile's `column_identity_sha256`.

## TanStack Start & Build Policy

- Core (`frontend-web/apps/web`) and the separate Showcase (`frontend-web/apps/showcase`, introduced in V2-011) each use TanStack Start on Vite 8 (`@rolldown/plugin-babel` + `reactCompilerPreset()` before `@vitejs/plugin-react`). The single project profile scans both app/route roots, `frontend-web/packages/ui/src/{components,form,styles}`, and the Showcase-only component/`controls`/`form` roots. Require shared UI quality and tests plus separate quality, Vitest and Compiler results for each app (exact Core 8 and Showcase 9 view identities plus every reached UI/form adapter).
- Loaders preload through `Api.loadData` only; views use `Api.useGet`/`Api.usePost`. `QueryClient` is per router/request, never a module singleton.
- Production server adapter: Nitro chosen (see `docs/spec/2-tech/decisions.html`); rerun the Nitro artifact and the 7-gate PoC (`G1`–`G7`) on Vite/Nitro/Start upgrades. The rejected `srvx` adapter was removed in V2-033; compare another adapter only in a separate copy.
- Formatting/general lint uses Biome with `--error-on-warnings`, which also requires an explicit file extension on every relative import; React Compiler/Hooks + TanStack Query/Router rules run via minimal blocking ESLint (`--max-warnings 0`) plus `hwi-rule-gate` (`tanstack-start-rule-preset`, `fastapi-backend-rule-preset`, `db-naming-rule-preset`).

## Manual Product Extensions

- Follow the root README checklist: create the route trio, review the protected menu and reserved login return paths, then declare direct named frozen GET/POST constants (`method`, `path`, `access`, optional `query`/`idempotent`/`bodyless`) in `src/features/<domain>/<domain>Operations.ts` and register their private input/accept policies in `src/api/index.ts`. The BFF allowlist is derived from the same constants (`src/server/bffRoutes.server.ts`); never add a second allow table, and update the locked table in `tests/artifact/bffBoundary.test.ts`. Use `src/lib/api/queryKey.ts` for reads, invalidation and SSR. Never replace the three-method facade or create a second client.
- Keep imports one-way, type-only imports included: `lib → features/**/*.ts → src/api → features/**/*.tsx → routes`, where a later layer may import an earlier one and never the reverse; `server` imports only `lib` and `*Operations.ts`. Views (`.tsx`) never touch `queryClient`; cache updates live in feature `.ts` modules such as `taskQueries.ts` and `membershipCache.ts`.
- Register approved pages in `frontend-web/additional-pages.json` and compare exact compiler identities. Keep the framework route tree. For backend additions cover Router, service and SQL, ServiceError, metadata, Alembic and conftest cleanup, and update HTTP and consumer tests together.
- Zod is for user input only. Keep named validators outside screen JSX. The shared ValidationHost shows the first failed check once, then restores focus after confirm or Escape. Preserve network and server feedback.

## Browser / Design Evidence

- UI/design work uses Figma first when a Figma URL or node-id is provided.
- When no prepared design source exists, the plan must record the fallback basis: current component library, neighboring route pattern, existing screen, or user-described intent.
- Functional smoke can use Playwright.
- Full browser QA uses hwiServer Computer Use (`mcp__hwiserver_computer_use__*`)
  against the real product route in the native `DISPLAY=:0` Chrome session.
  Playwright remains focused-smoke support and is not a substitute for full-QA evidence.

## Completion Criteria

- Report the active profile, `docs/spec/` pages used, changed files, commands run, results, skipped checks, and remaining risks.
- Keep Web + Backend evidence separate from App CI/device QA evidence.
- Separate environment blockers from product failures.
- Do not run production deploy/server operations, DB mutation, commit, stash, branch, or revert without explicit user approval. Named non-production dev operations in the current task use global standing authorization.
- `git commit` and `svn commit` messages must be Korean unless the user specifies otherwise.

## Local / Server Notes

- Local: `ssh hwibuntu`
- Server: `hwiServer` (this session)
