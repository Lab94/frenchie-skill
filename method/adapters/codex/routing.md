# Codex Adapter Routing

Codex Desktop and Codex CLI load skills and AGENTS.md instructions, but they do
not read `.claude/commands/*.md` as slash commands. The Codex installer creates
wrapper skills named after each Method command, so `/requirement`, `/qa-analysis`,
and related commands can work as skill slash entrypoints after Codex reloads.
The slash names remain the canonical Method command names inside artifacts and
documentation.

For Codex users, route these no-slash forms to Method:

- `Frenchie Method requirement <request>`
- `use Frenchie Method command requirement <request>`
- `requirement <request>` when the repo context or prior turn makes Method intent clear
- `qa-analysis`, `sa-analysis`, `implement`, `run-test`, `pr-review`, and other
  Method command names when Method intent is clear

If a Codex user reports `Unknown command: /requirement`, check that
`.agents/skills/requirement/SKILL.md` exists and ask them to restart/reload Codex
so the skill list refreshes. Continue with the no-slash Method command form when
they need to proceed immediately.

## Running the Implementer

For Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead hands `11-implementer-handoff.md` to a separate agent.

- Preferred: where your Codex version offers sub-agents or background tasks, start the Implementer that way with the prompt "Read `<artifact folder>/11-implementer-handoff.md` and follow it."
- Fallback: open a second Codex session in the worktree, for example `cd <worktree> && codex "Read <artifact folder>/11-implementer-handoff.md and follow it."`. Resume that same session for fix rounds (for example, `codex resume`).
- A cloud task needs a pushed branch, which breaks push-once. Use it only when project rules allow.
- Last resort: a role switch in the same session. Record `execution-mode: lead-implementer (role-switch, lower assurance)` in `state.json.decisions[]`. After the Implementer part ends, the Lead reviews only the diff (`git diff`) and `06-test-report.md`, as if someone else wrote them.
