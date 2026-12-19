import { createHash } from "node:crypto";

export type MethodTaskType =
  | "new-feature"
  | "bug-fix"
  | "hotfix"
  | "documentation"
  | "spike"
  | "refactor"
  | "tech-debt"
  | "dep-bump";
export type MethodTaskSize = "xs" | "small" | "medium" | "large" | "epic";
export type MethodArtifactStatus = "missing" | "draft" | "ready" | "stale" | "accepted";
export type MethodSpikeDecision = "pending" | "promote" | "discard";
export type MethodArtifactDependency = {
  artifact: string;
  sourceHash: string;
};

export type MethodState = {
  schemaVersion: 1 | 2;
  feature: string;
  taskType: MethodTaskType;
  taskSize: MethodTaskSize;
  currentStage: string;
  artifactRoot: string;
  branch?: string;
  worktreePath?: string;
  artifacts: Record<string, {
    status: MethodArtifactStatus;
    bodyHash?: string;
    dependencies: MethodArtifactDependency[];
  }>;
  spikeDecision?: MethodSpikeDecision;
  openQuestions: string[];
  decisions: Array<{
    at: string;
    decision: string;
    reason?: string;
  }>;
  lastModifiedAt: string;
  lastModifiedBy: string;
};

export type MethodStateValidationResult =
  | { ok: true; state: MethodState; errors: [] }
  | { ok: false; state: MethodState; errors: string[] };

export type MethodPreImplementReadinessResult = {
  ok: boolean;
  state: MethodState;
  blockers: string[];
  warnings: string[];
};

export type MethodArtifact = {
  raw: string;
  frontmatter: Record<string, string | number | boolean>;
  body: string;
};

export type MethodArtifactFrontmatterValidationResult =
  | { ok: true; errors: [] }
  | { ok: false; errors: string[] };

export type MethodTemplateResolution = {
  source: "custom" | "built-in";
  template: string;
  warnings: string[];
};

const TASK_TYPES = ["new-feature", "bug-fix", "hotfix", "documentation", "spike", "refactor", "tech-debt", "dep-bump"] as const;
const TASK_SIZES = ["xs", "small", "medium", "large", "epic"] as const;
const ARTIFACT_STATUSES = ["missing", "draft", "ready", "stale", "accepted"] as const;
const SPIKE_DECISIONS = ["pending", "promote", "discard"] as const;

const METHOD_TEMPLATE_NAMES = [
  "00-source-context.md",
  "01-requirement.md",
  "02-acceptance-criteria.md",
  "03-test-case.md",
  "04-implementation-plan.md",
  "05-design.md",
  "06-test-report.md",
  "07-walkthrough.md",
  "08-review-report.md",
  "09-release-checklist.md",
  "10-postmortem.md",
  "11-implementer-handoff.md"
] as const;

type MethodTemplateName = typeof METHOD_TEMPLATE_NAMES[number];

const STANDARD_PRE_IMPLEMENT_REQUIRED_ARTIFACTS = [
  "01-requirement.md",
  "02-acceptance-criteria.md",
  "03-test-case.md",
  "04-implementation-plan.md"
] as const;

const REQUIREMENT_ONLY_PRE_IMPLEMENT_ARTIFACTS = [
  "01-requirement.md"
] as const;

const HOTFIX_PRE_IMPLEMENT_REQUIRED_ARTIFACTS = [
  "01-requirement.md",
  "02-acceptance-criteria.md",
  "03-test-case.md"
] as const;

const CANONICAL_ARTIFACT_NAMES = new Set<string>(METHOD_TEMPLATE_NAMES);
const NON_CANONICAL_METHOD_ARTIFACT_GUIDANCE: Record<string, string> = {
  "security-review.md": "`/security-review` updates `04-implementation-plan.md` sections instead of owning a standalone Method artifact."
};

const TEMPLATE_ARTIFACT_TYPES: Record<MethodTemplateName, string> = {
  "00-source-context.md": "source-context",
  "01-requirement.md": "requirement",
  "02-acceptance-criteria.md": "acceptance-criteria",
  "03-test-case.md": "test-case",
  "04-implementation-plan.md": "implementation-plan",
  "05-design.md": "design",
  "06-test-report.md": "test-report",
  "07-walkthrough.md": "walkthrough",
  "08-review-report.md": "review-report",
  "09-release-checklist.md": "release-checklist",
  "10-postmortem.md": "postmortem",
  "11-implementer-handoff.md": "implementer-handoff"
};

