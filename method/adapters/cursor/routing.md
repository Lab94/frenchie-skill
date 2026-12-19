# Cursor Adapter Routing

Cursor usually relies on instruction-level routing. Add Method command names and aliases to `.cursorrules` through the installer.

## Running the Implementer

For Lead / Implementer mode (`workflows/lead-implementer.md`), the Lead hands `11-implementer-handoff.md` to a separate agent.

- Preferred: open a second Agent chat in the worktree folder. Prompt it: "Read `<artifact folder>/11-implementer-handoff.md` and follow it." Keep that chat for fix rounds.
- Cursor background or cloud agents work on a remote copy and push their own branch. Use them only when project rules allow.
- Last resort: a role switch in the same chat. Record `execution-mode: lead-implementer (role-switch, lower assurance)` in `state.json.decisions[]`. After the Implementer part ends, the Lead reviews only the diff (`git diff`) and `06-test-report.md`, as if someone else wrote them.
