# /task-plan

Convert requirements, tests, design, security notes, and architecture into an implementation plan.

Keep tasks small and ordered for TDD: tests or fixtures first when feasible, production code second, verification last. Include file ownership, expected commands, rollback notes, and explicit out-of-scope items.

Before writing the task list, run the same decision consistency pass as `/implement`: unresolved open questions and contradictions across requirement, acceptance criteria, test cases, design, security notes, and implementation plan must be surfaced to the user. Do not bury contradictory options inside tasks.

Alias: `/frenchie-task-plan`.
