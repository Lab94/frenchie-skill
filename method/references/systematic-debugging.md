# Systematic Debugging Reference

Good debugging artifacts preserve evidence:

- reproduction steps
- expected and actual behavior
- environment and recent changes
- observations and logs
- hypotheses and experiments
- root cause
- fix and regression validation

## Production Workflow

### Evidence

Capture primary evidence before changing code: failing command, stack trace, logs, request IDs, payload shape, browser console output, database state, queue/job state, and relevant recent diffs. Mark each item as observed, inferred, or user-reported.

### Reproduction

Build a repeatable reproduction. Prefer an automated failing test, but a precise manual reproduction is acceptable when automation is impossible. Include environment, setup data, command/action, expected result, and actual result.

### Hypotheses

Generate multiple hypotheses and rank them by likelihood and blast radius. Each hypothesis should include a falsification step: what observation would prove it wrong?

### Narrowing Strategy

Narrow with binary search, dependency isolation, feature flag toggles, controlled fixtures, minimal input, log probes, or targeted assertions. Avoid broad rewrites during narrowing.

### Root Cause

Document the causal chain: trigger, faulty assumption/code path, missing guard/test, and why the symptom surfaced. Root cause is not "the test failed"; it is the mechanism that made it fail.

### Fix Plan

Plan the smallest change that addresses the root cause, not just the symptom. Include migration/rollback if data or persistent state is involved.

### Regression Validation

Prove the fix with a regression test or explicit manual validation. Record commands and outputs in `06-test-report.md`, and note any scenarios still untested.
