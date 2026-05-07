# Review Rubric

Review in this order:

1. Correctness and regressions.
2. Tests and verification evidence.
3. Security/privacy and data safety.
4. Maintainability and fit with local patterns.
5. UX/accessibility when relevant.
6. Artifact drift and release risk.

## Weighted Quality Scoring

| Category | Weight | Evidence |
|----------|--------|----------|
| Correctness 35% | Requirements, acceptance criteria, runtime behavior, edge cases, regression risk. |
| Code Quality 25% | Local patterns, simplicity, cohesion, error handling, maintainability, review size. |
| Test Coverage 20% | Automated tests, manual validation, failed cases, meaningful assertions, risk coverage. |
| Security 10% | Auth/authz, privacy, input handling, secrets, file/webhook/external-call risks. |
| Documentation 10% | Method artifacts, README/docs, changelog, comments where they reduce ambiguity. |

## Decision Thresholds

| Score | Decision |
|-------|----------|
| 90-100 Excellent | Ready after any non-blocking notes are acknowledged. |
| 80-89 Approved | Acceptable to continue when no blockers remain. |
| 60-79 Request Changes | Changes are required before `/release-check`. |
| <60 Rework | Rework the implementation before another review. |

Any P0/P1 correctness, data-loss, auth/authz, privacy, payment, deployment, or migration issue overrides the numeric score and should require changes until fixed or explicitly accepted by the human at an approved risk gate.
