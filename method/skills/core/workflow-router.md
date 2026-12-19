# Workflow Router

Recommend a sequence of commands based on (1) current state, (2) the agent's scope hint from `/requirement`, and (3) the task type. The router emits warnings for missing recommended commands but never blocks. Direct command invocation is always supported and overrides any recommendation here.

When presenting recommendations, treat the selected workflow below as the source of truth. Return exactly one immediate next command, then list later recommended commands in workflow order. Do not reorder gates from general reasoning, even when several later commands are clearly relevant.

## Recommended sequence (when running through `/frenchie-method`)

```txt
/prepare-feature
→ /documenting-code when source context is missing
→ /requirement
→ /qa-analysis            recommended for non-XS work
→ /design                 recommended for new screens, flows, components, or interaction patterns (not color/spacing/copy tweaks on existing components)
→ /security-review        recommended when sensitive paths are touched
→ /sa-analysis            recommended when architecture or schema changes
→ /task-plan
→ /implement
→ /run-test
→ /walkthrough            recommended after /design
→ /pr-review
→ /fix-review             when /pr-review surfaces findings
→ /release-check          recommended before /release
→ /release                only when the user explicitly invokes it
→ /job-done
```

For `xs` and `small` work where the agent's scope hint reports no sensitive paths and no architecture impact, several conditional commands above are not recommended. The user can always invoke them anyway, and the router will not stand in the way.

## Execution Mode

Medium, Large, and Epic sub-tasks default to Lead / Implementer mode per `workflows/lead-implementer.md`. XS, Small, and hotfix tasks may use a single agent. Record the choice in `state.json.decisions[]`.

## Direct invocation

Any of the commands above can be invoked directly at any time. The orchestrator's recommended sequence is advisory. Method emits warnings for missing recommended prereqs (see `skills/core/gate-check.md`) but does not refuse to proceed.

## Hotfix

For `taskType: hotfix`, classify severity in the first turn of `/requirement` and route gates per `workflows/hotfix.md`. Severity tiers SEV1 (data-loss), SEV2 (security), SEV3 (degraded), and SEV4 (cosmetic) each have a recommended gate set; the router warns when the gate set for the chosen tier is incomplete but never refuses to release. Postmortem (`10-postmortem.md`) is required before `/job-done` for SEV1, SEV2, and user-impacting SEV3.

## Spike

For `taskType: spike`, run inside a timebox (default 2 working days; configurable per spike) and end in a `promote` or `discard` decision per `workflows/spike.md`. Required artifacts during the spike are `01-requirement.md` (with the deadline pinned) and `06-test-report.md` (the evidence). On promote, the folder is reused, `state.json.taskType` flips to `new-feature`, and the production-flow artifacts (02 / 03 / 04 / 05) restart fresh while the spike findings survive as a `## Background` section. On discard, the folder stays as evidence; `/job-done` follows the standard cleanup-on-approval flow.

## Refactor / tech-debt / dep-bump

For `taskType: refactor`, `tech-debt`, or `dep-bump`, route per `workflows/refactor.md`. These flows skip `/qa-analysis`, `/design`, and `/sa-analysis` by default because the change has no user-visible behavior — `06-test-report.md` (regression evidence) is the central artifact instead. `/security-review` is strongly recommended for `dep-bump` (CVE / advisory exposure changes whenever a dependency changes). The router warns when the gate set looks too thin for the actual scope (e.g. dep-bump skipping security review on a major-version jump) but never refuses to release.
