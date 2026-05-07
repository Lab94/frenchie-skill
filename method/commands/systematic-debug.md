# /systematic-debug

Debug by evidence, not guesswork.

Capture reproduction steps, expected vs actual behavior, observations, hypotheses, narrowing strategy, root cause, fix plan, and regression validation. Use logs/tests/tools to eliminate possibilities before changing code.

Aliases: `/debug`, `/fix-bug`, `/frenchie-systematic-debug`.

## Workflow

## Evidence

Collect exact error output, logs, screenshots, request/response samples, failing test output, environment details, and recent changes. Separate observed facts from assumptions.

## Reproduction

Write the shortest reliable reproduction path. Include setup, command/input, expected behavior, actual behavior, and whether the issue reproduces on main/current branch.

## Hypotheses

List plausible causes with confidence and the observation that would prove or disprove each one. Do not patch before at least one hypothesis has supporting evidence.

## Narrowing Strategy

Use targeted tests, logging, bisecting, controlled input changes, dependency isolation, or minimal reproduction to eliminate causes. Prefer the cheapest experiment that can falsify a hypothesis.

## Root Cause

State the actual mechanism, affected code path, why existing tests missed it, and why the issue appeared now.

## Fix Plan

Describe the smallest safe change, files likely touched, required tests, rollback, and risk. Ask before widening scope.

## Regression Validation

Add or update regression tests when feasible. Record commands, manual checks, and any residual risk in `06-test-report.md`.
