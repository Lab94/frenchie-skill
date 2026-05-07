# /security-review

Assess security and privacy risk before or after implementation.

Consider OWASP Top 10, auth/authz, file uploads, external links, webhooks, secrets, PII/privacy, data mutation, billing, infrastructure, dependency risk, and abuse cases. Identify required controls and acceptance gates.

Artifact contract: security review does not own a numbered or standalone Method artifact. Create or update the `## Security` and `## Risks` sections of `04-implementation-plan.md`, and add any user-approved security decisions to `state.json.decisions[]`. Do not create `security-review.md` or `05-security-review.md`; `05-design.md` is reserved for product/UI design.

Alias: `/frenchie-security-review`.
