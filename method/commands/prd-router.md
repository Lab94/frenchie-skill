# PRD Command Router

Routes to Frenchie Method. This file backs PRD command names that are recognized now but may initially be template-backed or wrappers around production-depth commands.

When invoked through any copied command filename, identify the requested command name, map it to the nearest production-depth command, and preserve the requested command in the artifact note.

Routing:

- Requirement family: `/refine-requirement`, `/user-story`, `/scope-check`, `/open-questions`, `/stakeholder-summary` -> `/requirement`
- Analysis family: `/impact-analysis`, `/api-design`, `/db-design`, `/architecture-review` -> `/sa-analysis`
- Risk family: `/risk-analysis` -> `/security-review`
- QA family: `/regression-test`, `/e2e-scenario`, `/test-data`, `/write-unit-test` -> `/qa-analysis`
- Debug family: `/bug-repro`, `/incident-report` -> `/systematic-debug`
- Docs/release family: `/update-docs` -> `/task-plan`; `/performance-review` -> `/pr-review`; `/rollback-plan`, `/changelog` -> `/release-check`; `/postmortem` -> `/job-done`

Every command also supports its prefixed alias, for example `/frenchie-api-design` and `/frenchie-changelog`.

Direct invocation behavior follows Method direct-skill mode: warn when required artifacts are missing, recommend the safer next Method command, ask whether to continue from chat/repo context, and record the caveat when feature state exists.
