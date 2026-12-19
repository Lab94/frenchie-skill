import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  DEFAULT_METHOD_CONFIG,
  DEFAULT_METHOD_SKILL_TRIGGERS,
  FRENCHIE_METHOD_GITIGNORE,
  hashMethodArtifactBody,
  initMethodConfig,
  normalizeMethodConfig,
  parseMethodArtifact,
  resolveMethodConfig,
  resolveMethodTemplate,
  serializeMethodArtifact,
  validateMethodArtifactFrontmatter,
  validateMethodConfig,
  validatePreImplementReadiness,
  validateMethodState
} from "../src/index.ts";

test("default Method config matches the Route 1 runtime contract", () => {
  assert.deepEqual(DEFAULT_METHOD_CONFIG, {
    schemaVersion: 1,
    artifactRoot: ".frenchie/docs/feature",
    knowledgeRoot: ".frenchie/docs/knowledge",
    templates: {
      root: ".frenchie/templates",
      fallbackToBuiltIn: true
    },
    worktree: {
      enabled: true,
      root: "../",
      pathPattern: "{repo}-{feature}",
      branchPrefix: "feature/"
    },
    release: {
      enabled: true,
      requireApproval: true
    },
    review: {
      crossModel: "off"
    },
    strictness: {
      orchestrator: "strict",
      directSkills: "warn-and-continue"
    },
    language: {
      conversation: "auto",
      artifacts: "auto"
    },
    commands: {
      preferPrefixedAliases: false
    },
    skillTriggers: DEFAULT_METHOD_SKILL_TRIGGERS
  });
  assert.deepEqual(DEFAULT_METHOD_CONFIG.skillTriggers.requirement, []);
  assert.deepEqual(DEFAULT_METHOD_CONFIG.skillTriggers.implement, []);
  assert.ok(Object.hasOwn(DEFAULT_METHOD_CONFIG.skillTriggers, "security-review"));
  assert.ok(Object.hasOwn(DEFAULT_METHOD_CONFIG.skillTriggers, "create-pr"));
  assert.ok(Object.hasOwn(DEFAULT_METHOD_CONFIG.skillTriggers, "redo"));
});

test("validateMethodConfig accepts valid partial config and rejects unsafe values", () => {
  const valid = validateMethodConfig({
    schemaVersion: 1,
    language: { artifacts: "en" },
    review: { crossModel: "recommended" },
    skillTriggers: { design: ["refero", "frontend-design"] }
  });

  assert.equal(valid.ok, true);
  assert.deepEqual(valid.config.language.artifacts, "en");
  assert.deepEqual(valid.config.review.crossModel, "recommended");

  const invalid = validateMethodConfig({
    schemaVersion: 2,
    release: { requireApproval: false },
    strictness: { directSkills: "silent" },
    review: { crossModel: "always" }
  });

  assert.equal(invalid.ok, false);
  assert.match(invalid.errors.join("\n"), /schemaVersion/);
  assert.match(invalid.errors.join("\n"), /release\.requireApproval/);
  assert.match(invalid.errors.join("\n"), /strictness\.directSkills/);
  assert.match(invalid.errors.join("\n"), /review\.crossModel/);
});

test("validateMethodConfig reports invalid root and nested object shapes", async () => {
  const invalidRoot = validateMethodConfig([] as unknown as Parameters<typeof validateMethodConfig>[0]);
  assert.equal(invalidRoot.ok, false);
  assert.match(invalidRoot.errors.join("\n"), /config root must be an object/);

  const invalidNested = validateMethodConfig({
    templates: "bad",
    worktree: [],
    release: "bad",
    review: [],
    strictness: "bad",
    language: [],
    commands: "bad"
  } as unknown as Parameters<typeof validateMethodConfig>[0]);

  assert.equal(invalidNested.ok, false);
  for (const path of ["templates", "worktree", "release", "review", "strictness", "language", "commands"]) {
    assert.match(invalidNested.errors.join("\n"), new RegExp(`${path} must be an object`));
  }

  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-invalid-config-"));
  await initMethodConfig(projectDirectory);
  await writeFile(join(projectDirectory, ".frenchie", "method.config.json"), "[]\n");

  const resolved = await resolveMethodConfig(projectDirectory);
  assert.equal(resolved.exists, true);
  assert.match(resolved.errors.join("\n"), /config root must be an object/);
});