const BUILT_IN_TEMPLATES: Record<string, string> = {
  "00-source-context.md": "---\nartifactType: source-context\nfrenchieMethodVersion: 1\nfeature:\nstage: documenting-code\nupdatedAt:\nstatus: draft\n---\n\n# Source Context\n\n## Relevant Files And Systems\n\n## Existing Behavior\n\n## Constraints And Conventions\n\n## Evidence\n\n## Open Questions\n",
  "01-requirement.md": "---\nartifactType: requirement\nfrenchieMethodVersion: 1\nfeature:\nstage: requirement\nupdatedAt:\nstatus: draft\n---\n\n# Requirement\n\n## Problem\n\n## Users\n\n## Scope In\n\n## Scope Out\n\n## Constraints\n\n## Risks\n\n## Open Questions\n",
  "02-acceptance-criteria.md": "---\nartifactType: acceptance-criteria\nfrenchieMethodVersion: 1\nfeature:\nstage: requirement\nupdatedAt:\nstatus: draft\n---\n\n# Acceptance Criteria\n\nEach criterion has a stable **AC-NNN** ID for traceability — test cases in `03-test-case.md` reference these IDs, so do not renumber after the artifact is reviewed. Add new criteria with the next free ID; mark removed criteria as `(removed)` instead of deleting.\n\nCriteria are written in **Gherkin** (Given-When-Then). Acceptance criteria describe observable behavior, not implementation. They are not test cases — a single criterion may map to many test cases.\n\n## Functional\n\n### AC-001 — <short title>\n\n```gherkin\nGiven <preconditions>\nWhen <user action or system event>\nThen <observable outcome>\n```\n\n### AC-002 — <short title>\n\n```gherkin\nGiven <preconditions>\nWhen <user action or system event>\nThen <observable outcome>\n```\n\n## Edge Cases\n\n### AC-101 — <short title>\n\n```gherkin\nGiven <preconditions>\nWhen <user action or system event>\nThen <observable outcome>\n```\n\n## Non-Functional\n\n### AC-201 — <short title>\n\n```gherkin\nGiven <preconditions>\nWhen <user action or system event>\nThen <observable outcome>\n```\n\nPerformance, accessibility (cite WCAG criteria by number), security, and observability live here. Specify thresholds — \"fast\" is not a criterion; \"p95 < 400 ms under 50 RPS\" is.\n\n## Explicit Non-Goals\n\nThings this feature deliberately does not do. Future features can reference these by AC-NNN to show what they newly cover.\n\n## Traceability Notes\n\n- Each AC-NNN is referenced by at least one test case in `03-test-case.md`.\n- Each test case references exactly one AC-NNN as its primary anchor (it may also list secondary ACs it incidentally covers).\n- `/pr-review` walks AC-NNN ↔ test case ↔ implementation diff to surface drift.\n",
  "03-test-case.md": "---\nartifactType: test-case\nfrenchieMethodVersion: 1\nfeature:\nstage: qa-analysis\nupdatedAt:\nstatus: draft\n---\n\n# Test Cases\n\n## Happy Paths\n\n## Edge Cases\n\n## Negative Cases\n\n## Permission / Role Cases\n\n## Validation Cases\n\n## Automation Targets\n\n## Expected Results\n",
  "04-implementation-plan.md": "---\nartifactType: implementation-plan\nfrenchieMethodVersion: 1\nfeature:\nstage: sa-analysis\nupdatedAt:\nstatus: draft\n---\n\n# Implementation Plan\n\n## Requirement Summary\n\n## Current System Context\n\n## Proposed Solution\n\n## Decision Reconciliation\n\nList decisions that changed or closed open questions. For each decision, name the old assumption, the current decision, and every artifact updated to match.\n\n| Decision Area | Current Decision | Supersedes / Rejects | Artifacts Updated |\n|---------------|------------------|----------------------|-------------------|\n|  |  |  |  |\n\n## Chosen Implementation Boundaries\n\nPick exactly one implementation boundary per relevant area. Put rejected alternatives here instead of leaving conflicting guidance elsewhere in the plan.\n\n| Boundary | Chosen Owner / Pattern | Rejected Alternatives | Notes |\n|----------|------------------------|-----------------------|-------|\n| Auth / identity |  |  |  |\n| External clients |  |  |  |\n| Storage / retention |  |  |  |\n| Async jobs / queues |  |  |  |\n| Billing / credits |  |  |  |\n| Logging / PII |  |  |  |\n\n## Impacted Modules\n\n## API Changes\n\n## Database Changes\n\n## Data Flow\n\n## Security\n\n## Performance\n\n## Risks\n\n## Step-by-Step Plan\n\n## Rollback\n\n## Verification\n",
  "05-design.md": "---\nartifactType: design\nfrenchieMethodVersion: 1\nfeature:\nstage: design\nupdatedAt:\nstatus: draft\n---\n\n# Design\n\n## Primary Flow\n\nDescribe the happy-path interaction step by step. Include entry point, key decision points, and the success state.\n\n## States\n\n| State | Trigger | UI / Copy | Notes |\n|-------|---------|-----------|-------|\n| Default |  |  |  |\n| Loading |  |  |  |\n| Empty |  |  |  |\n| Error |  |  |  |\n| Disabled |  |  |  |\n| Permission denied |  |  |  |\n\n## Accessibility\n\nCite WCAG 2.2 AA criteria by number for each applicable check:\n\n- **1.4.3 Contrast (Minimum)** — text 4.5:1; large text 3:1\n- **1.4.10 Reflow** — content reflows at 320 CSS px wide without horizontal scrolling\n- **1.4.11 Non-text Contrast** — UI components 3:1 against adjacent colors\n- **2.1.1 Keyboard** — every interaction reachable without a pointer\n- **2.4.3 Focus Order** — tab order preserves meaning\n- **2.4.7 Focus Visible** — focus indicator visible against the element's background\n- **2.4.11 Focus Not Obscured (Minimum)** — sticky headers, cookie banners, and floating panels must not fully cover the focused element (new in 2.2)\n- **2.5.5 Target Size (Enhanced)** — pointer targets ≥ 44×44 CSS px (AAA, recommended default)\n- **2.5.8 Target Size (Minimum)** — pointer targets ≥ 24×24 CSS px (AA, new in 2.2)\n- **3.3.1 Error Identification** — errors named in text, not by color alone\n- **3.3.7 Redundant Entry** — do not re-ask for info the user already entered in the same flow (new in 2.2)\n- **4.1.2 Name, Role, Value** — every control has an accessible name and reports its state\n\nKeyboard map: list each shortcut, escape behavior, and focus trap if any.\nScreen reader: name, role, live region usage, error announcements.\n\n## Responsive\n\nDescribe behavior at mobile (≤ 480 px), tablet (481–1024 px), and desktop (≥ 1025 px). Mobile-first by default — describe the mobile layout first and call out what is added at larger breakpoints, not what is hidden on small screens.\n\n## Copy\n\nMicrocopy for labels, buttons, empty states, errors, success confirmations, and tooltips. Plain language; localization implications if any.\n\n## Implementation Notes\n\nConstraints the implementer must honor: existing design tokens, component reuse, animation budgets, performance budgets, and any tested-elsewhere assumptions to preserve.\n",
  "06-test-report.md": "---\nartifactType: test-report\nfrenchieMethodVersion: 1\nfeature:\nstage: run-test\nupdatedAt:\nstatus: draft\n---\n\n# Test Report\n\n## Pass / Fail\n\n## Commands Run\n\n## Output Summary\n\n## Failed Cases\n\n## Manual Validation\n\n## Remaining Risks\n",
  "07-walkthrough.md": "---\nartifactType: walkthrough\nfrenchieMethodVersion: 1\nfeature:\nstage: walkthrough\nupdatedAt:\nstatus: draft\n---\n\n# Walkthrough\n\nUser-perspective inspection of the implemented result. Describe what you saw, not what the diff did.\n\n## AC Verification\n\nFor each `AC-NNN` from `02-acceptance-criteria.md`, record whether it is verified, partially verified (with reason), or unverified (with reason). Reference the exact path or interaction that proved it.\n\n## States\n\n| State | Triggered? | Notes |\n|-------|------------|-------|\n| Default |  |  |\n| Loading |  |  |\n| Empty |  |  |\n| Error |  |  |\n| Disabled |  |  |\n| Permission denied |  |  |\n\n## Copy\n\nMicrocopy actually rendered: labels, button text, empty states, error messages, success confirmations, tooltips. Flag mismatches with `05-design.md` here.\n\n## Data Behavior\n\nInputs accepted, inputs rejected, defaults, persistence behavior, optimistic updates, retry semantics, and cross-session continuity.\n\n## Errors\n\nErrors that surfaced during the walkthrough — message text, recovery path offered, whether they map to the design's error states.\n\n## Changed Workflows\n\nExisting flows that the change affected (regressions, broadened scope, removed steps). Note any that the requirement did not call out.\n\n## Open Issues\n\nDefects, surprises, or follow-ups the walkthrough surfaced. Each item is one bullet; route blocking ones to `/fix-review` and non-blocking ones to a new requirement or `/redo` of the upstream stage.\n\n## Environment\n\nWhere the walkthrough happened: local dev, preview deploy, staging, or production-like. Browser/agent versions if relevant. Skip if defaults applied.\n",
  "08-review-report.md": "---\nartifactType: review-report\nfrenchieMethodVersion: 1\nfeature:\nstage: pr-review\nupdatedAt:\nstatus: draft\n---\n\n# Review Report\n\nDiff-vs-artifacts review. Compare what shipped against `01-requirement.md`, `02-acceptance-criteria.md`, `03-test-case.md`, `04-implementation-plan.md`, `05-design.md`, and `06-test-report.md`. Surface drift, regressions, missing tests, and security concerns.\n\n## Scope\n\nWhat this review covers: commits, files, branches, and the artifact set the diff was compared against. Note anything intentionally excluded.\n\n## Blocking Findings\n\nList in order of severity. Each finding cites the file:line, the AC-NNN it relates to (if applicable), the expected vs observed behavior, and the recommended fix. Block the merge until the user resolves these or explicitly accepts the risk.\n\n## Quality Score\n\nScore per the rubric in `references/review-rubric.md`:\n\n| Category | Weight | Score (0-100) | Notes |\n|----------|--------|---------------|-------|\n| Correctness | 35% |  |  |\n| Code Quality | 25% |  |  |\n| Test Coverage | 20% |  |  |\n| Security | 10% |  |  |\n| Documentation | 10% |  |  |\n\n**Weighted total:** _ / 100 — decision: Excellent (90-100) / Approved (80-89) / Request Changes (60-79) / Rework (<60).\n\n## Security\n\nAuth/authz changes, input validation, file upload/parsing, external requests, secrets, PII, billing, webhooks, dependencies, logging. Map findings to OWASP Web Top 10, OWASP API Security Top 10 (2023), or STRIDE category per `references/security-review-frameworks.md`.\n\n## Coverage\n\nTest coverage assessment for the diff: which AC-NNN have automated tests, which rely on manual evidence in `06-test-report.md`, which are uncovered. Note coverage gaps that the rubric weighed but did not block.\n\n## Artifact Drift\n\nWhere the implementation diverges from the artifact trail. For each:\n\n- Artifact and section that the implementation diverged from.\n- Whether to update the artifact (decision drifted with intent) or change the code back (decision is unchanged).\n- Owner and decision deadline.\n\n## Recommendation\n\n`approve` / `approve-with-followups` / `request-changes` / `rework`. Name the next command — typically `/fix-review` for findings that block, or `/release-check` when approved.\n",
  "09-release-checklist.md": "---\nartifactType: release-checklist\nfrenchieMethodVersion: 1\nfeature:\nstage: release-check\nupdatedAt:\nstatus: draft\n---\n\n# Release Checklist\n\nRead-only readiness gate. `/release-check` writes this artifact; `/release` reads it before deploying.\n\n## CI/CD Status\n\nCurrent CI checks, deployment automation, merge queue / protected branch state, and whether merge will deploy automatically through GitHub Actions, Vercel, Railway, or similar. Note required-status-check coverage.\n\n## Tests\n\nAutomated and manual verification summary. Link or excerpt from `06-test-report.md`. Flag any AC-NNN whose only evidence is manual.\n\n## Migrations\n\nDatabase, storage, queue, backfill, or data migration status. Forward and backward steps; estimated runtime; lock and contention concerns. Say \"none\" only after checking the diff.\n\n## Environment Variables\n\nNew, changed, or removed env vars and secrets. Rollout ordering (set in target → deploy → verify → flip flag). Owner and rotation plan for new secrets.\n\n## Feature Flags\n\nFlags introduced, default state, owners, and the flip plan. Kill-switches and staged-rollout controls. \"None\" is acceptable when the change is unflagged.\n\n## Rollback\n\nRollback command or migration-down step. Data rollback constraints (irreversible writes, third-party side effects). Owner and timing target. Flag any change that cannot be cleanly rolled back.\n\n## Deploy Note\n\nUser-facing or internal deploy note: user impact summary, timing, and which dashboards/metrics to watch. Drives the changelog entry below.\n\n## Changelog\n\nThe user-facing changelog entry, or an explicit statement that no changelog is needed (for changes invisible to users). Follow `docs/marketing/changelog-guideline.md` style.\n\n## Monitoring / Logging\n\nMetrics, dashboards, alerts, and smoke checks for the post-deploy window. Specify the observation duration (e.g. \"30 min after deploy\") and which signals constitute regression.\n\n## Risks\n\nOpen risks, accepted risks, and outright blockers. Each risk names the owner and the mitigation or watch plan.\n\n## Approval\n\nNamed human approval status. `/release-check` may recommend approval but cannot approve for the user. List approver, time, and the artifact set they approved against.\n",
  "10-postmortem.md": "---\nartifactType: postmortem\nfrenchieMethodVersion: 1\nfeature:\nstage: job-done\nupdatedAt:\nstatus: draft\nseverity:\n---\n\n# Postmortem\n\nRequired before `/job-done` for hotfix `taskType` at SEV1 (data-loss), SEV2 (security), or user-impacting SEV3 per `workflows/hotfix.md`. SEV4 (cosmetic) postmortems are optional.\n\nThe agent does not auto-fill owners or due dates — those slots are intentionally blank for a human to fill in.\n\n## Severity\n\nFinal severity tier as classified at close-out: SEV1 / SEV2 / SEV3 / SEV4. Note any reclassification during the incident and why.\n\n## Timeline\n\nTimes in UTC. Pin `incident detected at`, `mitigation deployed at`, `customer impact ended at`, `fix released at`, and `incident closed at`. Add interim entries for major decision points (rollback considered, comms sent, secondary degradation).\n\n## Root Cause\n\nThe single mechanism that caused the incident, in one or two paragraphs. Avoid attributing to a person — name the failure mode.\n\n## Contributing Factors\n\nConditions that made the root cause possible or amplified its impact: missing tests, missing alerts, recent changes, configuration drift, capacity, operational gaps, etc. List as bullets.\n\n## Customer Impact\n\nWhat customers experienced and at what scale: affected user count or percentage, duration of impact, error symptoms, data loss or exposure, billing or refund implications. Tie back to (a)/(b)/(c) per the user-impacting SEV3 definition in `workflows/hotfix.md` when applicable.\n\n## Fix\n\nWhat changed in the code, config, or operations to resolve the incident. Reference the PR, commit, or runbook step. Note whether the fix is permanent, mitigation-only, or staged.\n\n## Validation\n\nHow we confirmed the fix worked: regression test added, monitoring window observed, customer reports cleared. Link to `03-test-case.md` regression entries and `06-test-report.md` evidence.\n\n## Action Items\n\nEach row: a concrete action, an owner, and a due date.\n\n| Action | Owner | Due |\n|--------|-------|-----|\n|  |  |  |\n\nAction items should be specific enough that \"done\" is unambiguous. \"Improve monitoring\" is not an action item; \"add alert on `worker.job.failure_rate > 1%/5m`\" is.\n\n## What Went Well\n\nThings to keep doing — the parts of the response that worked. Mention names where credit is due.\n\n## What Did Not Go Well\n\nThings to change about how we detect, mitigate, or communicate during incidents. Distinct from action items: this is the lesson; action items implement the lesson.\n",
  "11-implementer-handoff.md": "---\nartifactType: implementer-handoff\nfrenchieMethodVersion: 1\nfeature:\nstage: task-plan\nupdatedAt:\nstatus: draft\n---\n\n# Implementer Handoff\n\nThe Lead fills every `<...>` during `/task-plan` and gives this file to the Implementer. It must stand on its own: the Implementer may be another agent, in another host, with no memory of the planning chat. See `workflows/lead-implementer.md`.\n\n## Task\n\nYou are the Implementer for <task title> (feature `<slug>`). The Lead planned this task and will review your work. You build and test it.\n\n## Workspace\n\n- Work only inside `<absolute worktree path>` on branch `<branch>`.\n- Start every shell command with `cd <absolute worktree path> &&` and use absolute paths for file edits.\n- Never touch the main checkout `<main checkout path>` or other worktrees (`<paths to leave alone>`).\n- Environment setup before commands: `<setup line, or \"none\">`.\n\n## Read First\n\n1. Project rules: `<CLAUDE.md, AGENTS.md, CONTRIBUTING.md, ...>`.\n2. Method artifacts in `<artifact folder>`: `state.json`, `01-requirement.md` to `04-implementation-plan.md`, and `05-design.md` when present.\n3. Method command docs for `/implement`, `/run-test`, and `/fix-review` at `<path to Method commands>`.\n\n## Scope\n\n- Build: `<steps from 04, or \"every step in 04-implementation-plan.md\">`.\n- Files you own: `<list>`.\n- Out of scope: `<list>`.\n\n## Test-First Areas\n\nWrite a failing test before production code in `<paths or modules>`. Elsewhere, test first when feasible.\n\n## Verification Commands\n\n| Command | When |\n|---------|------|\n| `<lint command>` | always |\n| `<typecheck command>` | always |\n| `<test command>` | always |\n| `<extra command>` | `<when>` |\n\nNotes: `<cache bypass flags, ports, services>`.\n\nAll commands must pass before the final report.\n\n## Commit Policy\n\n`<copied from project rules, for example: \"Do not commit; leave changes in the working tree for the Lead.\" or \"Commit locally in small commits; message convention: <...>\">`\n\nStage only named paths. Never force-add ignored folders in bulk.\n\n## Hard Rules\n\n- Never push, open a pull request, or merge.\n- Never add, remove, or upgrade a dependency. If one seems necessary, stop and report.\n- If a planned decision turns out wrong or impossible, stop and report instead of choosing a new direction.\n- Never ask the owner directly. Put questions in your report.\n- Never kill or restart a process you did not start. If a port or lock is busy, wait, retry, then report.\n- Never read secret env files (`<.env, .env.local, ...>`) and never print, log, or copy tokens, keys, or passwords.\n- Project-specific: `<project-specific rules, or \"none\">`.\n\n## Final Report\n\nUnder 300 words, plain text:\n\n1. What you built.\n2. Files touched.\n3. Each verification command with pass/fail counts.\n4. Deviations from the plan, with reasons.\n5. Open problems or questions for the Lead.\n\n## Fix Rounds\n\nThe Lead may continue you with review findings marked fixable here. For each one: write or adjust a test that fails because of the finding, fix it, rerun the verification commands, and send a new final report. Do not fix findings marked later.\n"
};

