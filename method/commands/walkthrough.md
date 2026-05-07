# /walkthrough

Walk through the implemented result from the user's perspective.

Check acceptance criteria, important states, copy, data behavior, error cases, and changed workflows. Use screenshots or local browser checks when a UI is involved and the environment supports them.

Alias: `/frenchie-walkthrough`.

## Artifact Contract

`/walkthrough` must produce or update `07-walkthrough.md` in the active feature folder. Walking through and only replying in chat is not enough — `/redo` cascade and `/method-check` rely on the artifact being on disk.

Required `07-walkthrough.md` sections:

## AC Verification

For each `AC-NNN` from `02-acceptance-criteria.md`, record verified / partially verified / unverified with reason. Reference the exact path or interaction that proved it.

## States

A state-by-state table covering Default, Loading, Empty, Error, Disabled, and Permission denied — whether each state was triggered and what was observed.

## Copy

Microcopy actually rendered: labels, buttons, empty states, errors, success confirmations, tooltips. Flag mismatches against `05-design.md`.

## Data Behavior

Inputs accepted, inputs rejected, defaults, persistence, optimistic updates, retry semantics, cross-session continuity.

## Errors

Error messages that surfaced, recovery paths offered, and whether they map to designed error states.

## Changed Workflows

Existing flows the change affected — regressions, broadened scope, removed steps. Note any not called out in the requirement.

## Open Issues

Defects, surprises, or follow-ups. Route blockers to `/fix-review`; route non-blockers to a new requirement or `/redo` of the upstream stage.

## Output Contract

The chat reply should include:

```md
## Walkthrough Summary
## AC Status Snapshot
## Blocking Findings
## Non-blocking Follow-ups
## Recommended Next Command
```

When a section in the artifact is unknown (e.g. environment did not support browser checks), mark it explicitly rather than silently omitting it.
