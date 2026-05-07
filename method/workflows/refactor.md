# Refactor / Tech-Debt / Dep-Bump Workflow

For changes that do not introduce user-visible behavior. Three task types share this flow because they have the same shape: rewrite without changing observable behavior, prove that nothing broke, ship.

| Task type | Trigger |
|-----------|---------|
| `refactor` | Reshape internal structure without changing behavior — extract a function, rename a module, replace a data structure, split a file. |
| `tech-debt` | Pay down accumulated debt — remove dead code, modernize a deprecated API, replace a hack with a proper abstraction, fix a known smell. |
| `dep-bump` | Update one or more dependency versions — minor, patch, or major. Includes lockfile changes and any code adjustments required by the new version. |

All three are distinct from `new-feature` and `bug-fix` because there is no user requirement. The agent classifies the task type during `/requirement` and surfaces it in chat.

## Recommended sequence (warning-only)

```txt
/prepare-feature                  branch prefix per task type below
→ /requirement                    short — intent + scope, no acceptance criteria gymnastics
→ /qa-analysis                    optional — focus on regression coverage, not new test cases
→ /design                         optional — only when public API or DB schema changes
→ /security-review                strongly recommended for dep-bump; situational for refactor / tech-debt
→ /sa-analysis                    optional — only when boundaries shift
→ /implement
→ /run-test                       required — regression evidence is the central artifact
→ /walkthrough                    optional — only if the change touched anything user-facing
→ /pr-review
→ /release-check
→ /release                        explicit
→ /job-done
```

Method does not block any of these. Direct invocation always overrides the recommendation per Phase 1's warning-only philosophy.

## Branch prefixes

`/prepare-feature` resolves the branch prefix from the task type:

- `refactor`: `refactor/`
- `tech-debt`: `chore/` (matches Conventional Commits)
- `dep-bump`: `deps/`

Override via `.frenchie/method.config.json` per the existing branch-prefix configuration.

## Concise artifacts

Required:

- `01-requirement.md` — opens with `**Task type:** refactor | tech-debt | dep-bump`. Then a short intent statement (what changes, what stays the same), scope (which files/modules), and explicit non-goals (what behavior must not change). One to three paragraphs total. No Gherkin acceptance criteria — the criterion is "every existing test still passes."
- `06-test-report.md` — the regression evidence. The whole point of this flow is proving nothing broke; this artifact carries the weight.

Optional:

- `02-acceptance-criteria.md` — only when the change has a non-trivial behavior contract worth pinning (e.g. a refactor that reshapes a public API or migrates a schema). When present, frame criteria as "behavior preserved" rather than "behavior added."
- `04-implementation-plan.md` — only when the change touches multiple modules or introduces a new boundary. Skip for one-file refactors.
- `05-design.md` — only when the change includes UI or public-API tweaks the user will see.
- `09-release-checklist.md` — written by `/release-check` as usual.

`03-test-case.md` is normally not produced — `/qa-analysis` for these task types reviews the existing test suite for regression coverage rather than authoring new test cases. If the existing coverage is insufficient, add the missing cases inline in `06-test-report.md` rather than starting a new test-case artifact.

## Per-type notes

### `refactor`

Behavior must not change. The `06-test-report.md` should run the full existing test suite and report green. If a refactor reveals a latent bug, stop, surface it, and decide whether to fix it inline (becomes `bug-fix`) or scope it out and ship the refactor first.

### `tech-debt`

Same shape as refactor, plus a one-line "what debt this pays down" note in `01-requirement.md` so future readers understand the why. If the debt was tracked in a TODO/FIXME comment, link the file/line in `01-requirement.md` and remove the comment as part of the change.

### `dep-bump`

`/security-review` is strongly recommended — bumping a dependency is exactly when CVE / advisory exposure changes. The reviewer checks:

- Was the bump motivated by a published CVE or security advisory? Note the advisory ID in `01-requirement.md`.
- Does the new version's changelog flag breaking changes that affect us?
- Does the new version pull in new transitive dependencies? Run SCA against the post-bump lockfile.
- Are tests against the new version actually exercising the changed behavior, or just compiling?

For minor / patch bumps with no advisory, security review may be a single paragraph. For major bumps or vulnerability-driven bumps, run a full review.

## When the workflow is wrong

If implementation reveals the change is actually a feature (new behavior is leaking in) or a bug fix (existing behavior was already broken), surface the misclassification in chat and ask the user to confirm changing `state.json.taskType`. The recommended gate set re-derives from the new type; already-completed gates do not need to re-run.
