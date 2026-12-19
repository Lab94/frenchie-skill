# /frenchie-method

Orchestrate Frenchie Method. Classify the task, resolve or create feature context, check config/state/artifact freshness, and recommend the next Method command. Stop for user approval at risk points. The orchestrator emits warnings but never blocks — direct command invocation always overrides its recommendations.

Do not treat `/frenchie` as an alias. `/frenchie` is Frenchie Kit.

Flow:

1. Identify task type: `new-feature`, `bug-fix`, `hotfix`, `documentation`, `spike`, `refactor`, `tech-debt`, or `dep-bump`.
2. Detect whether the user made a freeform implementation request: Method was invoked in any form while also asking to build, change, edit, code, or implement.
3. Resolve `.frenchie/method.config.json`; use defaults if missing.
4. Locate or propose the feature artifact folder.
5. Check stale artifacts, branch/worktree alignment, and missing recommended artifacts.
6. Pick the execution mode by Task Size (see `## Roles / Execution Mode`).
7. Consult the selected workflow as the source of truth, recommend exactly one next Method command, and execute it on user confirmation.
8. Never execute `/release` automatically.

## Freeform implementation request handling

When the user invokes `/frenchie-method`, a Method wrapper skill, or the phrase `Frenchie Method` and also asks for implementation in the same request, the orchestrator routes into the selected Method workflow before production edits. It does not become a generic coding agent just because the implementation intent is clear.

For these requests, do not edit production code, create a feature branch, or start ordinary implementation until one of these is true:

- Feature context exists and the minimum artifact set is present: `state.json`, `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, and `04-implementation-plan.md`.
- For user-facing marketing, frontend, content, UI, navigation, page, component, or flow work, `05-design.md` is also present.
- The user explicitly approves a documented skip after the orchestrator names the missing artifacts and risk.

Branch creation and worktree setup belong to `/prepare-feature`. If no feature context exists, recommend or run `/prepare-feature` first on confirmation rather than creating a branch through a generic PR workflow.

Chat approval does not replace Method artifacts. A documented skip must be recorded in `state.json.decisions[]` or in the next artifact note before any production edit starts. "Method never blocks" means the user can override with a documented skip; it does not permit silent bypass of the Method sequence.

## Direct command invocation

Direct command invocation is always supported. Users may invoke `/implement` immediately after `/requirement` without `/qa-analysis`, `/design`, or any other gate. Method emits warnings for missing prereqs but never blocks. `/frenchie-method` is the *helper* for users who want a recommended sequence — not a *gateway*.

Primary aliases: none.

## Output Contract

Every `/frenchie-method` response should use these headings so humans and follow-up agents can scan the workflow state consistently:

## Task Classification

State task type: `new-feature`, `bug-fix`, `hotfix`, `documentation`, `spike`, `refactor`, `tech-debt`, or `dep-bump`.

For `hotfix`, also state the severity tier — `SEV1` (data-loss), `SEV2` (security), `SEV3` (degraded), or `SEV4` (cosmetic). Severity drives the recommended gate set per `workflows/hotfix.md`.

For `spike`, also state the timebox and decision status — default `2 working days`, pinned deadline from `01-requirement.md`, and current `spikeDecision` (`pending`, `promote`, or `discard`) per `workflows/spike.md`.

For `refactor`, `tech-debt`, and `dep-bump`, the recommended gate set is shorter — see `workflows/refactor.md`. `01-requirement.md` opens with `**Task type:** <type>` and explicit non-goals (what behavior must not change). `06-test-report.md` carries the regression evidence; `/security-review` is strongly recommended for `dep-bump`.

## Task Size

State size based on the agent's scope assessment from `/requirement` output (`XS`, `Small`, `Medium`, `Large`, or `Epic`). Size combined with sensitive-path detection guides which commands the orchestrator recommends next. Direct command invocation overrides recommendations — Method does not block.

## Selected Workflow

Name the workflow: standard feature, bug fix, hotfix, documentation, spike, or refactor/maintenance. Use refactor/maintenance for `refactor`, `tech-debt`, and `dep-bump`.

## Roles / Execution Mode

State `lead-implementer` or `single-agent`. Name who plays Lead, Implementer, and Designer, and which gate is open: prototype, open questions, or none.

Medium, Large, and Epic sub-tasks default to Lead / Implementer mode per `workflows/lead-implementer.md`. XS, Small, and hotfix tasks may run single-agent. Record the choice in `state.json.decisions[]`.

## Current State

Summarize current feature folder, branch/worktree, state file, and current stage.

## Missing Artifacts

List recommended artifacts that are absent for the selected workflow. Treat as warnings, not blockers.

## Stale Artifacts

List artifacts whose body hash is stale relative to dependencies. Metadata-only changes such as `updatedAt` do not count. Treat as warnings; the user decides whether to refresh.

## Security Risk

State whether `/security-review` is recommended and why.

## Quality Gates

Show pass/warn status for TDD, tests, review, release-check, and release approval. Method does not produce a "block" status.

## Human Approval Needed?

Name any approval needed before proceeding, especially stale overrides, PR creation, release, cleanup, pruning, branch deletion, or accepted security risk.

## Next Actions

List the next safe steps in selected-workflow order. Separate the immediate next command from later recommendations; do not reorder Method gates from general reasoning.

## Next Skill

Name one single Method command to execute next, or say `none` when the workflow is complete. For standard feature work immediately after `/requirement`, `/qa-analysis` comes before `/sa-analysis`; put `/design`, `/security-review`, and `/sa-analysis` in Next Actions as later recommendations when they apply.

Recommendations are advisory. The user can invoke any command directly; Method warns about missing earlier recommendations and continues when the user confirms.
