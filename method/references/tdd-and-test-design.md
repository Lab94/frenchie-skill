# TDD And Test Design

Method order: acceptance criteria define what must be true; test cases define how to prove it; implementation plan defines how to make those tests pass.

Prefer the smallest automated tests that catch real regressions. Add integration or manual checks when behavior crosses process, network, UI, file, or provider boundaries.

## Practical TDD Flow

1. Pick one acceptance criterion.
2. Write the smallest failing test or verification case that proves it.
3. Confirm RED for the right reason.
4. Implement the minimum production change.
5. Confirm GREEN.
6. Refactor only while tests stay green.
7. Record command, result, and residual risk in `06-test-report.md`.

If automated tests are not feasible, write executable manual test cases with setup, action, expected result, and evidence target.

## Test Design Heuristics

- Use Given/When/Then for behavior with state.
- Use decision tables for validation rules and permissions.
- Use boundary value analysis for limits, pagination, file sizes, credits, dates, and numeric thresholds.
- Use equivalence classes for input variants that should behave the same.
- Use regression tests for bugs and incident-derived scenarios.
- Use mutation thinking: ask what small code change would break the behavior and whether the test would catch it.

## Test Pyramid Guidance

Prefer many unit tests for pure logic, fewer integration tests for module boundaries, and a small number of end-to-end checks for critical user workflows. Do not replace lower-level tests with slow UI tests unless the behavior only exists through the UI.

## Method Artifact Requirements

`03-test-case.md` must include happy paths, edge cases, negative cases, permission/role cases, validation cases, automation targets, and expected results. `/task-plan` should reference these cases directly so implementation follows the tests rather than retrofitting tests after code exists.