const REQUIRED_TEMPLATE_SECTIONS: Record<string, string[]> = Object.fromEntries(
  METHOD_TEMPLATE_NAMES.map((templateName) => [
    templateName,
    extractRequiredTemplateSections(BUILT_IN_TEMPLATES[templateName] ?? "")
  ])
);

export function validateMethodState(input: unknown): MethodStateValidationResult {
  const errors: string[] = [];
  const raw = isRecord(input) ? input : {};

  const schemaVersion = raw.schemaVersion === 2 ? 2 : raw.schemaVersion === 1 ? 1 : null;
  if (schemaVersion === null) errors.push("schemaVersion must be 1 or 2");
  validateNonEmptyString(errors, raw.feature, "feature");
  validateEnum(errors, raw.taskType, "taskType", TASK_TYPES);
  if (raw.taskType === "spike") {
    validateEnum(errors, raw.spikeDecision, "spikeDecision", SPIKE_DECISIONS);
  } else if (raw.spikeDecision !== undefined) {
    validateEnum(errors, raw.spikeDecision, "spikeDecision", SPIKE_DECISIONS);
  }
  validateEnum(errors, raw.taskSize, "taskSize", TASK_SIZES);
  validateNonEmptyString(errors, raw.currentStage, "currentStage");
  validateNonEmptyString(errors, raw.artifactRoot, "artifactRoot");
  if (raw.branch !== undefined) validateNonEmptyString(errors, raw.branch, "branch");
  if (raw.worktreePath !== undefined) validateNonEmptyString(errors, raw.worktreePath, "worktreePath");
  if (schemaVersion === 2) {
    validateNonEmptyString(errors, raw.lastModifiedAt, "lastModifiedAt");
    validateNonEmptyString(errors, raw.lastModifiedBy, "lastModifiedBy");
  }

  const artifacts: MethodState["artifacts"] = {};
  if (!isRecord(raw.artifacts)) {
    errors.push("artifacts must be an object");
  } else {
    for (const [name, value] of Object.entries(raw.artifacts)) {
      const artifact = isRecord(value) ? value : {};
      validateEnum(errors, artifact.status, `artifacts.${name}.status`, ARTIFACT_STATUSES);
      if (artifact.bodyHash !== undefined) validateNonEmptyString(errors, artifact.bodyHash, `artifacts.${name}.bodyHash`);
      if (!Array.isArray(artifact.dependencies)) {
        errors.push(`artifacts.${name}.dependencies must be an array of dependency objects`);
      } else {
        artifact.dependencies.forEach((entry, index) => {
          if (!isRecord(entry)) {
            errors.push(`artifacts.${name}.dependencies.${index} must be an object`);
            return;
          }
          validateNonEmptyString(errors, entry.artifact, `artifacts.${name}.dependencies.${index}.artifact`);
          validateNonEmptyString(errors, entry.sourceHash, `artifacts.${name}.dependencies.${index}.sourceHash`);
        });
      }
      artifacts[name] = {
        status: enumOr(artifact.status, ARTIFACT_STATUSES, "missing"),
        bodyHash: typeof artifact.bodyHash === "string" && artifact.bodyHash.length > 0 ? artifact.bodyHash : undefined,
        dependencies: Array.isArray(artifact.dependencies)
          ? artifact.dependencies.filter(isValidDependency).map((entry) => ({
            artifact: entry.artifact,
            sourceHash: entry.sourceHash
          }))
          : []
      };
    }
  }

  const decisions: MethodState["decisions"] = [];
  if (raw.decisions !== undefined && !Array.isArray(raw.decisions)) {
    errors.push("decisions must be an array of decision records");
  } else if (Array.isArray(raw.decisions)) {
    raw.decisions.forEach((entry, index) => {
      if (!isRecord(entry)) {
        errors.push(`decisions.${index} must be an object`);
        return;
      }

      const at = entry.at;
      const decision = entry.decision;
      const reason = entry.reason;
      const atIsValid = typeof at === "string" && at.trim().length > 0;
      const decisionIsValid = typeof decision === "string" && decision.trim().length > 0;
      const reasonIsValid = reason === undefined || typeof reason === "string";
      if (!atIsValid) errors.push(`decisions.${index}.at must be a non-empty string`);
      if (!decisionIsValid) errors.push(`decisions.${index}.decision must be a non-empty string`);
      if (!reasonIsValid) errors.push(`decisions.${index}.reason must be a string when provided`);
      if (!atIsValid || !decisionIsValid || !reasonIsValid) return;

      decisions.push({
        at,
        decision,
        reason
      });
    });
  }

  const openQuestions: string[] = [];
  if (raw.openQuestions !== undefined && !Array.isArray(raw.openQuestions)) {
    errors.push("openQuestions must be an array of non-empty strings");
  } else if (Array.isArray(raw.openQuestions)) {
    raw.openQuestions.forEach((entry, index) => {
      if (typeof entry !== "string" || entry.trim().length === 0) {
        errors.push(`openQuestions.${index} must be a non-empty string`);
        return;
      }
      openQuestions.push(entry);
    });
  }

  const spikeDecision = typeof raw.spikeDecision === "string" && SPIKE_DECISIONS.includes(raw.spikeDecision as MethodSpikeDecision)
    ? raw.spikeDecision as MethodSpikeDecision
    : raw.taskType === "spike" ? "pending" : undefined;

  const state: MethodState = {
    schemaVersion: schemaVersion === 2 ? 2 : 1,
    feature: typeof raw.feature === "string" ? raw.feature : "",
    taskType: enumOr(raw.taskType, TASK_TYPES, "new-feature"),
    taskSize: enumOr(raw.taskSize, TASK_SIZES, "medium"),
    currentStage: typeof raw.currentStage === "string" ? raw.currentStage : "",
    artifactRoot: typeof raw.artifactRoot === "string" ? raw.artifactRoot : "",
    branch: typeof raw.branch === "string" ? raw.branch : undefined,
    worktreePath: typeof raw.worktreePath === "string" ? raw.worktreePath : undefined,
    artifacts,
    spikeDecision,
    openQuestions,
    decisions,
    lastModifiedAt: typeof raw.lastModifiedAt === "string" && raw.lastModifiedAt.length > 0
      ? raw.lastModifiedAt
      : new Date().toISOString(),
    lastModifiedBy: typeof raw.lastModifiedBy === "string" && raw.lastModifiedBy.length > 0
      ? raw.lastModifiedBy
      : "unknown"
  };

  return errors.length === 0
    ? { ok: true, state, errors: [] }
    : { ok: false, state, errors };
}

