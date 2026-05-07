---
artifactType: walkthrough
frenchieMethodVersion: 1
feature:
stage: walkthrough
updatedAt:
status: draft
---

# Walkthrough

User-perspective inspection of the implemented result. Describe what you saw, not what the diff did.

## AC Verification

For each `AC-NNN` from `02-acceptance-criteria.md`, record whether it is verified, partially verified (with reason), or unverified (with reason). Reference the exact path or interaction that proved it.

## States

| State | Triggered? | Notes |
|-------|------------|-------|
| Default |  |  |
| Loading |  |  |
| Empty |  |  |
| Error |  |  |
| Disabled |  |  |
| Permission denied |  |  |

## Copy

Microcopy actually rendered: labels, button text, empty states, error messages, success confirmations, tooltips. Flag mismatches with `05-design.md` here.

## Data Behavior

Inputs accepted, inputs rejected, defaults, persistence behavior, optimistic updates, retry semantics, and cross-session continuity.

## Errors

Errors that surfaced during the walkthrough — message text, recovery path offered, whether they map to the design's error states.

## Changed Workflows

Existing flows that the change affected (regressions, broadened scope, removed steps). Note any that the requirement did not call out.

## Open Issues

Defects, surprises, or follow-ups the walkthrough surfaced. Each item is one bullet; route blocking ones to `/fix-review` and non-blocking ones to a new requirement or `/redo` of the upstream stage.

## Environment

Where the walkthrough happened: local dev, preview deploy, staging, or production-like. Browser/agent versions if relevant. Skip if defaults applied.
