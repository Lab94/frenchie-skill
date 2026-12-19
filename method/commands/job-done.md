# /job-done

Close the Method workflow.

Verify gates, record final state, summarize artifacts/tests/release status, and ask before cleanup. Destructive worktree or branch cleanup requires explicit approval. Frenchie does not auto-archive or auto-delete completed feature folders — they stay in place by default.

## Lead / Implementer Mode

In Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead closes the task:

1. Merge the latest default branch and rerun the gate.
2. Check any measured Done-when on the final commit.
3. Follow the project's commit and push policy (for example, commit and push only when the owner asks). Push once.
4. Open the PR ready for review, not as a draft. Use the headings from project rules, or the defaults in the workflow.
5. Read CI once; never poll.
6. Never merge without the owner's standing permission.
7. When a coordinating session runs, send it the status line.

## Cleanup Policy

Frenchie's policy on completed feature folders is opt-in only:

- **No auto-archive.** Feature folders are never moved to a `_archive/` or `_done/` directory by `/job-done` or any other Method command. The folder stays at `.frenchie/docs/feature/<slug>/` indefinitely.
- **No auto-delete.** Feature folders, `state.json`, and produced artifacts are never deleted automatically. Even after `/release` and `/job-done`, all evidence stays on disk.
- **Explicit approval for destructive actions.** If the user explicitly asks `/job-done` to clean up — for example, "remove the worktree", "delete the branch", or "archive this feature" — the agent confirms the exact action before executing. Worktree removal, branch deletion, `git worktree prune`, and any folder move/delete each require their own explicit confirmation.
- **No silent cleanup as a side effect.** `/release`, `/pr-review`, and `/job-done` all stop at the cleanup step and surface what would be removed; nothing is removed without the user saying so in the chat.

Rationale: feature folders are durable evidence. Search, audit, and onboarding all benefit from the trail being intact. Storage cost is negligible. No auto-archive also keeps `/method-check` deterministic — silently archived folders would make later health checks fail to find features the user expects to still be there. Users who want to clean up can do so manually or by asking explicitly.

## Spike

For `taskType: spike`, follow `workflows/spike.md`. Ask the user to pick **promote** or **discard** before any cleanup. On promote, flip `state.json.taskType` to `new-feature` and continue per the standard feature workflow — `/job-done` does not finalize a promoted spike. On discard, preserve the spike folder as evidence and proceed with cleanup-on-approval.

## Hotfix

For `taskType: hotfix` at SEV1, SEV2, or user-impacting SEV3, confirm a postmortem (`10-postmortem.md`) exists before finalizing. Warn if missing; proceed if the user explicitly confirms (recorded in `state.json.decisions[]`).

## Postmortem Contract

When `/job-done` runs for a hotfix that requires a postmortem, it must produce or update `10-postmortem.md` in the active feature folder before recording the workflow as closed. Replying in chat alone is not enough — `/method-check` and audit consumers expect the artifact on disk.

Required `10-postmortem.md` sections (see the canonical template at `method/templates/10-postmortem.md`):

- `## Severity` — final SEV tier and any reclassification during the incident
- `## Timeline` — UTC timestamps for detection, mitigation, customer-impact end, fix release, incident close
- `## Root Cause` — the single mechanism that caused the incident
- `## Contributing Factors` — conditions that made it possible or amplified impact
- `## Customer Impact` — affected user count/percentage, duration, symptoms, data/billing implications
- `## Fix` — what changed, with PR/commit/runbook reference
- `## Validation` — how we confirmed the fix worked (regression test + monitoring window)
- `## Action Items` — concrete actions with owner and due date
- `## What Went Well` and `## What Did Not Go Well`

`/job-done` does not auto-fill owners or due dates — those slots are intentionally blank for a human to fill. SEV4 hotfixes do not require a postmortem; the agent may still suggest a one-line changelog note for customer-visible copy changes.

Alias: `/frenchie-job-done`.
