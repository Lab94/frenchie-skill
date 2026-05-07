# Architecture Analysis

Analyze the repository's actual architecture:

- affected modules and ownership boundaries
- data contracts, migrations, API surfaces, and async flows
- performance, observability, rollback, and operational risks
- testability and reviewable implementation slices

## Code-Level Review Lens — SOLID

SOLID applies regardless of architectural style. Use it as a review checklist for any non-trivial change:

- **Single Responsibility** — a module / class / function changes for one reason.
- **Open/Closed** — extension over modification; new behavior plugs in without rewriting consumers.
- **Liskov Substitution** — subtypes honor the parent's contract; no surprise exceptions or weakened postconditions.
- **Interface Segregation** — many small interfaces beat one fat interface; clients depend only on what they use.
- **Dependency Inversion** — high-level modules depend on abstractions, not concrete low-level modules.

SOLID is orthogonal to which architectural style the codebase uses — apply it inside whatever boundaries already exist.

## Architectural Styles

Do not force MVC, Clean Architecture, Hexagonal / Ports and Adapters, CQRS, event sourcing, or DDD bounded contexts unless the codebase already uses the pattern or the requirement clearly justifies it. The smallest boundary change that satisfies the tests and reviews independently is the right answer.

When the codebase already uses Clean Architecture or Hexagonal / Ports and Adapters, preserve the inward dependency rule: domain depends on nothing; use cases depend on domain; interface adapters depend on use cases; frameworks depend on adapters. New code crosses boundaries through the existing ports, not by reaching across.

## Analysis Workflow

1. Locate the repository root and relevant package/app ownership.
2. Draw a lightweight C4-style view in text: context, containers/modules, components touched, and key data flows.
3. Identify contracts: public APIs, route handlers, schemas, database models, queue messages, events, and file formats.
4. Apply the SOLID lens to the affected modules — flag violations even when the change does not introduce them.
5. Decide whether an ADR is needed. Use an ADR when the decision changes boundaries, persistence, provider choice, deployment shape, or long-lived team conventions.
6. Plan migration and rollback before implementation, not after.
7. Define test seams for unit, integration, and end-to-end verification.

## ADR Format — Michael Nygard

ADRs follow Michael Nygard's format. One ADR per decision; short; written in present tense; immutable once accepted (supersede with a new ADR rather than editing).

- **Title** — short noun phrase (e.g. "Use Postgres for the credit ledger").
- **Status** — Proposed / Accepted / Deprecated / Superseded by ADR-NNN.
- **Context** — what forces are at play; what constraints exist; why a decision is needed now.
- **Decision** — the choice made, in active voice ("We will...").
- **Consequences** — what becomes easier and what becomes harder; required follow-ups; risks accepted.
- **Alternatives** — options considered and why they were rejected; cite enough detail that a future reader can re-evaluate without redoing the analysis.

Store ADRs alongside the feature artifacts when scoped to one feature; in a repo-wide `docs/adr/` directory when the decision affects multiple features.

## Required Output

`04-implementation-plan.md` should include requirement summary, current system context, proposed solution, impacted modules, API changes, database changes, data flow, security, performance, risks, step-by-step plan, rollback, and verification.

## Architecture Guardrails

Prefer the smallest boundary change that can satisfy the tests and can be reviewed independently. Match the existing repository's pattern instead of importing a different one. When the existing pattern is the wrong fit, propose the change explicitly through an ADR rather than implementing it silently.
