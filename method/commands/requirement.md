# /requirement

Turn the user's request into implementable requirements.

Gather enough clarity for downstream work: problem, users, scope in/out, acceptance criteria candidates, constraints, dependencies, non-goals, risks, edge cases, data/security/privacy notes, and open questions. Ask focused questions until ambiguity is low enough to proceed.

Write `01-requirement.md` and, when useful, `02-acceptance-criteria.md`.

## Auto-bootstrap when feature context is missing

If no active feature folder exists when `/requirement` is invoked, propose creating one before requirement work begins:

1. Infer a feature slug and `taskType` from the user's request.
2. Ask once: "No active feature found. I'll create `<slug>` (`<taskType>`) under `.frenchie/docs/feature/`. OK?"
3. On confirmation, run the `/prepare-feature` workflow internally with `taskSize: medium` as a provisional value (the scope hint below may refine it).
4. Proceed with requirement work.

The user does not need to invoke `/prepare-feature` separately. If the user declines, ask for the desired slug or stop.

## Scope hint in chat output

While reading source for context gathering, the agent should also note the rough scope of the change. Mention this in the chat reply (not as a formal artifact section):

- estimated size (`xs`, `small`, `medium`, `large`, `epic`)
- which files will likely change
- whether sensitive paths are touched (auth, billing, payment, migrations, dependency files, crypto, env files)
- which subsequent commands look necessary vs. skippable

Before recommending follow-up commands, consult the selected workflow file under `method/workflows/` and preserve that order. Do not reorder Method gates from general reasoning. For a standard feature, the advisory order after `/requirement` is `/qa-analysis` → `/design` when user-facing → `/security-review` when risk is present → `/sa-analysis` → `/task-plan` → `/implement`.

Structure the end of the chat reply with three short fields:

- **Recommended Next Command:** exactly one next Method command, or "resolve open questions in `/requirement`" when the requirement is not ready to hand off. For non-XS standard features, this is normally `/qa-analysis` before `/sa-analysis`.
- **Later Recommended Commands:** ordered later commands from the selected workflow, with brief reasons.
- **Skippable / Not Needed:** conditional commands that look unnecessary for this scope.

These are recommendations only. The user can invoke any command directly; Method should warn about missing earlier recommendations but continue if the user confirms.

Example reply ending:

> "Looks XS — color tweak in `Button.module.css` only, no auth/data touched. Suggest going straight to `/implement`; `/design`, `/security-review`, `/sa-analysis` not needed for this change."

The hint helps the user decide which next command to invoke. Method does not enforce a sequence based on the hint — see `skills/core/gate-check.md`.

Alias: `/frenchie-requirement`.