test("normalizeMethodConfig fills missing values without mutating caller input", () => {
  const input = {
    schemaVersion: 1,
    artifactRoot: ".method/features",
    skillTriggers: { requirement: ["brainstorming"], "security-review": [] }
  };

  const normalized = normalizeMethodConfig(input);

  assert.equal(normalized.artifactRoot, ".method/features");
  assert.equal(normalized.templates.root, ".frenchie/templates");
  assert.equal(normalized.strictness.directSkills, "warn-and-continue");
  assert.deepEqual(normalized.skillTriggers.requirement, ["brainstorming"]);
  assert.deepEqual(normalized.skillTriggers["security-review"], []);
  assert.deepEqual(input, {
    schemaVersion: 1,
    artifactRoot: ".method/features",
    skillTriggers: { requirement: ["brainstorming"], "security-review": [] }
  });
});

test("resolveMethodConfig returns defaults when config is missing and validates existing config", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-config-"));

  const missing = await resolveMethodConfig(projectDirectory);
  assert.equal(missing.exists, false);
  assert.equal(missing.path, join(projectDirectory, ".frenchie", "method.config.json"));
  assert.deepEqual(missing.config, DEFAULT_METHOD_CONFIG);

  await initMethodConfig(projectDirectory, {
    config: { language: { artifacts: "en" } }
  });

  const resolved = await resolveMethodConfig(projectDirectory);
  assert.equal(resolved.exists, true);
  assert.equal(resolved.config.language.artifacts, "en");
  assert.equal(resolved.config.language.conversation, "auto");
});

test("initMethodConfig creates Method config and scoped .frenchie/.gitignore only", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-init-"));

  const result = await initMethodConfig(projectDirectory);

  assert.equal(result.configCreated, true);
  assert.equal(result.gitignoreCreated, true);
  assert.equal(existsSync(join(projectDirectory, ".gitignore")), false, "root .gitignore must not be created");

  const config = JSON.parse(await readFile(result.configPath, "utf8"));
  assert.deepEqual(config, DEFAULT_METHOD_CONFIG);
  assert.equal(await readFile(result.gitignorePath, "utf8"), FRENCHIE_METHOD_GITIGNORE);

  const second = await initMethodConfig(projectDirectory, {
    config: { language: { artifacts: "th" } }
  });
  assert.equal(second.configCreated, false);
  assert.equal(second.gitignoreCreated, false);

  const stillOriginal = JSON.parse(await readFile(result.configPath, "utf8"));
  assert.deepEqual(stillOriginal, DEFAULT_METHOD_CONFIG);
});

test("validateMethodState accepts production state shape and rejects invalid stage data", () => {
  const valid = validateMethodState({
    schemaVersion: 1,
    feature: "google-drive-link-parsing",
    taskType: "new-feature",
    taskSize: "small",
    currentStage: "qa-analysis",
    artifactRoot: ".frenchie/docs/feature/google-drive-link-parsing",
    branch: "feature/google-drive-link-parsing",
    worktreePath: "../frenchie-google-drive-link-parsing",
    artifacts: {
      "03-test-case.md": {
        status: "draft",
        bodyHash: "abc123",
        dependencies: [
          {
            artifact: "02-acceptance-criteria.md",
            sourceHash: "source-hash-123"
          }
        ]
      }
    },
    spikeDecision: "pending",
    decisions: []
  });

  assert.equal(valid.ok, true);
  assert.equal(valid.state.taskType, "new-feature");
  assert.deepEqual(valid.state.openQuestions, []);
  assert.deepEqual(valid.state.artifacts["03-test-case.md"]?.dependencies, [
    {
      artifact: "02-acceptance-criteria.md",
      sourceHash: "source-hash-123"
    }
  ]);

  const invalid = validateMethodState({
    schemaVersion: 1,
    feature: "",
    taskType: "launch",
    taskSize: "tiny",
    currentStage: "",
    artifactRoot: ".frenchie/docs/feature/x",
    artifacts: {
      "03-test-case.md": {
        status: "done",
        bodyHash: "",
        dependencies: [
          { artifact: "02-acceptance-criteria.md" },
          { artifact: "", sourceHash: "hash" }
        ]
      }
    }
  });

  assert.equal(invalid.ok, false);
  assert.match(invalid.errors.join("\n"), /feature/);
  assert.match(invalid.errors.join("\n"), /taskType/);
  assert.match(invalid.errors.join("\n"), /taskSize/);
  assert.match(invalid.errors.join("\n"), /artifacts\.03-test-case\.md\.bodyHash/);
  assert.match(invalid.errors.join("\n"), /dependencies\.0\.sourceHash/);
  assert.match(invalid.errors.join("\n"), /dependencies\.1\.artifact/);
});