export function validatePreImplementReadiness(input: unknown): MethodPreImplementReadinessResult {
  const validation = validateMethodState(input);
  const state = validation.state;
  const blockers = validation.ok ? [] : [formatInvalidStateBlocker(validation.errors)];
  const warnings: string[] = [];
  if (!validation.ok) {
    return { ok: false, state, blockers, warnings };
  }

  if (state.openQuestions.length > 0) {
    blockers.push(
      `state.json has ${state.openQuestions.length} unresolved open questions; resolve or record explicit decisions before /implement.`
    );
  }

  const artifactNames = Object.keys(state.artifacts);
  const missingExtensions = artifactNames.filter((name) => !name.endsWith(".md"));
  if (missingExtensions.length > 0) {
    warnings.push(`state artifact keys missing .md extension: ${missingExtensions.join(", ")}`);
  }

  const nonCanonicalNumberedArtifacts = artifactNames.filter(
    (name) => /^\d{2}-/.test(name) && !CANONICAL_ARTIFACT_NAMES.has(name)
  );
  if (nonCanonicalNumberedArtifacts.length > 0) {
    blockers.push(
      `non-canonical numbered artifacts found: ${nonCanonicalNumberedArtifacts.join(", ")}. Use canonical Method artifacts before /implement.`
    );
  }

  const nonCanonicalMethodArtifacts = artifactNames.filter((name) => {
    const normalizedName = normalizeArtifactKey(name);
    return Object.hasOwn(NON_CANONICAL_METHOD_ARTIFACT_GUIDANCE, normalizedName);
  });
  for (const artifactName of nonCanonicalMethodArtifacts) {
    const normalizedName = normalizeArtifactKey(artifactName);
    blockers.push(
      `non-canonical Method artifact found: ${artifactName}. ${NON_CANONICAL_METHOD_ARTIFACT_GUIDANCE[normalizedName]} Move or mirror the decision content into the canonical artifacts before /implement, especially 04-implementation-plan.md.`
    );
  }

  for (const artifactName of getPreImplementRequiredArtifacts(state)) {
    const artifact = state.artifacts[artifactName];
    if (!artifact || artifact.status === "missing") {
      blockers.push(`pre-implement artifact missing: ${artifactName}`);
      continue;
    }
    if (artifact.status === "stale") {
      blockers.push(`pre-implement artifact is stale: ${artifactName}`);
      continue;
    }
    if (artifact.status === "draft") {
      warnings.push(`pre-implement artifact is still draft: ${artifactName}`);
    }
  }

  return {
    ok: blockers.length === 0,
    state,
    blockers,
    warnings
  };
}

