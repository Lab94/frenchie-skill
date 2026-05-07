# /release

Execute release only after explicit human invocation and approval.

Confirm release target, commands, environment, credentials, expected impact, rollback plan, and monitoring. Never run from `/frenchie-method` automatically.

Alias: `/frenchie-release`.

## Release Gates (warning-only)

Before any release action, surface warnings for the conditions below. Method does not block — the user has final authority on whether to release. Proceed only after explicit user confirmation, but explicit confirmation is consent, not enforcement.

1. Warn if `/release-check` has not run for the current artifact state. Recommend running it before release. Proceed if the user explicitly confirms.
2. Warn when releasing from `taskType: spike`. Recommend promoting the spike into a production task first. Proceed if the user explicitly confirms.
3. Warn when merge may deploy automatically through CI/CD, protected branch automation, Vercel, GitHub Actions, or another configured deployment path.
4. Update `09-release-checklist.md` with target, commands, approvals, rollback, monitoring, and final decision.
5. Confirm the user explicitly wants to proceed now.

`/release` does not remove worktrees, delete branches, prune git metadata, or perform cleanup. Cleanup belongs to `/job-done` and still asks for explicit approval before destructive actions.

## User overrides

When the user proceeds past any warning above, append a record to the existing `state.json.decisions[]` array (schema: `{ at: string, decision: string, reason?: string }`) with `decision: "release-override-<reason>"` and the user's stated reason if any. This is for audit only and does not change behavior.
