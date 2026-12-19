# State Check

State lives in `.frenchie/docs/feature/<feature>/state.json`.

Track:

- task type, size, current stage, branch, and worktree
- artifact paths, status, dependencies, and body hashes
- unresolved `openQuestions[]` that must be answered or converted into explicit decisions before `/implement`
- user decisions that affect gates
- caveats from direct command fallback
- `lastModifiedAt` (ISO 8601) and `lastModifiedBy` (agent identifier) for advisory concurrency

Do not store full artifact body content in state. If state and artifact body conflict, artifact body wins unless the user explicitly chooses to update it.

Artifact keys in `state.json.artifacts` must use canonical filenames with `.md` extensions. Numbered Method artifacts are:

- `00-source-context.md`
- `01-requirement.md`
- `02-acceptance-criteria.md`
- `03-test-case.md`
- `04-implementation-plan.md`
- `05-design.md`
- `06-test-report.md`
- `07-walkthrough.md`
- `08-review-report.md`
- `09-release-checklist.md`
- `10-postmortem.md`
- `11-implementer-handoff.md`

`11-implementer-handoff.md` exists only when the task runs in Lead / Implementer mode (`workflows/lead-implementer.md`).

Do not invent numbered files or standalone Method artifacts for command names. For example, `/qa-analysis` writes `03-test-case.md`, `/sa-analysis` writes `04-implementation-plan.md`, and `/security-review` updates the security/risk sections of `04-implementation-plan.md` instead of creating `security-review.md`.

If `state.json` is corrupt or comes from an older scratch format, repair it by regenerating the state from canonical artifacts. The repaired state must include `schemaVersion`, `artifactRoot`, and `artifacts.{file}.status` plus `artifacts.{file}.dependencies` for every tracked artifact.

## Active feature derivation

Frenchie does not store an `active.json` marker. The active feature for the current shell session is **derived**:

1. Enumerate `state.json` files under `.frenchie/docs/feature/*/state.json`.
2. Match by **worktree path** first: a state whose `worktreePath` equals the current `cwd` (or is an ancestor of it) is the active feature for this shell.
3. If no worktree-path match, fall back to **branch match**: state whose `branch` equals `git rev-parse --abbrev-ref HEAD`.
4. If multiple matches, prefer the one whose `lastModifiedAt` is most recent.
5. If no match at all, no active feature is set — `/method-check` and `/frenchie-method` ask the user to confirm or run `/prepare-feature`.

In multi-worktree workflows, **multiple features can be "active" simultaneously** — one per worktree. Method does not coordinate between them; each agent session resolves its own active feature from its own `cwd`.

## Schema versioning and missing fields

`schemaVersion` may be `1` (legacy) or `2` (current). v2 adds `lastModifiedAt` and `lastModifiedBy` as required fields. Reading a v1 state does not error — missing `lastModifiedAt` is **synthesised** as "now" and `lastModifiedBy` defaults to `"unknown"`. The state is upgraded to v2 on the next write.

The same tolerance applies to any other field used by the current schema that may be absent in older state files (for example `bodyHash` on artifacts written by older Method versions): continue without erroring. Surface a missing-field warning only when the missing field affects a current decision; otherwise treat the legacy state as valid and proceed.

## Concurrency — advisory CAS (v2 only)

Two agents working on the same feature folder can race. Frenchie does not lock files; the model is **advisory CAS**:

1. On read, the agent caches `state.lastModifiedAt`.
2. Before writing, the agent re-reads `state.json`. If the on-disk `lastModifiedAt` differs from the cached value, another writer has updated the state since the last read.
3. On mismatch, surface a warning to the user listing the diff (`decisions[]` entries added, artifact statuses changed, etc.) and ask whether to proceed, retry the read-modify-write, or abort.
4. On user proceed, the agent records the override in `decisions[]` with `decision: "concurrency-override"` and writes anyway.

This is informational, not enforcement — consistent with the warning-only philosophy. It catches the common case (two terminals editing the same feature) without requiring filesystem locks.

**Advisory CAS only applies to v2 states.** When `state.schemaVersion === 1`, the `lastModifiedAt` returned by the runtime is synthesised at read time ("now") rather than read from disk, so two reads of the same v1 file produce different values. Agents must skip the drift check on v1 reads — comparing synthesised values across reads is a guaranteed false positive. The first write upgrades the file to v2 and from that point on advisory CAS is in effect.