test("validateMethodState preserves unresolved open questions for gate checks", () => {
  const result = validateMethodState({
    schemaVersion: 1,
    feature: "url-ingest",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "qa-analysis",
    artifactRoot: ".frenchie/docs/feature/url-ingest",
    artifacts: {},
    openQuestions: [
      "Should remote files be scanned before processing?",
      "What should happen when Google token refresh fails?"
    ],
    decisions: []
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.state.openQuestions, [
    "Should remote files be scanned before processing?",
    "What should happen when Google token refresh fails?"
  ]);

  const invalid = validateMethodState({
    ...result.state,
    openQuestions: ["", 123]
  });

  assert.equal(invalid.ok, false);
  assert.match(invalid.errors.join("\n"), /openQuestions\.0/);
  assert.match(invalid.errors.join("\n"), /openQuestions\.1/);
});

test("validatePreImplementReadiness reports unresolved questions and artifact drift", () => {
  const result = validatePreImplementReadiness({
    schemaVersion: 1,
    feature: "url-ingest",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "qa-analysis",
    artifactRoot: ".frenchie/docs/feature/url-ingest",
    artifacts: {
      "01-requirement": { status: "draft", dependencies: [] },
      "02-acceptance-criteria": { status: "draft", dependencies: [] },
      "03-design": { status: "draft", dependencies: [] },
      "04-sa-analysis": { status: "draft", dependencies: [] },
      "05-security-review": { status: "draft", dependencies: [] },
      "06-qa-analysis": { status: "draft", dependencies: [] }
    },
    openQuestions: [
      "Should remote files be scanned before processing?"
    ],
    decisions: []
  });

  assert.equal(result.ok, false);
  assert.match(result.blockers.join("\n"), /open questions/i);
  assert.match(result.blockers.join("\n"), /03-test-case\.md/);
  assert.match(result.blockers.join("\n"), /04-implementation-plan\.md/);
  assert.match(result.blockers.join("\n"), /non-canonical numbered artifacts/i);
  assert.match(result.warnings.join("\n"), /missing \.md extension/i);
});

test("validatePreImplementReadiness explains how to repair invalid state before implement", () => {
  const result = validatePreImplementReadiness({
    feature: "url-and-drive-ingestion",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "sa-analysis",
    artifacts: {
      "01-requirement.md": "present",
      "02-acceptance-criteria.md": "present",
      "03-test-case.md": "present",
      "04-implementation-plan.md": "present"
    },
    openQuestions: [],
    decisions: []
  });

  assert.equal(result.ok, false);
  assert.match(result.blockers.join("\n"), /state\.json is invalid/i);
  assert.match(result.blockers.join("\n"), /repair state\.json/i);
  assert.match(result.blockers.join("\n"), /canonical artifacts/i);
  assert.match(result.blockers.join("\n"), /artifacts\.\{file\}\.status/i);
});

test("validatePreImplementReadiness blocks security review as a standalone Method artifact", () => {
  const readyArtifact = { status: "ready", dependencies: [] };
  const result = validatePreImplementReadiness({
    schemaVersion: 1,
    feature: "url-and-drive-ingestion",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "task-plan",
    artifactRoot: ".frenchie/docs/feature/url-and-drive-ingestion",
    artifacts: {
      "01-requirement.md": readyArtifact,
      "02-acceptance-criteria.md": readyArtifact,
      "03-test-case.md": readyArtifact,
      "04-implementation-plan.md": readyArtifact,
      "security-review.md": readyArtifact
    },
    openQuestions: [],
    decisions: []
  });

  assert.equal(result.ok, false);
  assert.match(result.blockers.join("\n"), /security-review\.md/);
  assert.match(result.blockers.join("\n"), /04-implementation-plan\.md/);
});

test("validatePreImplementReadiness blocks security review artifact keys without md extension", () => {
  const readyArtifact = { status: "ready", dependencies: [] };
  const result = validatePreImplementReadiness({
    schemaVersion: 1,
    feature: "url-and-drive-ingestion",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "task-plan",
    artifactRoot: ".frenchie/docs/feature/url-and-drive-ingestion",
    artifacts: {
      "01-requirement.md": readyArtifact,
      "02-acceptance-criteria.md": readyArtifact,
      "03-test-case.md": readyArtifact,
      "04-implementation-plan.md": readyArtifact,
      "security-review": readyArtifact
    },
    openQuestions: [],
    decisions: []
  });

  assert.equal(result.ok, false);
  assert.match(result.blockers.join("\n"), /security-review/);
  assert.match(result.blockers.join("\n"), /standalone Method artifact/i);
  assert.match(result.warnings.join("\n"), /missing \.md extension/i);
});

test("validatePreImplementReadiness uses task-type specific pre-implement artifacts", () => {
  const readyArtifact = { status: "ready", dependencies: [] };
  const baseState = {
    schemaVersion: 1,
    feature: "maintenance-flow",
    taskSize: "small",
    currentStage: "task-plan",
    artifactRoot: ".frenchie/docs/feature/maintenance-flow",
    openQuestions: [],
    decisions: []
  };

  for (const taskType of ["refactor", "tech-debt", "dep-bump"] as const) {
    const result = validatePreImplementReadiness({
      ...baseState,
      taskType,
      artifacts: {
        "01-requirement.md": readyArtifact
      }
    });

    assert.equal(result.ok, true, `${taskType} should not require AC/test/plan artifacts before /implement`);
  }

  const spike = validatePreImplementReadiness({
    ...baseState,
    taskType: "spike",
    spikeDecision: "pending",
    artifacts: {
      "01-requirement.md": readyArtifact
    }
  });
  assert.equal(spike.ok, true, "spike should not require AC/test artifacts before promotion");

  const hotfix = validatePreImplementReadiness({
    ...baseState,
    taskType: "hotfix",
    artifacts: {
      "01-requirement.md": readyArtifact,
      "02-acceptance-criteria.md": readyArtifact,
      "03-test-case.md": readyArtifact
    }
  });
  assert.equal(hotfix.ok, true, "hotfix should allow SEV4 to skip the implementation plan");

  const newFeature = validatePreImplementReadiness({
    ...baseState,
    taskType: "new-feature",
    artifacts: {
      "01-requirement.md": readyArtifact
    }
  });
  assert.equal(newFeature.ok, false, "new-feature should still require the full pre-implement gate");
  assert.match(newFeature.blockers.join("\n"), /02-acceptance-criteria\.md/);
  assert.match(newFeature.blockers.join("\n"), /03-test-case\.md/);
  assert.match(newFeature.blockers.join("\n"), /04-implementation-plan\.md/);
});

test("validateMethodState requires explicit spike promote/discard/pending decision", () => {
  const pendingSpike = validateMethodState({
    schemaVersion: 1,
    feature: "provider-feasibility",
    taskType: "spike",
    taskSize: "xs",
    currentStage: "run-test",
    artifactRoot: ".frenchie/docs/feature/provider-feasibility",
    artifacts: {},
    spikeDecision: "pending",
    decisions: []
  });

  assert.equal(pendingSpike.ok, true);
  assert.equal(pendingSpike.state.spikeDecision, "pending");

  const promotedSpike = validateMethodState({
    ...pendingSpike.state,
    spikeDecision: "promote"
  });
  assert.equal(promotedSpike.ok, true);
  assert.equal(promotedSpike.state.spikeDecision, "promote");

  const missingDecision = validateMethodState({
    ...pendingSpike.state,
    spikeDecision: undefined
  });
  assert.equal(missingDecision.ok, false);
  assert.match(missingDecision.errors.join("\n"), /spikeDecision/);

  const invalidDecision = validateMethodState({
    ...pendingSpike.state,
    spikeDecision: "ship"
  });
  assert.equal(invalidDecision.ok, false);
  assert.match(invalidDecision.errors.join("\n"), /spikeDecision/);
});

test("validateMethodState rejects corrupt decision records", () => {
  const result = validateMethodState({
    schemaVersion: 1,
    feature: "payment-flow",
    taskType: "new-feature",
    taskSize: "small",
    currentStage: "task-plan",
    artifactRoot: ".frenchie/docs/feature/payment-flow",
    artifacts: {},
    decisions: [
      { at: "", decision: "Proceed", reason: 123 },
      { at: "2026-04-30T00:00:00.000Z" },
      "not-a-decision"
    ]
  });

  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /decisions\.0\.at/);
  assert.match(result.errors.join("\n"), /decisions\.0\.reason/);
  assert.match(result.errors.join("\n"), /decisions\.1\.decision/);
  assert.match(result.errors.join("\n"), /decisions\.2 must be an object/);
  assert.deepEqual(result.state.decisions, []);
});

