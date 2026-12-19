# Claude Code Adapter Routing

Copy Method command docs into `.claude/commands/` when supported. Keep `/frenchie-method` separate from Kit slash commands.

## Running the Implementer

For Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead hands `11-implementer-handoff.md` to a separate agent.

- Preferred: start the Implementer with the Agent tool (`subagent_type: "general-purpose"`). Current versions run agents in the background; where your version offers a background option, turn it on. The `model` option can pick a faster model. The prompt says: read and follow `<artifact folder>/11-implementer-handoff.md`.
- Keep the agent ID the tool returns. Continue that agent with `SendMessage` for fix rounds, so it keeps its context.
- The Designer and the Reader start the same way.
- Fallback: open a second Claude Code session in the worktree and give it the same one-line prompt. Resume that session for fix rounds.
- Last resort: a role switch in the same session. Record `execution-mode: lead-implementer (role-switch, lower assurance)` in `state.json.decisions[]`. After the Implementer part ends, the Lead reviews only the diff (`git diff`) and `06-test-report.md`, as if someone else wrote them.
