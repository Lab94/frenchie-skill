# Hotfix Workflow

A hotfix is a production fix that bypasses the standard feature flow because of a live or imminent customer-impacting issue. Method stays warning-only — even SEV1 hotfixes are not refused. The job of this workflow is to give the user a defensible default sequence so they don't redesign triage in the middle of an incident.

## Triage — SEV1 / SEV2 / SEV3 / SEV4

Classify the incident in the first turn of `/requirement`. Severity drives which gates the orchestrator recommends and whether a postmortem is required before `/job-done`.

| Tier | Trigger | Recommended gates (warning-only) | Postmortem |
|------|---------|----------------------------------|------------|
| **SEV1 — data-loss** | Active or imminent customer data corruption, deletion, or exfiltration. | `/requirement` (concise — problem, blast radius, immediate mitigation), `/security-review`, `/implement`, `/run-test`, `/walkthrough` (verify in production-like env), `/release-check` strongly recommended (warn-only — user may skip if seconds matter), `/release` with explicit user invocation. | **Required** before `/job-done`. |
| **SEV2 — security** | Active exploit, credential leak, auth bypass, secret exposure. | Same as SEV1. `/security-review` is the central artifact. | **Required** before `/job-done`. |
| **SEV3 — degraded** | Production is functional but degraded — elevated error rate, partial outage, slow path, broken non-critical feature. | `/requirement`, `/implement`, `/run-test`, `/walkthrough` (UI-impacting only), `/release-check` recommended, `/release`. | **Recommended** when user-impacting. |
| **SEV4 — cosmetic** | UI bug, copy typo, broken link, no functional impact. | `/requirement` (one paragraph), `/implement`, `/run-test`, `/release`. `/walkthrough` only if a user-facing screen changed visibly. | Not required. |

The agent surfaces the chosen SEV tier in chat output and writes it as the first body line under the H1 of `01-requirement.md` (frontmatter precedes the H1). If the user disagrees, they restate the tier and the agent re-runs the recommendations.

### Defining "user-impacting" for SEV3

`user-impacting` is the trigger for the postmortem requirement on SEV3. To keep two agents from drawing the line differently, treat at least one of the following as making a SEV3 incident user-impacting:

- (a) a customer report referenced the incident (support ticket, social media, in-app feedback),
- (b) a public-facing page degraded visibly (broken layout, error toast, missing content), or
- (c) a paid feature broke for any subset of paying users.

If none of (a)/(b)/(c) hold, the SEV3 is internal-only and a postmortem is recommended but not required.

## Concise artifacts

Hotfix artifacts may be shorter than feature artifacts but follow the same templates:

- `01-requirement.md` — opens with `**Severity:** SEV<N>` then problem statement, blast radius, immediate mitigation already in place (rate limit, kill switch, rollback), and the proposed fix in 1–3 paragraphs.
- `02-acceptance-criteria.md` — at least one Gherkin block in `## Functional` proving the regression no longer reproduces. Add edge cases only when the fix has known failure modes.
- `03-test-case.md` — the regression test that proves the fix works and would have caught the original bug.
- `04-implementation-plan.md` — optional for SEV4. Required for SEV1/SEV2/SEV3 when the fix touches more than one file or a sensitive path.
- `06-test-report.md` — what was tested, in which environment, with what result.
- `09-release-checklist.md` — written by `/release-check`. Required for SEV1/SEV2/SEV3; user may skip for SEV4 with confirmation.

## Warning-only enforcement

Method does not refuse to release a hotfix. Every gate above is a warning per `skills/core/gate-check.md`. The user can proceed past any warning by restating intent — "ship anyway" — at which point the agent appends a record to `state.json.decisions[]` (`{ at, decision: "hotfix-skip-<gate>", reason }`) and continues. This is for audit only; behavior does not change.

## Postmortem

For SEV1, SEV2, and user-impacting SEV3, write a postmortem inside the same feature folder before `/job-done` runs. Recommended filename: `10-postmortem.md`. Sections: timeline, root cause, contributing factors, customer impact, fix, validation, action items (with owners and due dates). The agent does not auto-create owners; it leaves the field blank for the user to fill in.

For SEV4, postmortem is not required. The agent may still suggest a one-line note in the changelog if customer-visible copy changed.

## Branch and worktree

`/prepare-feature` already prefixes hotfix branches with `hotfix/`. The branch name should encode the severity tier when possible (e.g. `hotfix/sev1-billing-double-charge`) so reviewers see the urgency in the PR list.

## When the SEV tier is wrong

If implementation reveals the incident is more (or less) severe than originally classified, the agent surfaces the change in chat output and asks the user to confirm the new tier. The recommended gate set re-derives from the new tier; already-completed gates do not need to re-run, but missing gates that the new tier requires are warned about before `/release`.
