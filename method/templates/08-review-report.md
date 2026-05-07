---
artifactType: review-report
frenchieMethodVersion: 1
feature:
stage: pr-review
updatedAt:
status: draft
---

# Review Report

Diff-vs-artifacts review. Compare what shipped against `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`, `05-design.md`, and `06-test-report.md`. Surface drift, regressions, missing tests, and security concerns.

## Scope

What this review covers: commits, files, branches, and the artifact set the diff was compared against. Note anything intentionally excluded.

## Blocking Findings

List in order of severity. Each finding cites the file:line, the AC-NNN it relates to (if applicable), the expected vs observed behavior, and the recommended fix. Block the merge until the user resolves these or explicitly accepts the risk.

## Quality Score

Score per the rubric in `references/review-rubric.md`:

| Category | Weight | Score (0-100) | Notes |
|----------|--------|---------------|-------|
| Correctness | 35% |  |  |
| Code Quality | 25% |  |  |
| Test Coverage | 20% |  |  |
| Security | 10% |  |  |
| Documentation | 10% |  |  |

**Weighted total:** _ / 100 — decision: Excellent (90-100) / Approved (80-89) / Request Changes (60-79) / Rework (<60).

## Security

Auth/authz changes, input validation, file upload/parsing, external requests, secrets, PII, billing, webhooks, dependencies, logging. Map findings to OWASP Web Top 10, OWASP API Security Top 10 (2023), or STRIDE category per `references/security-review-frameworks.md`.

## Coverage

Test coverage assessment for the diff: which AC-NNN have automated tests, which rely on manual evidence in `06-test-report.md`, which are uncovered. Note coverage gaps that the rubric weighed but did not block.

## Artifact Drift

Where the implementation diverges from the artifact trail. For each:

- Artifact and section that the implementation diverged from.
- Whether to update the artifact (decision drifted with intent) or change the code back (decision is unchanged).
- Owner and decision deadline.

## Recommendation

`approve` / `approve-with-followups` / `request-changes` / `rework`. Name the next command — typically `/fix-review` for findings that block, or `/release-check` when approved.
