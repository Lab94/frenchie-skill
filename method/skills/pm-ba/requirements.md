# PM / BA Requirements

Requirement work should reduce ambiguity enough for implementation and review.

Use product discovery practices: clarify the problem, user, job-to-be-done, current workaround, success criteria, scope boundaries, constraints, dependencies, data/security/privacy impact, and open questions. Convert vague asks into observable acceptance criteria without inventing business rules.

## Workflow

1. **Frame the problem.** Capture trigger, user, pain, desired outcome, and why now.
2. **Map actors and jobs.** Identify primary/secondary users, permissions, operational owners, and the job-to-be-done.
3. **Separate facts from assumptions.** Mark repo facts, user-provided facts, assumptions, and questions distinctly.
4. **Define scope with MoSCoW.** Must/Should/Could/Won't keeps tradeoffs explicit without inflating the first release.
5. **Write acceptance criteria.** Use observable behavior, preferably Given/When/Then for flows with state transitions.
6. **Check story quality with INVEST.** Independent, Negotiable, Valuable, Estimable, Small, Testable. If a request fails Small or Testable, split or clarify before QA analysis.
7. **Surface risks.** Include security/privacy, data migration, billing, performance, support, rollout, and rollback concerns.

## Required Artifact Content

`01-requirement.md` should include:

- problem and desired outcome
- users, roles, and permissions
- scope in/out and non-goals
- constraints and dependencies
- edge cases and failure modes
- data/security/privacy notes
- open questions and decisions

`02-acceptance-criteria.md` should include functional criteria, negative criteria, non-functional criteria, and explicit non-goals. Criteria must be specific enough for `/qa-analysis` to produce tests without inventing behavior.

## Question Discipline

Ask one focused question at a time when a missing answer can change architecture, testing, security, or release scope. Do not stall on cosmetic preference questions; record them as assumptions when safe.
