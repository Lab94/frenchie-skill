# Standard Feature Workflow

`/prepare-feature` → `/documenting-code` when needed → `/requirement` → `/qa-analysis` → `/design` when user-facing → `/security-review` when risk is present → `/sa-analysis` → `/task-plan` → `/implement` → `/run-test` → `/walkthrough` → `/pr-review` → `/release-check` → explicit `/release` → `/job-done`.

`/prepare-feature` owns feature context, branch creation, and worktree setup. A freeform implementation request that mentions Method starts here when no active feature context exists.

Minimum artifact set before production edits for standard feature work:

- `state.json` from `/prepare-feature`.
- `01-requirement.md`.
- `02-acceptance-criteria.md`.
- `03-test-case.md`.
- `04-implementation-plan.md`.
- `05-design.md` for user-facing marketing, frontend, content, UI, navigation, page, component, or flow work.

The user can approve a documented skip for any artifact. Chat approval alone does not replace artifacts; record the skip in state or an artifact note before `/implement` edits production code.

Medium and Large tasks run this sequence in Lead / Implementer mode by default. The Lead runs `/requirement` through `/task-plan`, then `/walkthrough`, `/pr-review`, `/release-check` when recommended, and `/job-done`. The Implementer runs `/implement`, `/run-test`, and `/fix-review` from `11-implementer-handoff.md`. See `workflows/lead-implementer.md`.
