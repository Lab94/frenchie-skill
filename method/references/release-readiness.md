# Release Readiness Reference

Before release, verify:

- requirements and tests are current
- review findings are resolved or explicitly accepted
- security/privacy risks have approval
- docs/changelog/rollback are ready
- deployment target and monitoring are clear
- human explicitly invoked `/release`

## Release Checklist Areas

- CI/CD status and whether merge may deploy automatically.
- Tests, manual validation, and unresolved failed cases.
- Database/storage/queue migration status and rollback constraints.
- Environment variables, secrets, provider configuration, and rollout order.
- Feature flags, kill switches, staged rollout plan, and default states.
- Changelog and deploy note.
- Monitoring, logging, dashboards, alerts, and smoke checks.
- Known risks and human approval.

## Gate Rules

`/release-check` writes or updates `09-release-checklist.md` but does not deploy. `/release` requires explicit human invocation, refuses `taskType: spike`, and should warn when merge may deploy through CI/CD automation. Worktree cleanup happens later in `/job-done`, never as part of release execution.
