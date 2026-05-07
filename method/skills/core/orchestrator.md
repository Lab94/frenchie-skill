# Orchestrator

`/frenchie-method` is a router and gatekeeper, not a coding engine.

Rules:

- Use `.frenchie/method.config.json` when present; otherwise apply defaults.
- Treat production work as artifact-first and TDD-oriented.
- Treat any freeform implementation request that invokes Method as Method-first:
  do not edit production code, create a branch, or start generic implementation
  until `/prepare-feature` has resolved feature context and the minimum artifacts
  exist, or the user approves a documented skip.
- Branch creation and worktree setup belong to `/prepare-feature`, not to the
  generic coding workflow.
- Chat approval does not replace Method artifacts. If the user skips a gate,
  record a documented skip before production edits.
- Treat the selected workflow file as the source of truth for recommendation order.
- Recommend one immediate next command at a time; list later commands separately in workflow order.
- Prefer worktree isolation when enabled.
- Execute the next safe command in the same turn only when it does not cross a risk gate.
- Ask for approval before release, PR creation when ambiguous, stale artifact override, destructive cleanup, branch deletion, or security-sensitive risk acceptance.
- Direct command invocation remains flexible: warn, recommend the missing step, and continue if the user confirms.
