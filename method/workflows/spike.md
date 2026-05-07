# Spike Workflow

A spike is a timeboxed exploration that ends in a binary decision: **promote** the work into a production task, or **discard** it. Spikes may skip TDD gates and produce minimal artifacts. The discipline is in the timebox and the explicit decision — not in the artifact count.

## Timebox

Default timebox: **2 working days (≈16 focused hours)**. The agent surfaces the timebox in `/requirement` chat output and pins it into `01-requirement.md` as a deadline (the agent fills in the actual date when writing the file):

```markdown
**Spike timebox:** <YYYY-MM-DD> EOD (2 working days)
**Decision deadline:** <YYYY-MM-DD> EOD — promote or discard.
```

The user may set a different timebox at the start. Once set, the agent reminds the user when half the timebox has elapsed (loose — based on `state.json.updatedAt` and the deadline) and again at the deadline. Method does not enforce; the warning is informational.

## Concise artifacts

Required artifacts:

- `01-requirement.md` — the spike question (what are we trying to learn?), constraints, success criteria for "promote" vs "discard", timebox, deadline. Written before exploration, frozen in form: edits during the spike append to a `## Updates` section instead of rewriting earlier text.
- `06-test-report.md` — the evidence collected. May contain code snippets, benchmark numbers, screenshots, links to scratch branches. This is the answer to the spike question.

Optional:

- `04-implementation-plan.md` — when the spike produced a recommended implementation shape that the eventual production task should inherit.

`02-acceptance-criteria.md`, `03-test-case.md`, `05-design.md` are normally not produced inside the spike — they belong to the production task that follows promotion.

## Decision section

When the timebox closes, the agent appends a `## Decision` section to `01-requirement.md`:

```markdown
## Decision

**Outcome:** promote | discard
**Decided at:** <YYYY-MM-DD> EOD
**Reasoning:** <why this outcome>
**Next step:** <production task slug if promote, or "no follow-up" if discard>
```

The agent then sets `state.json.spikeDecision` to `"promote"` or `"discard"`.

## Promote — folder reuse, artifact carry-over

When the user picks **promote**, the same feature folder is reused — no copy, no rename. The agent:

1. Asks the user to confirm the production-task slug. Default: keep the spike slug.
2. Flips `state.json.taskType` from `spike` to `new-feature`. Sets `state.json.spikeDecision` to `"promote"`.
3. Renames the section "## Spike Question" inside `01-requirement.md` to `## Background — Spike Findings (frozen at promote: <YYYY-MM-DD>)` and freezes its contents (the agent fills in the promote date and does not edit the section further). Adds a fresh problem statement, acceptance criteria pointer, and downstream sections appropriate for a production requirement above it. The frozen-at marker is the visible signal to future readers and `/pr-review` that the section below is sealed.
4. Asks before renaming the git branch from `spike/<slug>` to `feat/<slug>` via `git branch -m`. Branch rename is destructive in CI terms — explicit user approval is required.
5. Restarts the production-flow artifacts: `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`, and `05-design.md` (when user-facing) are produced fresh by the standard feature workflow. The spike's `06-test-report.md` is preserved as evidence and rewritten when `/run-test` runs against the production implementation.
6. The orchestrator from this point treats the feature as a normal `new-feature` — workflow-router recommendations follow `workflows/standard-feature.md`.

## Discard

When the user picks **discard**, the spike folder stays in place for evidence. The agent:

1. Sets `state.json.spikeDecision` to `"discard"`.
2. Records the decision section as above.
3. Hands off to `/job-done`. `/job-done` keeps the folder (per Frenchie's "no auto-archive" policy) and asks before any branch / worktree cleanup.

The discarded spike folder remains discoverable to future `/method-check` runs as historical context.

## When the timebox is exhausted without a decision

If the deadline passes and the user has not invoked promote or discard, `/method-check` and `/frenchie-method` both warn. Method does not auto-discard; the user owns the call. Common follow-ups:

- Extend the timebox by 1 working day at most. Record the extension in the `## Updates` section of `01-requirement.md`. Repeated extensions are a signal that the spike scope was wrong — recommend re-scoping or splitting.
- Decide promote/discard with the evidence on hand even if it feels incomplete; "I don't know yet" is a valid discard reason.
