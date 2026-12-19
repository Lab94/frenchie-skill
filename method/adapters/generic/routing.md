# Generic Adapter Routing

When native slash commands are unavailable, recognize exact Method command names in user messages. `/frenchie-method` routes Method. `/frenchie` remains Frenchie Kit.

Agents must not imply that `.claude/commands/*.md` works in hosts that do not
read Claude Code command files. Codex Desktop gets Method slash entrypoints from
wrapper skills named after each command; after installing those wrappers and
restarting, `/requirement` can work there. In hosts without wrapper skills, route
phrases like `Frenchie Method requirement ...`, `use Frenchie Method command
requirement ...`, `method-check`, or `qa-analysis` to the corresponding Method
command when the intent is clear.

## Running the Implementer

For Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead hands `11-implementer-handoff.md` to a separate agent.

- Preferred: a subagent or background agent, if your host offers one. Continue the same agent for fix rounds.
- Otherwise: any second agent session that can read files and run shell commands in the worktree. Give it `<artifact folder>/11-implementer-handoff.md` as its task and resume that same session for fix rounds.
- Last resort: a role switch in the same session. Record `execution-mode: lead-implementer (role-switch, lower assurance)` in `state.json.decisions[]`. After the Implementer part ends, the Lead reviews only the diff (`git diff`) and `06-test-report.md`, as if someone else wrote them.
