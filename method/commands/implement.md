# /implement

Instruct the executing agent to implement from Method artifacts.

Run the pre-implement readiness check before touching code:

1. Resolve the active feature folder and read `state.json`.
2. Verify the task-type-specific canonical artifacts exist and are not stale:
   - `new-feature` / `bug-fix`: `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`.
   - `hotfix`: `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`; `04-implementation-plan.md` is expected for SEV1/SEV2/SEV3, multi-file fixes, or sensitive paths, but may be skipped for SEV4.
   - `documentation`, `refactor`, `tech-debt`, `dep-bump`, `spike`: `01-requirement.md`; other artifacts follow their workflow docs when they are useful.
   - `05-design.md` is also expected for user-facing changes.
3. Treat unresolved `state.json.openQuestions[]` as a blocker until the user answers them or records explicit decisions in `state.json.decisions[]`.
4. Treat non-canonical numbered artifacts as blockers before implementation, especially invented files such as `03-design.md`, `04-sa-analysis.md`, `05-security-review.md`, or `06-qa-analysis.md`. Normalize content into the canonical artifacts first.
5. Treat `security-review.md` in `state.json.artifacts` as a non-canonical Method artifact. `/security-review` updates the `## Security` and `## Risks` sections of `04-implementation-plan.md`; mirror or move the decisions there before implementation.
6. If `state.json` is invalid, repair state.json before editing code by regenerating it from canonical artifacts. The repaired state needs `schemaVersion`, `artifactRoot`, and `artifacts.{file}.status` plus `artifacts.{file}.dependencies` entries.

## Lead / Implementer Mode

In Lead / Implementer mode (`workflows/lead-implementer.md`), the Implementer runs `/implement` from `11-implementer-handoff.md`. The readiness check and Decision Reconciliation still apply.

- The Implementer stops and reports to the Lead instead of asking the owner, adding a dependency, or changing a planned decision.
- The Lead does not edit the worktree while the Implementer works.
- An `away-mode: deferred question ...` decision is a recorded deferral, not an answer. The part it names is out of scope, so do not build it.
- If `state.json.decisions[]` records the mode but `11-implementer-handoff.md` is missing, warn and recommend `/task-plan`.

## Decision Reconciliation

Before editing code, do a semantic consistency pass across `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`, and `05-design.md` when present:

- Scan for critical nouns and decision terms that affect implementation, such as auth scopes, billing units, job lifecycle, storage policy, logging/PII, external service clients, feature flags, and user-visible UX.
- If a direction changed mid-work, purge or supersede the old decision in every artifact instead of leaving both options in place.
- If two artifacts disagree on user-visible behavior, billing, security, storage, logging, external service boundaries, or async state, stop and ask for a decision.
- Verify `04-implementation-plan.md` has one `Chosen Implementation Boundaries` answer per important boundary. Do not bury competing implementation strategies in Risks.

If readiness has blockers, explain them and ask whether to resolve them or explicitly override. Proceed only after explicit user confirmation. Follow repository conventions, protect other agents' changes, write tests before production code when feasible, and update artifacts when implementation intentionally diverges.

Alias: `/frenchie-implement`.
