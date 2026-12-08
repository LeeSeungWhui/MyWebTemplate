---
id: FE-APP-DEFERRED
type: index
domain: frontend-app
name: Frontend App Deferred Scope
spec_status: draft
build_status: planned
verification_status: blocked
priority: P2
source_of_truth: user_intent
owner: myweb-template
updated_at: 2026-06-04
last_verified_at: 2026-06-04
required_rules:
  - docs/common-rules.md
code_paths:
  - frontend-app/**
entrypoints:
  - App porting after Web completion
interfaces:
  - N/A
verification:
  - Not active in current Ready-Set
links:
  - COMMON-INDEX
---

# Frontend App Deferred Scope

`frontend-app/` is preserved but inactive in the 2026-06-04 Ready-Set reset.

Decision:

- Complete and prove `frontend-web/**` and `backend/**` first.
- Port the finished Web contract to App later.
- Do not run App lint/test, App QA, App dependency upgrade, or App implementation unless the user explicitly reactivates App work.

Current App baseline is documented only for future planning in `docs/architecture/framework-version-decision.md`.
