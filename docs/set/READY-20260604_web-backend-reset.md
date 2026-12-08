---
schema_version: hwi.ready-output/v0
stage: ready
status: draft
created_at: 2026-06-04T00:00:00Z
project_root: /data/workspace/My/MyWebTemplate
docs_base: docs
input_mode: mixed
---

# Ready Report: Web+Backend Docs Reset

## 1. Input Digest

- User intent: archive current docs into `docs_old`, rebuild Ready-Set around `frontend-web` and `backend`, defer `frontend-app`, and decide framework update policy.
- Active code roots: `frontend-web/`, `backend/`.
- Deferred code root: `frontend-app/`.
- Existing sources: archived current docs in `docs_old/`, older CU archive in `docs_old_legacy_cu_20260306/`, current manifests/locks, current code tree.
- Design source: no new prepared design source provided. Fallback is current component library and existing route conventions.

## 2. Module Candidates

| id | name | status | proposed_path | confidence | notes |
| --- | --- | --- | --- | --- | --- |
| FE-WEB-PUBLIC | Web Public Funnel | draft | docs/frontend-web/modules/public.md | medium | Public route family |
| FE-WEB-AUTH | Web Auth Boundary | draft | docs/frontend-web/modules/auth.md | medium | Web/BFF/auth UX |
| FE-WEB-DASHBOARD | Web Dashboard Workbench | draft | docs/frontend-web/modules/dashboard.md | medium | Protected screens |
| FE-WEB-PLATFORM | Web Runtime and Component Platform | draft | docs/frontend-web/modules/platform.md | medium | Next/BFF/components |
| BE-SAMPLE | Backend Public Sample API | draft | docs/backend/modules/sample.md | medium | Public sample API |
| BE-AUTH | Backend Auth and Session API | draft | docs/backend/modules/auth.md | medium | Auth/session backend |
| BE-DASHBOARD | Backend Dashboard and Profile API | draft | docs/backend/modules/dashboard.md | medium | Protected data APIs |
| BE-PLATFORM | Backend Runtime and Data Safety | draft | docs/backend/modules/platform.md | medium | Runtime/DB/observability |

## 3. Profile Draft / Update

- Profile path: `docs/hwi-work-profile.md`.
- Status: active profile reset.
- Default scope: Web + Backend.
- App scope: deferred.
- Framework decision: `docs/architecture/framework-version-decision.md`.

## 4. Discovery Needed

| item | why it matters | how to resolve | owner | blocks_set |
| --- | --- | --- | --- | --- |
| Final external review/local-only waiver | HWI Set default expects external challenge for non-trivial planning | run collaboration or user approves local-only | user/codex | yes |
| Existing dirty product-code baseline | Go must separate existing changes from future implementation | inspect/stage-specific review before Go | codex | yes |
| Test fixture readiness | Prove needs stable auth/DB fixtures | run focused test/smoke later | codex | no |

## 5. Ready Verdict

Ready result: can_proceed_to_set.

This Ready pass may write the reset docs, but Go remains blocked until Set/completion gate closure.
