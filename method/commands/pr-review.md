# /pr-review

Review the actual result first, then compare against Method artifacts.

Prioritize bugs, regressions, missing tests, security/privacy issues, artifact drift, and release risk. Include a quality score and a security section. If implementation diverges from artifacts, ask whether to update artifacts or change code back.

Aliases: `/review-pr`, `/frenchie-pr-review`.

## Weighted Quality Score

Score evidence, not vibes:

| Category | Weight |
|----------|--------|
| Correctness 35% | Behavior matches requirements and acceptance criteria; no obvious regressions. |
| Code Quality 25% | Fits local patterns, is maintainable, small enough to review, and avoids unnecessary abstraction. |
| Test Coverage 20% | Meaningful automated/manual coverage for happy paths, edge cases, regression, and risk areas. |
| Security 10% | Auth/authz, privacy, input handling, secrets, and abuse paths are addressed. |
| Documentation 10% | Method artifacts, changelog/docs, comments, and user-facing copy are updated where needed. |

Decision thresholds:

- 90-100 Excellent
- 80-89 Approved
- 60-79 Request Changes
- <60 Rework

Always list blocking findings before the score summary.

## Lead / Implementer Mode

In Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead reviews the diff, not its memory of the plan.

- Tag each finding `fixable here` (same files and scope, no new dependency, no spec change) or `later`.
- List `later` items as follow-ups under `## Recommendation`.
- Recommend `/fix-review` for the `fixable here` findings.

## Artifact Contract

`/pr-review` must produce or update `08-review-report.md` in the active feature folder. Replying in chat alone is not enough — `/method-check`, `/redo` cascade, and downstream consumers rely on the artifact being on disk.

Required `08-review-report.md` sections:

## Scope

Files, commits, branches, and the artifact set the diff was compared against. Note exclusions.

## Blocking Findings

Severity-ordered list. Each finding cites file:line, the AC-NNN it relates to (if applicable), expected vs observed behavior, and the recommended fix.

## Quality Score

The weighted score table above, filled in with values + the decision tier.

## Security

Map findings to OWASP Web Top 10, OWASP API Top 10 (2023), or STRIDE per `references/security-review-frameworks.md`. State explicitly when no security-relevant changes were touched.

## Coverage

Which AC-NNN are covered by automated tests, which rely on manual evidence in `06-test-report.md`, which are uncovered.

## Artifact Drift

Where implementation diverges from the trail. For each: artifact + section, decision (update artifact vs change code), owner, deadline.

## Recommendation

`approve` / `approve-with-followups` / `request-changes` / `rework` plus the next command (typically `/fix-review` or `/release-check`).

## Output Contract

Chat reply summary should include:

```md
## Review Summary
## Blocking Findings
## Quality Score
## Recommendation
## Recommended Next Command
```