function formatInvalidStateBlocker(errors: string[]): string {
  return [
    `state.json is invalid: ${errors.join("; ")}`,
    "Repair state.json before /implement by regenerating it from the canonical artifacts.",
    "The repaired state needs schemaVersion, artifactRoot, and artifacts.{file}.status plus artifacts.{file}.dependencies entries."
  ].join(" ");
}

function normalizeArtifactKey(name: string): string {
  return name.endsWith(".md") ? name : `${name}.md`;
}

function getPreImplementRequiredArtifacts(state: MethodState): readonly string[] {
  switch (state.taskType) {
    case "documentation":
    case "refactor":
    case "tech-debt":
    case "dep-bump":
    case "spike":
      return REQUIREMENT_ONLY_PRE_IMPLEMENT_ARTIFACTS;
    case "hotfix":
      return HOTFIX_PRE_IMPLEMENT_REQUIRED_ARTIFACTS;
    case "new-feature":
    case "bug-fix":
    default:
      return STANDARD_PRE_IMPLEMENT_REQUIRED_ARTIFACTS;
  }
}

export function parseMethodArtifact(raw: string): MethodArtifact {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { raw, frontmatter: {}, body: raw };
  }
  return {
    raw,
    frontmatter: parseFrontmatter(match[1] ?? ""),
    body: match[2] ?? ""
  };
}

