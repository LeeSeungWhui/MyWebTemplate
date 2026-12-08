---
schema_version: hwi.set-output/v0
id: MYWEB-REBASELINE-20260710-HARNESS-DELEGATION
type: set-output
stage: set
status: needs_rebaseline
implementation_ready: false
profile_id: myweb-hwi-work-profile
source_revision: 65a2b409536fdc32e6ffdb6785ad5600bf539a01
source_fingerprint: 2aaa9f79072ad1906c58dbb1456c237a3c1a9a2ac8c48501ae8a20a82c23dc89
source_worktree: dirty
source_snapshot_verified_at: 2026-07-10T12:39:33+09:00
updated_at: 2026-07-10
---

# MyWebTemplate Harness / Delegation Rebaseline

## Verdict

- `hwi-work-harness` and `delegation-guard` are hwiServer-wide common policy.
- MyWebTemplate `AGENTS.md` and profile are thin project adapters.
- HWI worker delegation is GPT-family only through the shared registry.
- The historical 2026-06-04 Ready-Set cannot authorize new Go work.
- The all-mode rule-gate baseline is clean; current state remains `implementation_ready: false` until the relevant task/unit Set contract, current final review, and required QA execution evidence are closed.

## Shared Delegation Changes

- Allowed worker route: registered OpenAI Codex GPT model through `codex-multi-agent`.
- Allowed external advisory route: approved ChatGPT GPT collaboration.
- Removed adapter skill directories: `agy-claude-review`, `agy-designer`, `hwi-codex-moonbridge-worker`.
- Prohibited route families: Gemini, Cursor, OpenCode Go, Claude/agy, DeepSeek, Kimi, and MoonBridge.
- Explicit user implementation requests authorize bounded GPT workers; external sharing, browser side effects, deploy/server/DB operations, VCS mutation, and scope expansion retain separate approval boundaries.

## Freshness Gate

- Active source paths: `frontend-web`, `backend`.
- Doc sync now compares the current Git revision, active-source fingerprint, and worktree state with the Ready-Set completion frontmatter.
- Any active-source change makes doc sync fail until the completion snapshot is intentionally refreshed.

## DB Test Safety

- Default backend pytest uses `MYWEB_TEST_DB_MUTATION_APPROVED=0` and skips PostgreSQL integration rows without opening the mutation path.
- DB integration requires explicit approval plus `MYWEB_TEST_DB_MUTATION_APPROVED=1`.
- Approved DB tests still require loopback host, a database name ending in `_test`, `SERVER.runtime=TEST`, and a database different from the main DB.

## Current Validation

| Check | Result |
| --- | --- |
| Shared skill frontmatter validation | PASS |
| HWI harness strict validation | PASS |
| Delegation gate fixture validation | PASS, including Gemini/OpenCode Go/Cursor/MoonBridge negative fixtures |
| Codex GPT read-only policy review | ACCEPTED; P0/P1 none, three validator P2 findings fixed and revalidated |
| Non-GPT adapter skill absence | PASS |
| DB safety unit tests | PASS, 5 |
| Safe backend pytest | PASS, 48 passed / 101 skipped |
| Frontend lint + test | PASS, 35 files / 149 tests; tracked Node 26 DEP0205 exception only |
| Independent Check review | PASS, final P0 / P1 / P2 findings none |
| PST doc sync | PASS, 0 errors / 0 warnings |
| QA trace sync | PASS, 8 units / 51 cases / 0 errors / 0 warnings |
| Changed rule-gate | PASS but scanned 0 files; not baseline evidence |
| Frontend all-mode rule-gate | PASS, 214 files / error 0 / warning 0 / info 0 |
| Backend + DB all-mode rule-gate | PASS, 50 files / error 0 / warning 0 / info 0 |
| Integrated all-mode rule-gate | PASS, 264 files / error 0 / warning 0 / info 0 |

## Remaining Go Blockers

The all-mode rule-gate baseline is clean and no unresolved rule finding remains.
Go remains blocked because the source changed after the historical final GPT
review, the relevant task/unit Set contract has not been refreshed, and required
QA execution evidence is still not current. These blockers keep
`implementation_ready: false` without broadening row readiness.
