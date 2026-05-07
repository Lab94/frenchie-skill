---
artifactType: release-checklist
frenchieMethodVersion: 1
feature:
stage: release-check
updatedAt:
status: draft
---

# Release Checklist

Read-only readiness gate. `/release-check` writes this artifact; `/release` reads it before deploying.

## CI/CD Status

Current CI checks, deployment automation, merge queue / protected branch state, and whether merge will deploy automatically through GitHub Actions, Vercel, Railway, or similar. Note required-status-check coverage.

## Tests

Automated and manual verification summary. Link or excerpt from `06-test-report.md`. Flag any AC-NNN whose only evidence is manual.

## Migrations

Database, storage, queue, backfill, or data migration status. Forward and backward steps; estimated runtime; lock and contention concerns. Say "none" only after checking the diff.

## Environment Variables

New, changed, or removed env vars and secrets. Rollout ordering (set in target → deploy → verify → flip flag). Owner and rotation plan for new secrets.

## Feature Flags

Flags introduced, default state, owners, and the flip plan. Kill-switches and staged-rollout controls. "None" is acceptable when the change is unflagged.

## Rollback

Rollback command or migration-down step. Data rollback constraints (irreversible writes, third-party side effects). Owner and timing target. Flag any change that cannot be cleanly rolled back.

## Deploy Note

User-facing or internal deploy note: user impact summary, timing, and which dashboards/metrics to watch. Drives the changelog entry below.

## Changelog

The user-facing changelog entry, or an explicit statement that no changelog is needed (for changes invisible to users). Follow `docs/marketing/changelog-guideline.md` style.

## Monitoring / Logging

Metrics, dashboards, alerts, and smoke checks for the post-deploy window. Specify the observation duration (e.g. "30 min after deploy") and which signals constitute regression.

## Risks

Open risks, accepted risks, and outright blockers. Each risk names the owner and the mitigation or watch plan.

## Approval

Named human approval status. `/release-check` may recommend approval but cannot approve for the user. List approver, time, and the artifact set they approved against.