export function serializeMethodArtifact(artifact: MethodArtifact): string {
  const lines = Object.entries(artifact.frontmatter).map(([key, value]) => `${key}: ${String(value)}`);
  return `---\n${lines.join("\n")}\n---\n\n${artifact.body.replace(/^\s+/, "")}`;
}

export function validateMethodArtifactFrontmatter(
  frontmatter: Record<string, unknown>,
  options: { requiredArtifactType?: string } = {}
): MethodArtifactFrontmatterValidationResult {
  const errors: string[] = [];
  if (options.requiredArtifactType && frontmatter.artifactType !== options.requiredArtifactType) {
    errors.push(`artifactType must be ${options.requiredArtifactType}`);
  }
  if (frontmatter.frenchieMethodVersion !== undefined && frontmatter.frenchieMethodVersion !== 1) {
    errors.push("frenchieMethodVersion must be 1");
  }
  for (const key of ["feature", "stage", "updatedAt"]) {
    if (frontmatter[key] !== undefined && typeof frontmatter[key] !== "string") {
      errors.push(`${key} must be a string`);
    }
  }
  return errors.length === 0 ? { ok: true, errors: [] } : { ok: false, errors };
}

export function hashMethodArtifactBody(rawOrBody: string): string {
  const body = parseMethodArtifact(rawOrBody).body;
  return createHash("sha256").update(body.trim()).digest("hex");
}

