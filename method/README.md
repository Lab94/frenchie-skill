# Frenchie Method

Frenchie Method is the workflow/process layer for product teams using AI agents. It gives the executing agent and the human team a shared path from requirement to release: artifacts, gates, worktree discipline, TDD order, review, and release checks.

Frenchie Kit gives agents file and multimodal capabilities through MCP tools. Frenchie Method gives agents process. `/frenchie` remains the Kit entrypoint; `/frenchie-method` is the Method orchestrator and is not aliased from `/frenchie`.

## Install

Install skills alongside MCP tools:

```bash
npx @lab94/frenchie install
```

Use `--api-key fr_...` when you also want Frenchie Kit MCP config written. Text-only Method workflows do not require an API key.

Optional Method config:

```bash
npx @lab94/frenchie install --init-method
```

This creates `.frenchie/method.config.json` and `.frenchie/.gitignore`. Frenchie never edits the root `.gitignore`.

## Command Model

Tier 1 commands are production-depth. Most commands also have a `/frenchie-*` alias to avoid collisions in repositories with existing slash commands.

`/frenchie-method` routes the full workflow. Direct commands such as `/requirement`, `/qa-analysis`, or `/run-test` can be used standalone; they warn when Method context is incomplete and continue from current chat/repo context when the user confirms.

## Roles

Medium and Large tasks run in Lead / Implementer mode by default. The Lead plans, clears gates with the owner, and reviews. A separate Implementer builds and tests from a written handoff, `11-implementer-handoff.md`. Smaller tasks may use a single agent.

See `workflows/lead-implementer.md` for the workflow. Each `adapters/<host>/routing.md` says how that host runs the Implementer.

## Route 1 Scope

This package foundation includes command docs, workflow guidance, templates, adapter notes, and config runtime helpers. It does not create a hosted orchestrator or a new coding agent.
