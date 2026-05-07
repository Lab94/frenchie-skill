# Generic Adapter Routing

When native slash commands are unavailable, recognize exact Method command names in user messages. `/frenchie-method` routes Method. `/frenchie` remains Frenchie Kit.

Agents must not imply that `.claude/commands/*.md` works in hosts that do not
read Claude Code command files. Codex Desktop gets Method slash entrypoints from
wrapper skills named after each command; after installing those wrappers and
restarting, `/requirement` can work there. In hosts without wrapper skills, route
phrases like `Frenchie Method requirement ...`, `use Frenchie Method command
requirement ...`, `method-check`, or `qa-analysis` to the corresponding Method
command when the intent is clear.
