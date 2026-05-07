# /prepare-feature

Create or resolve feature working context.

Responsibilities:

- Choose a stable feature slug.
- Create `.frenchie/docs/feature/<feature>/` when the user confirms.
- Initialize `state.json` with task type, current stage, branch/worktree metadata, and artifact map.
- Recommend a git worktree when `worktree.enabled` is true.
- Ask before destructive cleanup or overwriting stale state.

Alias: `/frenchie-prepare-feature`.

## Worktree Edge Behavior

Default policy:

- `new-feature`: branch prefix `feature/`
- `bug-fix`: branch prefix `fix/`
- `hotfix`: branch prefix `hotfix/`
- `documentation`: branch prefix `docs/`
- `spike`: branch prefix `spike/`
- `refactor`: branch prefix `refactor/`
- `tech-debt`: branch prefix `chore/`
- `dep-bump`: branch prefix `deps/`

Branch defaults may be overridden by `.frenchie/method.config.json`, but the command must state the resolved branch before creating it.

Collision handling:

- Use the configured `pathPattern` first.
- If the target path already exists, choose a deterministic suffix collision strategy: `-2`, `-3`, etc. Do not use timestamps or random suffixes unless the user explicitly asks.
- If the existing path is the intended worktree, reuse it only after confirming branch and repository alignment.

Repository/worktree detection:

- Resolve the intended git repository root before generating artifact or worktree paths. In monorepos or nested repository setups, prefer the nearest git root that owns the files in scope and ask when ambiguous.
- Detect nested worktree paths and warn when the proposed worktree would sit inside another worktree or inside the active repository.
- If `git worktree list` contains stale entries whose paths no longer exist, warn and suggest `git worktree prune`. Do not run prune without explicit user approval.
- If a listed worktree path exists but points at a different repository, stop and ask for a path/branch decision.

Failure and cleanup policy:

- On filesystem failure, fall back to a no-worktree feature folder in the current checkout, record the caveat in `state.json`, and ask before retrying with a different path.
- Ask before deleting directories, removing worktrees, pruning stale git worktree metadata, deleting branches, or overwriting existing Method state.
- Worktree cleanup belongs near `/job-done`, not `/prepare-feature`, unless the user explicitly asked to repair setup.
