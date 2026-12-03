export const SKILL_PACKAGE_NAME = "@lab94/frenchie";
export const MCP_SERVER_NAME = "frenchie-mcp";
export const MCP_SERVER_VERSION = "0.7.0";
export const MCP_REGISTRY_NAME = "io.github.Lab94/frenchie-skill";

export const FRENCHIE_KIT_COMMANDS = [
  "/ocr <file>",
  "/transcribe <file>",
  "/extract <file>",
  "/generate-image <prompt>",
  "/frenchie-status"
] as const;

export const SKILL_COMMANDS = FRENCHIE_KIT_COMMANDS;

const TIER_1_METHOD_COMMANDS = [
  "/frenchie-method",
  "/method-check",
  "/redo",
  "/prepare-feature",
  "/documenting-code",
  "/requirement",
  "/qa-analysis",
  "/test-case",
  "/design",
  "/security-review",
  "/sa-analysis",
  "/implementation-plan",
  "/task-plan",
  "/implement",
  "/run-test",
  "/walkthrough",
  "/create-pr",
  "/pr-review",
  "/review-pr",
  "/quality-score",
  "/fix-review",
  "/systematic-debug",
  "/debug",
  "/fix-bug",
  "/release-check",
  "/release",
  "/job-done"
] as const;

const PRD_METHOD_COMMANDS = [
  "/refine-requirement",
  "/user-story",
  "/scope-check",
  "/open-questions",
  "/stakeholder-summary",
  "/impact-analysis",
  "/api-design",
  "/db-design",
  "/architecture-review",
  "/risk-analysis",
  "/regression-test",
  "/e2e-scenario",
  "/test-data",
  "/bug-repro",
  "/write-unit-test",
  "/update-docs",
  "/performance-review",
  "/rollback-plan",
  "/changelog",
  "/incident-report",
  "/postmortem"
] as const;

export const FRENCHIE_METHOD_COMMANDS = [
  ...TIER_1_METHOD_COMMANDS,
  ...PRD_METHOD_COMMANDS
] as const;

export const FRENCHIE_METHOD_COMMAND_ALIASES = {
  "/frenchie-method": [],
  "/method-check": ["/frenchie-method-check"],
  "/redo": ["/frenchie-redo"],
  "/prepare-feature": ["/frenchie-prepare-feature"],
  "/documenting-code": ["/frenchie-documenting-code"],
  "/requirement": ["/frenchie-requirement"],
  "/qa-analysis": ["/test-case", "/frenchie-qa-analysis", "/frenchie-test-case"],
  "/test-case": ["/frenchie-test-case"],
  "/design": ["/frenchie-design"],
  "/security-review": ["/frenchie-security-review"],
  "/sa-analysis": ["/implementation-plan", "/frenchie-sa-analysis", "/frenchie-implementation-plan"],
  "/implementation-plan": ["/frenchie-implementation-plan"],
  "/task-plan": ["/frenchie-task-plan"],
  "/implement": ["/frenchie-implement"],
  "/run-test": ["/frenchie-run-test"],
  "/walkthrough": ["/frenchie-walkthrough"],
  "/create-pr": ["/frenchie-create-pr"],
  "/pr-review": ["/review-pr", "/frenchie-pr-review", "/frenchie-review-pr"],
  "/review-pr": ["/frenchie-review-pr"],
  "/quality-score": ["/frenchie-quality-score"],
  "/fix-review": ["/frenchie-fix-review"],
  "/systematic-debug": ["/debug", "/fix-bug", "/frenchie-systematic-debug", "/frenchie-debug", "/frenchie-fix-bug"],
  "/debug": ["/frenchie-debug"],
  "/fix-bug": ["/frenchie-fix-bug"],
  "/release-check": ["/frenchie-release-check"],
  "/release": ["/frenchie-release"],
  "/job-done": ["/frenchie-job-done"],
  "/refine-requirement": ["/frenchie-refine-requirement"],
  "/user-story": ["/frenchie-user-story"],
  "/scope-check": ["/frenchie-scope-check"],
  "/open-questions": ["/frenchie-open-questions"],
  "/stakeholder-summary": ["/frenchie-stakeholder-summary"],
  "/impact-analysis": ["/frenchie-impact-analysis"],
  "/api-design": ["/frenchie-api-design"],
  "/db-design": ["/frenchie-db-design"],
  "/architecture-review": ["/frenchie-architecture-review"],
  "/risk-analysis": ["/frenchie-risk-analysis"],
  "/regression-test": ["/frenchie-regression-test"],
  "/e2e-scenario": ["/frenchie-e2e-scenario"],
  "/test-data": ["/frenchie-test-data"],
  "/bug-repro": ["/frenchie-bug-repro"],
  "/write-unit-test": ["/frenchie-write-unit-test"],
  "/update-docs": ["/frenchie-update-docs"],
  "/performance-review": ["/frenchie-performance-review"],
  "/rollback-plan": ["/frenchie-rollback-plan"],
  "/changelog": ["/frenchie-changelog"],
  "/incident-report": ["/frenchie-incident-report"],
  "/postmortem": ["/frenchie-postmortem"]
} as const;

export const SKILL_ASSET_FILES = {
  instructions: "instructions.md",
  commands: "commands.md",
  config: "config.md",
  readme: "README.md",
  methodReadme: "method/README.md"
} as const;
