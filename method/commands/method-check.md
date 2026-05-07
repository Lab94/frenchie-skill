# /method-check

Read-only Method health check for the user's project and current feature.

Validate config schema/defaults, artifact existence, required sections, state sanity, stale artifacts, worktree path existence, branch alignment, `skillTriggers`, cross-model review settings, template validity, and the recommended next command.

When the recommended next command is `/implement`, also run the pre-implement contract:

- no unresolved `state.json.openQuestions[]`
- no non-canonical numbered artifacts
- no standalone Method-owned companion artifact such as `security-review.md` in `state.json.artifacts`
- task-type-specific required artifacts exist and are not stale:
  - `new-feature` / `bug-fix`: `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`
  - `hotfix`: `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`; `04-implementation-plan.md` is optional for SEV4
  - `documentation`, `refactor`, `tech-debt`, `dep-bump`, `spike`: `01-requirement.md`
- user-facing work has `05-design.md`
- behavior, billing, security, logging, storage, and async lifecycle decisions do not contradict across artifacts

If `state.json` is invalid, include a repair state.json note in `## Risks / Blockers`: regenerate it from the canonical artifacts with `schemaVersion`, `artifactRoot`, and `artifacts.{file}.status` plus `artifacts.{file}.dependencies`.

## Decision Reconciliation

When the recommended next command is `/implement`, run a semantic consistency pass before recommending implementation:

- Scan critical nouns and decision terms across the artifact set: auth scopes, billing units, job lifecycle, storage policy, logging/PII, external service clients, feature flags, and user-visible UX.
- Flag stale decisions left behind after a direction change, such as an old OAuth scope or old data lifecycle policy that contradicts the latest requirement.
- Confirm `04-implementation-plan.md` has a single `Chosen Implementation Boundaries` answer for each important technical boundary.
- If a contradiction is found, recommend artifact repair or `/redo` of the stale stage before `/implement`; still allow user override after explicit confirmation.

Output:

```md
## Active Feature
## Current Stage
## Artifact Status
## Gate Status
## Worktree Status
## Config Status
## Risks / Blockers
## Recommended Next Command
```

The **Active Feature** section reports which feature folder this session resolved using the rules in `skills/core/state-check.md` (worktree path → branch → most-recently-modified). When multiple worktrees are open simultaneously, this is what tells the user which feature each session is acting on.

Alias: `/frenchie-method-check`.
