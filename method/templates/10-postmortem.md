---
artifactType: postmortem
frenchieMethodVersion: 1
feature:
stage: job-done
updatedAt:
status: draft
severity:
---

# Postmortem

Required before `/job-done` for hotfix `taskType` at SEV1 (data-loss), SEV2 (security), or user-impacting SEV3 per `workflows/hotfix.md`. SEV4 (cosmetic) postmortems are optional.

The agent does not auto-fill owners or due dates — those slots are intentionally blank for a human to fill in.

## Severity

Final severity tier as classified at close-out: SEV1 / SEV2 / SEV3 / SEV4. Note any reclassification during the incident and why.

## Timeline

Times in UTC. Pin `incident detected at`, `mitigation deployed at`, `customer impact ended at`, `fix released at`, and `incident closed at`. Add interim entries for major decision points (rollback considered, comms sent, secondary degradation).

## Root Cause

The single mechanism that caused the incident, in one or two paragraphs. Avoid attributing to a person — name the failure mode.

## Contributing Factors

Conditions that made the root cause possible or amplified its impact: missing tests, missing alerts, recent changes, configuration drift, capacity, operational gaps, etc. List as bullets.

## Customer Impact

What customers experienced and at what scale: affected user count or percentage, duration of impact, error symptoms, data loss or exposure, billing or refund implications. Tie back to (a)/(b)/(c) per the user-impacting SEV3 definition in `workflows/hotfix.md` when applicable.

## Fix

What changed in the code, config, or operations to resolve the incident. Reference the PR, commit, or runbook step. Note whether the fix is permanent, mitigation-only, or staged.

## Validation

How we confirmed the fix worked: regression test added, monitoring window observed, customer reports cleared. Link to `03-test-case.md` regression entries and `06-test-report.md` evidence.

## Action Items

Each row: a concrete action, an owner, and a due date.

| Action | Owner | Due |
|--------|-------|-----|
|  |  |  |

Action items should be specific enough that "done" is unambiguous. "Improve monitoring" is not an action item; "add alert on `worker.job.failure_rate > 1%/5m`" is.

## What Went Well

Things to keep doing — the parts of the response that worked. Mention names where credit is due.

## What Did Not Go Well

Things to change about how we detect, mitigate, or communicate during incidents. Distinct from action items: this is the lesson; action items implement the lesson.
