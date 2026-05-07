---
artifactType: acceptance-criteria
frenchieMethodVersion: 1
feature:
stage: requirement
updatedAt:
status: draft
---

# Acceptance Criteria

Each criterion has a stable **AC-NNN** ID for traceability — test cases in `03-test-case.md` reference these IDs, so do not renumber after the artifact is reviewed. Add new criteria with the next free ID; mark removed criteria as `(removed)` instead of deleting.

Criteria are written in **Gherkin** (Given-When-Then). Acceptance criteria describe observable behavior, not implementation. They are not test cases — a single criterion may map to many test cases.

## Functional

### AC-001 — <short title>

```gherkin
Given <preconditions>
When <user action or system event>
Then <observable outcome>
```

### AC-002 — <short title>

```gherkin
Given <preconditions>
When <user action or system event>
Then <observable outcome>
```

## Edge Cases

### AC-101 — <short title>

```gherkin
Given <preconditions>
When <user action or system event>
Then <observable outcome>
```

## Non-Functional

### AC-201 — <short title>

```gherkin
Given <preconditions>
When <user action or system event>
Then <observable outcome>
```

Performance, accessibility (cite WCAG criteria by number), security, and observability live here. Specify thresholds — "fast" is not a criterion; "p95 < 400 ms under 50 RPS" is.

## Explicit Non-Goals

Things this feature deliberately does not do. Future features can reference these by AC-NNN to show what they newly cover.

## Traceability Notes

- Each AC-NNN is referenced by at least one test case in `03-test-case.md`.
- Each test case references exactly one AC-NNN as its primary anchor (it may also list secondary ACs it incidentally covers).
- `/pr-review` walks AC-NNN ↔ test case ↔ implementation diff to surface drift.
