# /task-plan

Convert requirements, tests, design, security notes, and architecture into an implementation plan.

Keep tasks small and ordered for TDD: tests or fixtures first when feasible, production code second, verification last. Include file ownership, expected commands, rollback notes, and explicit out-of-scope items.

Before writing the task list, run the same decision consistency pass as `/implement`: unresolved open questions and contradictions across requirement, acceptance criteria, test cases, design, security notes, and implementation plan must be surfaced to the user. Do not bury contradictory options inside tasks.

## Lead / Implementer Mode

When the mode applies (`workflows/lead-implementer.md`), the Lead:

1. Records `execution-mode: lead-implementer` in `state.json.decisions[]`.
2. Checks the gates: a prototype approved by the owner for every new screen, and every open question answered. In away mode, the Lead records each gated question as an `away-mode: deferred question ...` decision, removes it from `openQuestions[]`, and leaves that part out of the handoff's Scope (list it under Out of scope).
3. Writes `11-implementer-handoff.md` from `templates/11-implementer-handoff.md` with every placeholder filled: absolute worktree path, verification commands, and the commit policy from project rules.
4. Hands the file to the Implementer. The Lead does not start `/implement` itself.

Alias: `/frenchie-task-plan`.