export function resolveMethodTemplate(
  templateName: string,
  options: { customTemplate?: string; fallbackToBuiltIn?: boolean } = {}
): MethodTemplateResolution {
  const builtIn = BUILT_IN_TEMPLATES[templateName] ?? "";
  const fallbackToBuiltIn = options.fallbackToBuiltIn ?? true;
  if (!options.customTemplate) {
    return { source: "built-in", template: builtIn, warnings: [] };
  }

  const missing = missingRequiredTemplateSections(templateName, options.customTemplate);
  if (missing.length === 0) {
    return { source: "custom", template: options.customTemplate, warnings: [] };
  }

  const warning = `${templateName} custom template missing required sections: ${missing.join(", ")}`;
  return fallbackToBuiltIn
    ? { source: "built-in", template: builtIn, warnings: [warning] }
    : { source: "custom", template: options.customTemplate, warnings: [warning] };
}

function missingRequiredTemplateSections(templateName: string, template: string): string[] {
  const required = REQUIRED_TEMPLATE_SECTIONS[templateName] ?? [];
  const frontmatter = parseMethodArtifact(template).frontmatter;
  const missing = required.filter((section) => !template.includes(section));
  const expectedArtifactType = expectedTemplateArtifactType(templateName);
  if (expectedArtifactType && frontmatter.artifactType !== expectedArtifactType) {
    missing.unshift(`artifactType: ${expectedArtifactType}`);
  }
  if (frontmatter.frenchieMethodVersion !== 1 && expectedArtifactType) {
    missing.unshift("frenchieMethodVersion: 1");
  }
  return missing;
}

