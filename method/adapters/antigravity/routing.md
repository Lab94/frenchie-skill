# Antigravity Adapter Routing

Antigravity invokes MCP servers by server name for Kit. Method remains instruction-routed text and does not require an API key.

## Running the Implementer

For Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead hands `11-implementer-handoff.md` to a separate agent.

- Preferred: where your version offers it, start a second agent from the Agent Manager in the worktree's workspace, with `<artifact folder>/11-implementer-handoff.md` as its task. Return to the same agent for fix rounds.
- Otherwise: open a second Antigravity session in the worktree with the same prompt, and return to it for fix rounds.
- Last resort: a role switch in the same session. Record `execution-mode: lead-implementer (role-switch, lower assurance)` in `state.json.decisions[]`. After the Implementer part ends, the Lead reviews only the diff (`git diff`) and `06-test-report.md`, as if someone else wrote them.
