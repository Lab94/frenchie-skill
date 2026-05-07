# Next Action

Recommend the next smallest useful Method command.

Decision order:

1. Resolve task type and feature context.
2. Repair invalid config/state if needed.
3. Refresh stale prerequisite artifacts.
4. Run the earliest missing gate in the standard flow.
5. If all gates are complete, recommend `/release-check` or `/job-done` depending on user intent.

For analysis-only user requests, do not create feature state unless the user confirms.
