# Security Review Frameworks

Use OWASP-style threat thinking without turning every task into a full audit.

Check input validation, auth/authz, file upload and parsing, external requests, SSRF, secrets, PII/privacy, webhooks, billing, logging, rate limiting, dependency risk, and rollback.

## Frameworks To Apply

- **OWASP Web Top 10 (2021):** broken access control, cryptographic failures, injection, insecure design, misconfiguration, vulnerable dependencies, auth failures, integrity failures, logging/monitoring gaps, SSRF.
- **OWASP API Security Top 10 (2023):** for API-shaped surfaces — REST endpoints, MCP tools, GraphQL, internal RPC.
  - **API1:2023 Broken Object Level Authorization (BOLA)** — `/jobs/:id` style routes leaking other users' resources.
  - **API2:2023 Broken Authentication** — token guessing, weak session handling, missing replay protection.
  - **API3:2023 Broken Object Property Level Authorization** — mass assignment, leaking internal fields in responses.
  - **API4:2023 Unrestricted Resource Consumption** — missing rate limits, unbounded list endpoints, expensive queries.
  - **API5:2023 Broken Function Level Authorization (BFLA)** — admin endpoints reachable without role checks.
  - **API6:2023 Unrestricted Access to Sensitive Business Flows** — automation abuse of signup, refund, top-up, or invite flows.
  - **API7:2023 Server Side Request Forgery (SSRF)** — outbound fetch on user-supplied URLs without an allowlist.
  - **API8:2023 Security Misconfiguration** — default creds, verbose errors, permissive CORS, missing security headers.
  - **API9:2023 Improper Inventory Management** — undocumented or stale endpoints, exposed staging APIs.
  - **API10:2023 Unsafe Consumption of APIs** — trusting upstream provider responses without validation.
- **STRIDE:** spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege.
- **Data privacy review:** collection, purpose, retention, deletion, access, logs, third-party processors, and user-visible controls.

## Cryptography Guidance

- **Never roll your own** crypto, password hashing, signing, or token generation. Use vetted libraries (Node `crypto`, `@noble/*`, libsodium, platform JWT/JWS libraries) and platform key stores.
- Hash passwords with argon2id, bcrypt, or scrypt — never SHA-2 alone.
- Use TLS 1.2+ for every external connection. Reject unencrypted HTTP for any non-public surface.
- Plan for key rotation from day one: rotation cadence, dual-key acceptance window, revocation mechanism, and audit trail.
- Generate randomness with cryptographic RNG (`crypto.randomBytes`, `crypto.randomUUID`), never `Math.random()`.
- Never log secrets, tokens, raw signatures, or full PII. Redact before logging; verify the redaction in tests.

## Supply Chain — SCA, SBOM, Secrets Scanning

- **SCA (Software Composition Analysis):** pin dependency versions; run an SCA scanner (Snyk, GitHub Dependabot, Trivy) in CI and surface CVE exposure on every PR. Block merges on critical CVEs without an explicit waiver.
- **SBOM (Software Bill of Materials):** generate an SBOM in CycloneDX or SPDX format on every release. Store it with the build artifact. Required for SOC 2 / customer security questionnaires.
- **Secrets scanning:** run `gitleaks`, `trufflehog`, or GitHub's secret scanning on every push. Treat any leaked credential as compromised — rotate immediately, do not just remove from history.
- **Lockfile integrity:** commit lockfiles. Review lockfile diffs in PRs; an unexplained dependency change can be a supply-chain attack.

## Threat Model Workflow

1. Identify assets: credentials, user files, PII, billing state, job results, API keys, webhooks, deployment secrets.
2. Identify trust boundaries: browser/server, MCP client/server, worker/provider, storage, queue, webhook sender, CI/CD, and admin consoles.
3. Enumerate attacker goals using STRIDE; cross-check API-shaped surfaces against API1:2023–API10:2023.
4. Check controls: authn/authz, validation, rate limits, idempotency, audit logs, encryption, secret handling, and least privilege.
5. Record mitigations, accepted risks, and required tests.

## Method Output

Security review should produce:

- risk summary and severity (Critical / High / Medium / Low / Info)
- affected surfaces and the OWASP / STRIDE category each finding maps to
- required code/test changes
- release blockers
- accepted risks requiring human approval
- follow-up monitoring or incident response notes

For file processing, external fetches, or generated content, always consider malware-like payloads, oversized files, parser bugs, prompt injection in extracted content, and data retention/deletion guarantees.
