# QA Test Design

QA analysis turns acceptance criteria into proof.

Cover positive, negative, edge, regression, permissions, data shape, async/error, and integration cases. Identify which checks should be automated, which are manual, and which need fixtures or mocks. Tests should shape the implementation plan before production code starts.

## Workflow

1. Read `01-requirement.md` and `02-acceptance-criteria.md`.
2. Convert each criterion into at least one expected result.
3. Use boundary value analysis for limits, dates, file sizes, credits, pagination, and quotas.
4. Use equivalence partitioning for input variants that should share behavior.
5. Use decision table testing for permissions, feature flags, billing state, and validation rules.
6. Use state transition checks for async jobs, retries, uploads, and release gates.
7. Apply risk-based prioritization: production impact, data mutation, security/privacy, payments, and flaky integration points get deeper coverage.

## Required Sections

`03-test-case.md` should include happy paths, edge cases, negative cases, permission/role cases, validation cases, automation targets, expected results, fixtures, and manual validation notes.

## Automation Guidance

Prefer automated tests for deterministic logic and regression-prone behavior. Use manual validation only for visual judgment, external service behavior, one-off migration checks, or workflows that cannot be safely automated in the current environment. Record why each manual check cannot be automated yet.