function expectedTemplateArtifactType(templateName: string): string | null {
  return TEMPLATE_ARTIFACT_TYPES[templateName as MethodTemplateName] ?? null;
}

function extractRequiredTemplateSections(template: string): string[] {
  return [...template.matchAll(/^## .+$/gm)].map((match) => match[0] ?? "").filter(Boolean);
}

function parseFrontmatter(source: string): Record<string, string | number | boolean> {
  const parsed: Record<string, string | number | boolean> = {};
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1] ?? "";
    const value = (match[2] ?? "").trim();
    if (!key) continue;
    if (value === "true") parsed[key] = true;
    else if (value === "false") parsed[key] = false;
    else if (/^-?\d+$/.test(value)) parsed[key] = Number(value);
    else parsed[key] = value;
  }
  return parsed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateNonEmptyString(errors: string[], value: unknown, path: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${path} must be a non-empty string`);
  }
}

function validateEnum(errors: string[], value: unknown, path: string, allowed: readonly string[]): void {
  if (typeof value !== "string" || !allowed.includes(value)) {
    errors.push(`${path} must be one of: ${allowed.join(", ")}`);
  }
}

function enumOr<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && allowed.includes(value as T) ? value as T : fallback;
}

function isValidDependency(value: unknown): value is MethodArtifactDependency {
  return (
    isRecord(value) &&
    typeof value.artifact === "string" &&
    value.artifact.trim().length > 0 &&
    typeof value.sourceHash === "string" &&
    value.sourceHash.trim().length > 0
  );
}
