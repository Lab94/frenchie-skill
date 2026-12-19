# /fix-review

Address review findings.

Group findings by severity, create a small fix plan, implement focused changes, rerun relevant tests, and update Method artifacts/test reports. Preserve unrelated work and ask before changing scope.

## Lead / Implementer Mode

In Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead sends the `fixable here` findings to the same Implementer, continued so it keeps its context.

1. Test first: for each finding, write a failing test that reproduces it.
2. Fix it, then rerun the verification commands from `11-implementer-handoff.md`.
3. The Lead reviews again. Repeat until the review passes.

`later` findings are not fixed in this task. A measured Done-when is measured again on the final commit.

Alias: `/frenchie-fix-review`.