test("artifact frontmatter parsing preserves Method metadata and hashes body only", () => {
  const artifact = parseMethodArtifact(`---
artifactType: test-case
frenchieMethodVersion: 1
feature: upload-flow
stage: qa-analysis
updatedAt: 2026-04-30T00:00:00.000Z
---

# Test Cases

## Happy Paths

- Upload succeeds.
`);

  assert.equal(artifact.frontmatter.artifactType, "test-case");
  assert.equal(artifact.frontmatter.feature, "upload-flow");
  assert.equal(artifact.body.trim().startsWith("# Test Cases"), true);

  const frontmatterValidation = validateMethodArtifactFrontmatter(artifact.frontmatter, {
    requiredArtifactType: "test-case"
  });
  assert.equal(frontmatterValidation.ok, true);

  const sameBodyNewMetadata = `---
artifactType: test-case
frenchieMethodVersion: 1
feature: upload-flow
stage: qa-analysis
updatedAt: 2026-05-01T00:00:00.000Z
---

${artifact.body}`;

  assert.equal(hashMethodArtifactBody(artifact.raw), hashMethodArtifactBody(sameBodyNewMetadata));
  assert.match(serializeMethodArtifact(artifact), /artifactType: test-case/);
});

test("template resolver falls back to built-in templates when required gate sections are missing", () => {
  const valid = resolveMethodTemplate("03-test-case.md", {
    customTemplate: `---
artifactType: test-case
frenchieMethodVersion: 1
feature: sample
stage: qa-analysis
updatedAt: 2026-04-30T00:00:00.000Z
---

# Test Cases

## Happy Paths
## Edge Cases
## Negative Cases
## Permission / Role Cases
## Validation Cases
## Automation Targets
## Expected Results
`
  });

  assert.equal(valid.source, "custom");
  assert.equal(valid.warnings.length, 0);

  const fallback = resolveMethodTemplate("03-test-case.md", {
    customTemplate: "# Test Cases\n\n## Happy Paths\n",
    fallbackToBuiltIn: true
  });

  assert.equal(fallback.source, "built-in");
  assert.match(fallback.template, /## Negative Cases/);
  assert.match(fallback.template, /frenchieMethodVersion: 1/);
  assert.match(fallback.warnings.join("\n"), /missing required sections/i);

  const implementationFallback = resolveMethodTemplate("04-implementation-plan.md", {
    customTemplate: `---
artifactType: implementation-plan
frenchieMethodVersion: 1
feature: sample
stage: sa-analysis
updatedAt: 2026-04-30T00:00:00.000Z
---

# Implementation Plan

## Requirement Summary
`,
    fallbackToBuiltIn: true
  });

  assert.equal(implementationFallback.source, "built-in");
  assert.match(implementationFallback.template, /stage: sa-analysis/);
  assert.match(implementationFallback.template, /## Current System Context/);
  assert.match(implementationFallback.template, /## Step-by-Step Plan/);

  const reportFallback = resolveMethodTemplate("06-test-report.md", {
    customTemplate: `---
artifactType: test-report
frenchieMethodVersion: 1
feature: sample
stage: run-test
updatedAt: 2026-04-30T00:00:00.000Z
---

# Test Report
`,
    fallbackToBuiltIn: true
  });

  assert.equal(reportFallback.source, "built-in");
  assert.match(reportFallback.template, /## Pass \/ Fail/);
  assert.match(reportFallback.template, /## Remaining Risks/);
});

test("template resolver ships built-in fallbacks for every Method artifact", () => {
  const templates = [
    ["00-source-context.md", "source-context", "## Existing Behavior"],
    ["01-requirement.md", "requirement", "## Scope Out"],
    ["02-acceptance-criteria.md", "acceptance-criteria", "## Traceability Notes"],
    ["03-test-case.md", "test-case", "## Negative Cases"],
    ["04-implementation-plan.md", "implementation-plan", "## Step-by-Step Plan"],
    ["05-design.md", "design", "## Accessibility"],
    ["06-test-report.md", "test-report", "## Remaining Risks"],
    ["07-walkthrough.md", "walkthrough", "## AC Verification"],
    ["08-review-report.md", "review-report", "## Quality Score"],
    ["09-release-checklist.md", "release-checklist", "## Approval"],
    ["10-postmortem.md", "postmortem", "## Root Cause"],
    ["11-implementer-handoff.md", "implementer-handoff", "## Hard Rules"]
  ];

  for (const [filename, artifactType, expectedSection] of templates) {
    const resolved = resolveMethodTemplate(filename);
    assert.equal(resolved.source, "built-in", `${filename} should resolve to a built-in fallback`);
    assert.match(resolved.template, new RegExp(`artifactType:\\s*${artifactType}`));
    assert.match(resolved.template, new RegExp(expectedSection.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    const fallback = resolveMethodTemplate(filename, {
      customTemplate: "---\nartifactType: wrong\nfrenchieMethodVersion: 1\n---\n\n# Too small\n",
      fallbackToBuiltIn: true
    });
    assert.equal(fallback.source, "built-in", `${filename} should fall back when a custom template is incomplete`);
    assert.notEqual(fallback.template.trim(), "", `${filename} built-in fallback must not be empty`);
    assert.notEqual(fallback.warnings.length, 0, `${filename} should explain why it fell back`);
  }
});

test("built-in templates match the shipped template files", () => {
  const templatesDirectory = resolve(import.meta.dirname, "..", "method", "templates");
  const names = [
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
  ];

  for (const name of names) {
    const resolved = resolveMethodTemplate(name);
    assert.equal(resolved.source, "built-in", `${name} should resolve to a built-in template`);
    assert.equal(
      resolved.template,
      readFileSync(join(templatesDirectory, name), "utf8"),
      `${name} built-in string should equal the shipped template file`
    );
  }
});

test("validatePreImplementReadiness does not require or block the Implementer handoff", () => {
  const readyArtifact = { status: "ready", dependencies: [] };
  const baseState = {
    schemaVersion: 1,
    feature: "lead-implementer-flow",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "task-plan",
    artifactRoot: ".frenchie/docs/feature/lead-implementer-flow",
    openQuestions: [],
    decisions: []
  };
  const requiredArtifacts = {
    "01-requirement.md": readyArtifact,
    "02-acceptance-criteria.md": readyArtifact,
    "03-test-case.md": readyArtifact,
    "04-implementation-plan.md": readyArtifact
  };

  const withHandoff = validatePreImplementReadiness({
    ...baseState,
    artifacts: { ...requiredArtifacts, "11-implementer-handoff.md": readyArtifact }
  });
  assert.equal(withHandoff.ok, true, withHandoff.blockers.join("\n"));
  assert.doesNotMatch(withHandoff.blockers.join("\n"), /11-implementer-handoff/);

  const withoutHandoff = validatePreImplementReadiness({ ...baseState, artifacts: requiredArtifacts });
  assert.equal(withoutHandoff.ok, true, withoutHandoff.blockers.join("\n"));
});

test("validatePreImplementReadiness accepts an away-mode deferral and blocks a still-open question", () => {
  const readyArtifact = { status: "ready", dependencies: [] };
  const baseState = {
    schemaVersion: 1,
    feature: "away-mode-flow",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "task-plan",
    artifactRoot: ".frenchie/docs/feature/away-mode-flow",
    artifacts: {
      "01-requirement.md": readyArtifact,
      "02-acceptance-criteria.md": readyArtifact,
      "03-test-case.md": readyArtifact,
      "04-implementation-plan.md": readyArtifact
    }
  };
  const question = "Which paid service should we use?";

  const deferred = validatePreImplementReadiness({
    ...baseState,
    openQuestions: [],
    decisions: [
      {
        at: "2026-12-08T00:00:00Z",
        decision: `away-mode: deferred question ${question}; handoff excludes the paid-service wiring`,
        reason: "owner unavailable"
      }
    ]
  });
  assert.equal(deferred.ok, true, deferred.blockers.join("\n"));

  const stillOpen = validatePreImplementReadiness({
    ...baseState,
    openQuestions: [question],
    decisions: []
  });
  assert.equal(stillOpen.ok, false);
  assert.match(stillOpen.blockers.join("\n"), /open questions/i);
});
