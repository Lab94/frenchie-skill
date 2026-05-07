# Gate Check

Method emits warnings when recommended commands have not run, when artifacts are stale, or when sensitive context is detected. Method never blocks. The user has final authority on every command, including `/release`.

## On every command invocation

1. Read state.json: which commands have run, the agent's scope hint, prior decisions.
2. Read `.frenchie/method.config.json.skillTriggers[command]` for the requested command. Invoke listed installed skills before the command body. If a listed skill is unavailable, say so and continue without failing the command.
3. Determine which commands are recommended before the requested one.
4. For each recommended command that has not run (or whose downstream artifact is stale):
   - Emit a warning naming the recommended command and the reason.
   - Ask the user whether to proceed.
5. Proceed with the requested command if the user confirms — regardless of warnings.

## Freeform implementation request gate

When Method is invoked in any form and the same user request asks to implement, build, code, edit, or change production behavior, run this gate before normal coding:

- If no feature context exists, recommend `/prepare-feature` and do not edit production code yet.
- If feature context exists but the minimum artifact set is missing, name the missing files and ask whether to create them or proceed with a documented skip.
- Minimum artifact set for feature or bugfix work: `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, and `04-implementation-plan.md`.
- Add `05-design.md` before production edits for user-facing marketing, frontend, content, UI, navigation, page, component, or flow work.
- Branch creation and worktree setup belong to `/prepare-feature`; do not create a branch as a generic implementation step before feature context is resolved.
- Chat approval does not replace Method artifacts. If the user overrides this gate, record a documented skip in `state.json.decisions[]` or the next artifact note before editing production code.

This gate is still warning-only. Method never blocks; it asks, documents the skip, and then follows the user's explicit choice.

## Pre-implement contract

`/implement` has a stronger readiness pass before code changes start. It still preserves user authority, but it must stop and ask before editing when any of these are true:

- `state.json.openQuestions[]` is non-empty.
- Task-type-specific canonical pre-implement artifacts are missing or stale:
  - `new-feature` / `bug-fix`: `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`.
  - `hotfix`: `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`; `04-implementation-plan.md` is optional for SEV4 and expected for higher-risk fixes.
  - `documentation`, `refactor`, `tech-debt`, `dep-bump`, `spike`: `01-requirement.md`.
- A numbered artifact uses a non-canonical Method name, such as `03-design.md`, `04-sa-analysis.md`, `05-security-review.md`, or `06-qa-analysis.md`.
- A Method command artifact is tracked under a standalone non-canonical name, such as `security-review.md`; move or mirror that content into `04-implementation-plan.md`.
- Core decisions contradict across artifacts, especially user-visible behavior, billing, security, logging, storage, external service boundaries, or async job lifecycle.

When this happens, summarize the blockers and ask whether to fix the artifacts or explicitly override and continue. If the blocker is invalid state shape, include the repair state.json path: regenerate it from canonical artifacts with `schemaVersion`, `artifactRoot`, and `artifacts.{file}.status` plus `artifacts.{file}.dependencies`.

For contradiction blockers, run the same Decision Reconciliation pass as `/implement`: scan critical nouns and decision terms across `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`, and `05-design.md` when present.

## Recommended-before relationships

These are recommendations, not requirements. The user can override any of them.

- `03-test-case.md` recommended before `04-implementation-plan.md`.
- `/qa-analysis` recommended before `/implement` for non-XS work.
- `/design` recommended before `/implement` when the change introduces new screens, new flows, new components, or new interaction patterns. Pure styling tweaks (color, spacing, typography) and copy edits on existing components do not trigger `/design`.
- `/security-review` recommended for changes touching auth, billing, payment, migrations, dependency files, RBAC, crypto, or external API integration.
- `/sa-analysis` recommended for new packages, schema changes, cross-cutting refactors, or new external service dependencies.
- `/run-test`, `/walkthrough`, and `/pr-review` recommended after `/implement`. `/walkthrough` is recommended only when `/design` was recommended.
- `/release-check` recommended before `/release`.

## User overrides

The user can always proceed past a warning. When they do, append a record to the existing `state.json.decisions[]` array (schema: `{ at: string, decision: string, reason?: string }`) with `decision: "skip-<gate>"` and the user's stated reason if any. This is for audit only and does not change behavior.

The user may also invoke any command directly even when no warning has fired — Method does not resist.

## Phrasing

Use phrasings that make the advisory nature explicit:

- "Recommended before /release"
- "Warns when missing"
- "Proceed regardless if user confirms"
- "Strongly suggested for high-risk changes"

Avoid phrasings that imply enforcement:

- ~~"Must run before /release"~~
- ~~"Required before /implement"~~
- ~~"Blocks /release until /release-check passes"~~
- ~~"Cannot proceed without /qa-analysis"~~
