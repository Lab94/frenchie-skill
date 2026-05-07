# /release-check

Read-only release readiness gate.

Check artifact freshness, tests, review findings, security/privacy approvals, changelog/docs needs, rollback plan, branch state, and deployment prerequisites. Record stale artifacts, missing approvals, and unresolved risks as blockers or warnings in `09-release-checklist.md`. Method is warning-only here: `/release-check` must not block by itself, and `/release` may proceed only after the user explicitly confirms or accepts the risk.

Alias: `/frenchie-release-check`.

## Artifact Contract

`/release-check` must produce or update `09-release-checklist.md` in the active feature folder. It is read-only with respect to deploy/merge/cleanup actions, but it writes the readiness artifact.

Required `09-release-checklist.md` sections:

## CI/CD Status

Current CI checks, deployment automation, merge queue/protected branch state, and whether merge may deploy.

## Tests

Automated and manual verification summary, including links or command output summaries from `06-test-report.md`.

## Migrations

Database, storage, queue, backfill, or data migration status. Say "none" only after checking.

## Environment Variables

New, changed, or removed env vars/secrets and rollout ordering.

## Feature Flags

Flags, kill switches, staged rollout controls, and default states.

## Rollback

Rollback command/plan, data rollback constraints, and owner.

## Deploy Note

Human-readable deploy note with user impact, timing, and monitoring focus.

## Changelog

User-facing or internal changelog entry, or explicit reason none is needed.

## Monitoring / Logging

Metrics, logs, dashboards, alerts, smoke checks, and post-deploy observation window.

## Risks

Open risks, accepted risks, and blockers.

## Approval

Named human approval status. `/release-check` may recommend approval but cannot approve for the user.

## Output Contract

The command response should include:

```md
## Release Readiness
## Checklist Artifact
## Blocking Items
## Warnings
## Required Approval
## Recommended Next Command
```

If any section is unknown, mark it as a blocker or warning rather than silently omitting it.
