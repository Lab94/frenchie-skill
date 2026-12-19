# /run-test

Run safe local verification.

Repo-declared commands run without extra confirmation: package scripts, Makefile/taskfile targets, CI commands, project docs, or instructions. Ask before custom commands involving external endpoints, credentials, deployment, persistent non-local data mutation, destructive cleanup, or cloud resources.

Write `06-test-report.md` with commands, results, failures, and residual risk.

## Lead / Implementer Mode

In Lead / Implementer mode (`workflows/lead-implementer.md`), the Implementer runs `/run-test` and lists each command with its pass/fail counts in the final report.

Name the commit or build behind every measured result. A measurement taken before a later fix round is measured again on the final commit, or listed in a build table in `06-test-report.md`.

Alias: `/frenchie-run-test`.
