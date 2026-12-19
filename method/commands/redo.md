# /redo

Mark a Method stage as needing rework. Cascades staleness to all downstream artifacts so `/method-check` and `/frenchie-method` accurately reflect what is current.

Syntax: `/redo <stage>`

Aliases: `/frenchie-redo`.

## Stages

| Argument | Artifact | Downstream cascade |
|----------|----------|--------------------|
| `requirement` | `01-requirement.md` | `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`, `05-design.md`, `11-implementer-handoff.md`, `06-test-report.md`, `09-release-checklist.md` |
| `qa-analysis` | `03-test-case.md` | `04-implementation-plan.md`, `11-implementer-handoff.md`, `06-test-report.md`, `09-release-checklist.md` |
| `design` | `05-design.md` | `04-implementation-plan.md`, `11-implementer-handoff.md`, `06-test-report.md`, `09-release-checklist.md` |
| `sa-analysis` | `04-implementation-plan.md` | `11-implementer-handoff.md`, `06-test-report.md`, `09-release-checklist.md` |
| `run-test` | `06-test-report.md` | `09-release-checklist.md` |
| `walkthrough` | `07-walkthrough.md` | `08-review-report.md`, `09-release-checklist.md` |
| `pr-review` | `08-review-report.md` | `09-release-checklist.md` |
| `release-check` | `09-release-checklist.md` | (none) |

`security-review` and `task-plan` do not produce a single canonical artifact — `/redo` does not accept them as direct stages. To redo security analysis, redo the upstream stage (`requirement` or `sa-analysis`) and re-invoke `/security-review`. `/task-plan` writes `11-implementer-handoff.md` only in Lead / Implementer mode; to refresh it, redo the upstream stage and re-run `/task-plan`.

If `/redo design` changes user-facing affordances (button labels, control visibility, flow ordering), also `/redo qa-analysis` afterward. The cascade table does not auto-invalidate `qa-analysis` on `design` because most design redos are visual (color, spacing, typography) and do not affect Gherkin scenarios — but the moment a label or control changes, scenarios like *"Then the user clicks Save"* become stale and the test cases need a refresh. The chain is manual to keep the common case (visual tweaks) cheap.

## Behavior

1. Resolve the active feature using the rules in `skills/core/state-check.md`.
2. Look up the artifact for `<stage>` in the active feature's state.
3. Mark that artifact's `status` as `stale` (or `draft` if no body has been written).
4. Cascade: for every downstream artifact in the table above, if it currently has `status: ready`, downgrade it to `stale`. Artifacts already `missing` or `draft` stay as they are.
5. Append to `state.json.decisions[]`:
   ```json
   { "at": "<ISO>", "decision": "redo-<stage>", "reason": "<user reason if given>" }
   ```
6. Update `state.json.lastModifiedAt` (current ISO) and `lastModifiedBy` (current agent identifier).
7. Recommend the next command — typically the slash command that produces the artifact for `<stage>` (e.g. `/redo design` recommends `/design`). The user is responsible for invoking it.

`/redo` itself does **not** invoke the downstream command. It marks state and recommends. This matches the warning-only philosophy: Method surfaces what is now stale; the user can choose when to act.

## Errors and edge cases

- Unknown stage argument → warn with the table above; do not modify state.
- Active feature cannot be derived (no `state.json` matches `cwd` / branch) → warn and ask the user to confirm a feature folder before proceeding.
- Stage's primary artifact is already `missing` → warn that there is nothing to invalidate; offer to mark downstream artifacts stale anyway if the user explicitly says so.

## When to use vs. just edit the artifact

If the user has already edited an upstream artifact's body, `artifact-freshness` already detects the body-hash drift and warns. `/redo` is for the case where the user has decided the stage needs rework but has not yet edited the file — the explicit invalidation is what tells downstream artifacts and `/method-check` that the stage is in flux.
