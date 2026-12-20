import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import {
  FRENCHIE_KIT_COMMANDS,
  FRENCHIE_METHOD_COMMAND_ALIASES,
  FRENCHIE_METHOD_COMMANDS,
  MCP_REGISTRY_NAME,
  SKILL_ASSET_FILES,
  SKILL_COMMANDS,
  SKILL_PACKAGE_NAME
} from "../src/index.ts";

const packageDirectory = resolve(import.meta.dirname, "..");
const repoRoot = existsSync(join(packageDirectory, "server.json"))
  ? packageDirectory
  : resolve(packageDirectory, "..", "..");

function walkTsFiles(root: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(root)) {
    const fullPath = join(root, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...walkTsFiles(fullPath));
    } else if (entry.endsWith(".ts")) {
      files.push(fullPath);
    }
  }
  return files;
}

test("exports stable skill metadata and command list", () => {
  assert.equal(SKILL_PACKAGE_NAME, "@lab94/frenchie");
  assert.deepEqual(FRENCHIE_KIT_COMMANDS, [
    "/ocr <file>",
    "/transcribe <file>",
    "/extract <file>",
    "/generate-image <prompt>",
    "/frenchie-status"
  ]);
  assert.deepEqual(SKILL_COMMANDS, FRENCHIE_KIT_COMMANDS);
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/frenchie-method"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/method-check"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/qa-analysis"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/test-case"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/run-test"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/refine-requirement"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/api-design"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/rollback-plan"));
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/changelog"));
  assert.deepEqual(FRENCHIE_METHOD_COMMAND_ALIASES["/qa-analysis"], ["/test-case", "/frenchie-qa-analysis", "/frenchie-test-case"]);
  assert.deepEqual(FRENCHIE_METHOD_COMMAND_ALIASES["/test-case"], ["/frenchie-test-case"]);
  assert.deepEqual(FRENCHIE_METHOD_COMMAND_ALIASES["/frenchie-method"], []);
  assert.equal(
    Object.values(FRENCHIE_METHOD_COMMAND_ALIASES).some((aliases) => aliases.includes("/frenchie-frenchie-method")),
    false,
    "/frenchie-frenchie-method is redundant and should not be advertised or installed"
  );
  assert.equal(
    Object.values(FRENCHIE_METHOD_COMMAND_ALIASES).some((aliases) => aliases.includes("/frenchie")),
    false,
    "/frenchie must remain the Kit entrypoint, not a Method alias"
  );
  for (const command of FRENCHIE_METHOD_COMMANDS) {
    if (command === "/frenchie-method") continue;
    const aliases = FRENCHIE_METHOD_COMMAND_ALIASES[command as keyof typeof FRENCHIE_METHOD_COMMAND_ALIASES] ?? [];
    assert.ok(
      aliases.includes(`/frenchie-${command.slice(1)}`),
      `${command} must expose prefixed alias /frenchie-${command.slice(1)}`
    );
  }
  assert.equal(SKILL_ASSET_FILES.instructions, "instructions.md");
  assert.equal(SKILL_ASSET_FILES.commands, "commands.md");
  assert.equal(SKILL_ASSET_FILES.config, "config.md");
  assert.equal(SKILL_ASSET_FILES.readme, "README.md");
  assert.equal(SKILL_ASSET_FILES.methodReadme, "method/README.md");
});

test("kit slash command docs route HTTPS and Drive URLs through source_url", () => {
  for (const commandName of ["ocr", "transcribe", "extract"]) {
    const commandDoc = readFileSync(
      join(packageDirectory, "skills", "frenchie", "commands", `${commandName}.md`),
      "utf8"
    );

    assert.match(
      commandDoc,
      /source_url/,
      `${commandName} command should tell agents to pass URL and Drive inputs as source_url`
    );
    assert.match(
      commandDoc,
      /https:\/\/|Drive/i,
      `${commandName} command should explicitly cover URL or Drive link arguments`
    );
  }
});

test("ships markdown assets and export entries for downstream consumers", () => {
  const packageJson = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as {
    files?: string[];
    exports?: Record<string, unknown>;
  };

  for (const assetFile of Object.values(SKILL_ASSET_FILES)) {
    assert.equal(existsSync(join(packageDirectory, assetFile)), true, `${assetFile} should exist`);
    assert.equal(packageJson.exports?.[`./${assetFile}`], `./${assetFile}`);
  }
  for (const assetFile of ["instructions.md", "commands.md", "config.md", "README.md", "MIGRATION.md"]) {
    assert.ok(packageJson.files?.includes(assetFile), `${assetFile} should be listed in package files`);
  }
  assert.ok(packageJson.files?.includes("method"), "Method assets should ship in the npm package");
  assert.equal(packageJson.exports?.["./method/*"], "./method/*");

  // mcp-runtime subpath export points at the dist bundle so workspace consumers (apps/mcp) resolve it.
  const mcpRuntimeExport = packageJson.exports?.["./mcp-runtime"] as Record<string, string> | undefined;
  assert.ok(mcpRuntimeExport, "mcp-runtime subpath export should exist");
  assert.equal(mcpRuntimeExport?.import, "./dist/mcp-runtime.js");
  assert.equal(mcpRuntimeExport?.require, "./dist/mcp-runtime.cjs");
});

test("npm publish metadata points only at public surfaces", () => {
  // The monorepo (Lab94/frenchie) is private, but packages/skill/ is synced
  // on every release to the public mirror Lab94/frenchie-skill so PulseMCP
  // and Smithery reviewers can inspect real source (see CLAUDE.md rule #6).
  // Metadata contract:
  //   - `repository` points at the PUBLIC mirror, so npmjs.com's "Repository"
  //     link lands on a real repo rather than a 404 on the private monorepo.
  //   - `bugs.url` stays on getfrenchie.dev/docs/troubleshooting — CLAUDE.md
  //     rule #2 keeps issue-tracker surfaces within the product domain, and
  //     directory reviewers key on `repository` anyway.
  //   - `license` is MIT, matching the public mirror's LICENSE file.
  const packageJson = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as {
    description?: string;
    homepage?: string;
    license?: string;
    publishConfig?: { access?: string };
    repository?: { type?: string; url?: string };
    bugs?: { url?: string };
    mcpName?: string;
    keywords?: string[];
  };

  // Description retains "stdio MCP server" so existing discovery signals stay
  // intact, but now also signals the broader capability surface (multimodal,
  // OCR+transcription today, image generation and more rolling out).
  assert.match(packageJson.description ?? "", /stdio MCP server/i);
  assert.match(packageJson.description ?? "", /multimodal|image generation/i, "description should signal the broader capability surface, not just OCR/transcription");
  assert.equal(packageJson.homepage, "https://www.getfrenchie.dev/");
  assert.equal(packageJson.publishConfig?.access, "public");
  assert.equal(packageJson.license, "MIT");
  assert.equal(packageJson.repository?.type, "git");
  assert.equal(
    packageJson.repository?.url,
    "git+https://github.com/Lab94/frenchie-skill.git",
    "repository.url must point at the public mirror Lab94/frenchie-skill — never the private monorepo Lab94/frenchie"
  );
  // bugs.url points at /docs/troubleshooting (a page that actually exists
  // in the frontend) rather than the mirror's issues URL. External users
  // who click "Report issues" on npmjs.com land on the symptom-first fix
  // guide immediately instead of hopping out to GitHub.
  assert.equal(packageJson.bugs?.url, "https://getfrenchie.dev/docs/troubleshooting");

  // mcpName is required by the Official MCP Registry for npm verification —
  // it lets the registry tie the published package back to server.json.
  // We use the `io.github.<owner>/<repo>` form because the Official Registry
  // verifies ownership via the GitHub repository named here (Lab94/frenchie-skill
  // is the public mirror submitted to directories). Using a `io.getfrenchie/*`
  // reverse-DNS form would require DNS-based verification of getfrenchie.dev
  // (not yet wired), so GitHub auth is the verifiable path today.
  assert.equal(packageJson.mcpName, "io.github.Lab94/frenchie-skill");

  // Keywords must cover current capability surface (OCR, transcription) AND
  // signal the broader multimodal direction so directory search picks up
  // discovery terms beyond the file-to-Markdown framing.
  const keywords = packageJson.keywords ?? [];
  for (const required of ["mcp", "ocr", "transcription", "multimodal", "markdown"]) {
    assert.ok(keywords.includes(required), `keywords must include "${required}" — got: ${keywords.join(", ")}`);
  }
});

test("server.json version fields stay locked to packages/skill/package.json", () => {
  // The Official MCP Registry reads server.json at submission time. If any
  // of its three version references (root `version`, `packages[0].version`,
  // and the `@lab94/frenchie@<ver>` embedded in runtimeArguments) drift from
  // the npm tarball's version, the registry ships metadata that does not
  // match the package being installed. Since server.json lives at the repo
  // root but the release tag keys on packages/skill/package.json, the only
  // safe invariant is: all four versions are equal. The publish workflow
  // also verifies the tag matches packages/skill/package.json version, so
  // this test closes the loop — any drift fails CI before a tag is ever
  // pushed.
  const serverJsonPath = join(repoRoot, "server.json");
  assert.ok(existsSync(serverJsonPath), `server.json must exist at the monorepo root (${serverJsonPath})`);

  const serverJson = JSON.parse(readFileSync(serverJsonPath, "utf8")) as {
    version?: string;
    packages?: Array<{
      identifier?: string;
      version?: string;
      runtimeArguments?: Array<{ type?: string; value?: string }>;
    }>;
  };
  const pkg = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as {
    version?: string;
  };
  const skillVersion = pkg.version;
  assert.ok(skillVersion, "packages/skill/package.json must have a version");

  assert.equal(
    serverJson.version,
    skillVersion,
    `server.json.version (${serverJson.version}) must match packages/skill/package.json.version (${skillVersion})`
  );

  const npmPackageEntry = serverJson.packages?.find((p) => p.identifier === "@lab94/frenchie");
  assert.ok(npmPackageEntry, "server.json.packages must include an entry for @lab94/frenchie");
  assert.equal(
    npmPackageEntry?.version,
    skillVersion,
    `server.json.packages[@lab94/frenchie].version (${npmPackageEntry?.version}) must match package.json.version (${skillVersion})`
  );

  // runtimeArguments must pin the version-tagged package spec — unpinned
  // would let npx serve a stale cached bundle on the reviewer's machine
  // (the same class of bug that shipped in 0.3.0).
  const args = npmPackageEntry?.runtimeArguments ?? [];
  const pinnedSpec = `@lab94/frenchie@${skillVersion}`;
  assert.ok(
    args.some((a) => a.value === pinnedSpec),
    `server.json runtimeArguments must contain the pinned package spec "${pinnedSpec}". Found args: ${JSON.stringify(args)}`
  );
});

test("skill ships a LICENSE file and lists it in package files", () => {
  const licensePath = join(packageDirectory, "LICENSE");
  assert.ok(existsSync(licensePath), "packages/skill/LICENSE must exist so it ships in the npm tarball");
  const license = readFileSync(licensePath, "utf8");
  assert.match(license, /MIT License/);
  assert.match(license, /LAB94 Co\., Ltd\./);

  const packageJson = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as {
    files?: string[];
  };
  assert.ok(
    packageJson.files?.includes("LICENSE"),
    "LICENSE must appear in package.json files array"
  );
});

test("README leads with the stdio install command and keeps the HTTP fallback section", () => {
  const readme = readFileSync(join(packageDirectory, "README.md"), "utf8");

  assert.match(readme, /https:\/\/getfrenchie\.dev\/brand\/frenchie-readme-wordmark\.svg/);
  assert.match(readme, /Frenchie — your agent's best friend\./);
  assert.match(readme, /npx @lab94\/frenchie login/);
  assert.match(readme, /npx @lab94\/frenchie install --api-key/);
  assert.match(readme, /npx @lab94\/frenchie install/);
  assert.match(readme, /Frenchie Kit/i);
  assert.match(readme, /Frenchie Method/i);
  assert.match(readme, /\/frenchie-method/);
  assert.doesNotMatch(readme, /\/frenchie\s+is an alias for Method/i);
  assert.match(readme, /--agent antigravity\s+--global --api-key/);
  assert.match(readme, /image generation/i);
  assert.match(readme, /generate_image/);
  assert.match(readme, /20 credits per image/i);
  assert.match(readme, /Hosted agents/);
  assert.match(readme, /https:\/\/mcp\.getfrenchie\.dev/);
  assert.match(readme, /support@getfrenchie\.dev/);
});

test("README documents canonical extraction credit pricing", () => {
  const readme = readFileSync(join(packageDirectory, "README.md"), "utf8");

  assert.match(readme, /DOCX\s+0\.5 credits? per page/i);
  assert.match(readme, /XLSX\s+0\.5 credits? per sheet/i);
  assert.match(readme, /CSV\/TSV\s+0\.5 credits? per file/i);
  assert.match(readme, /PPTX\s+1 credit per slide/i);
  assert.doesNotMatch(readme, /0\.25 credits? per page/i);
  assert.doesNotMatch(readme, /0\.01 credits? per row/i);
  assert.doesNotMatch(readme, /0\.5 credits? per slide/i);
});

test("package metadata and registry files advertise the current capability set", () => {
  const packageJson = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as {
    description?: string;
    files?: string[];
    keywords?: string[];
    mcpName?: string;
    version?: string;
  };
  const smithery = readFileSync(join(packageDirectory, "smithery.yaml"), "utf8");
  const serverJson = JSON.parse(
    readFileSync(join(repoRoot, "server.json"), "utf8")
  ) as {
    $schema?: string;
    name?: string;
    title?: string;
    description?: string;
    version?: string;
    packages?: Array<{
      identifier?: string;
      version?: string;
      runtimeArguments?: Array<{ value?: string }>;
    }>;
  };

  assert.equal(packageJson.mcpName, MCP_REGISTRY_NAME);
  assert.match(packageJson.description ?? "", /stdio MCP server/i);
  assert.match(packageJson.description ?? "", /image generation/i);
  assert.ok(packageJson.files?.includes("smithery.yaml"));
  assert.ok(existsSync(join(packageDirectory, "smithery.yaml")));
  assert.ok(packageJson.keywords?.includes("multimodal"));
  assert.ok(packageJson.keywords?.includes("image-generation"));
  assert.ok(packageJson.keywords?.includes("text-to-image"));

  assert.equal(
    serverJson.$schema,
    "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json"
  );
  assert.match(smithery, /image generation/i);
  assert.match(smithery, /@lab94\/frenchie@latest/);
  assert.match(smithery, /text-to-image/i);

  const npmPackage = serverJson.packages?.find((entry) => entry.identifier === "@lab94/frenchie");
  assert.equal(serverJson.name, MCP_REGISTRY_NAME);
  assert.equal(serverJson.title, "Frenchie");
  assert.match(serverJson.description ?? "", /image generation/i);
  assert.ok(
    (serverJson.description ?? "").length <= 100,
    "Official MCP Registry server.json descriptions must stay within 100 characters"
  );
  assert.equal(serverJson.version, packageJson.version);
  assert.equal(npmPackage?.version, packageJson.version);
  assert.deepEqual(
    (npmPackage?.runtimeArguments ?? []).map((argument) => argument.value),
    ["-y", `@lab94/frenchie@${packageJson.version}`, "mcp"]
  );
});


test("published skill docs stay transport-aware and document both stdio and HTTP", () => {
  const packageInstructions = readFileSync(join(packageDirectory, "instructions.md"), "utf8");
  const packageCommands = readFileSync(join(packageDirectory, "commands.md"), "utf8");
  const skillInstructions = readFileSync(join(packageDirectory, "skills", "frenchie", "SKILL.md"), "utf8");
  const ocrCommand = readFileSync(
    join(packageDirectory, "skills", "frenchie", "commands", "ocr.md"),
    "utf8"
  );
  const transcriptionCommand = readFileSync(
    join(packageDirectory, "skills", "frenchie", "commands", "transcribe.md"),
    "utf8"
  );
  const config = readFileSync(join(packageDirectory, "config.md"), "utf8");

  // HTTP rules must survive — web/sandbox agents still use HTTP mode.
  assert.match(packageInstructions, /NEVER send `file_path`/);
  assert.match(packageCommands, /NEVER send `file_path`/);
  assert.match(packageInstructions, /HTTP mode MUST persist the final Markdown to `\.frenchie\/\{name\}\/result\.md`/);
  assert.match(skillInstructions, /upload_file/);
  assert.match(skillInstructions, /NEVER send `file_path`/);
  assert.match(ocrCommand, /NEVER send `file_path`/);
  assert.match(transcriptionCommand, /NEVER send `file_path`/);
  assert.match(config, /https:\/\/mcp\.getfrenchie\.dev/);

  // HTTP slash-command docs must stay on the MCP tool contract, not the raw REST presign route.
  assert.match(packageCommands, /Call the `upload_file` MCP tool/);
  assert.doesNotMatch(packageCommands, /POST https:\/\/api\.getfrenchie\.dev\/uploads\/presign/);
  assert.match(ocrCommand, /Call `upload_file`/);
  assert.match(transcriptionCommand, /Call `upload_file`/);

  // Stdio docs must reflect the actual metadata-only contract.
  assert.match(packageInstructions, /metadata-only/i);
  assert.match(packageInstructions, /savedTo/);
  assert.doesNotMatch(packageInstructions, /return the Markdown directly because the local MCP server already saved/i);
  assert.doesNotMatch(packageInstructions, /return the Markdown transcript directly because the local MCP server already saved/i);
  assert.match(ocrCommand, /savedTo/);
  assert.match(transcriptionCommand, /savedTo/);
  assert.doesNotMatch(ocrCommand, /return the Markdown after the tool finishes/i);
  assert.doesNotMatch(transcriptionCommand, /return the Markdown transcript after the tool finishes/i);

  // New stdio-first wording should be present in the canonical skill.
  assert.match(skillInstructions, /stdio/);
  // Example configs in config.md must show a pinned package spec so users who
  // hand-copy the example don't end up with npx serving a stale cached bundle.
  assert.match(config, /\[\"-y\", \"@lab94\/frenchie@\d+\.\d+\.\d+\", \"mcp\"\]/);
});

test("package tooling surface does not expose image provider or model names", () => {
  const toolsSource = readFileSync(join(packageDirectory, "src", "mcp", "tools.ts"), "utf8");
  const publicDocs = [
    readFileSync(join(packageDirectory, "commands.md"), "utf8"),
    readFileSync(join(packageDirectory, "instructions.md"), "utf8")
  ].join("\n");

  assert.doesNotMatch(toolsSource, /gpt-image/i);
  assert.doesNotMatch(toolsSource, /provider prompt/i);
  assert.doesNotMatch(toolsSource, /model auto/i);
  assert.doesNotMatch(toolsSource, /Mistral/i);
  assert.doesNotMatch(publicDocs, /gpt-image|provider prompt|public model/i);
});

test("login browser opening avoids shell-based Windows URL launch", () => {
  const installerSource = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");

  assert.match(installerSource, /parseTrustedDeviceLoginUrl/);
  assert.match(installerSource, /hostname !== "getfrenchie\.dev"/);
  assert.doesNotMatch(installerSource, /\["\/c",\s*"start"/);
});

test("Method docs include PRD routing, output contracts, gates, and production-depth references", () => {
  const commands = readFileSync(join(packageDirectory, "commands.md"), "utf8");
  const methodSkill = readFileSync(join(packageDirectory, "skills", "frenchie-method", "SKILL.md"), "utf8");
  const orchestrator = readFileSync(join(packageDirectory, "method", "commands", "frenchie-method.md"), "utf8");
  const prepareFeature = readFileSync(join(packageDirectory, "method", "commands", "prepare-feature.md"), "utf8");
  const releaseCheck = readFileSync(join(packageDirectory, "method", "commands", "release-check.md"), "utf8");
  const prReview = readFileSync(join(packageDirectory, "method", "commands", "pr-review.md"), "utf8");
  const systematicDebug = readFileSync(join(packageDirectory, "method", "commands", "systematic-debug.md"), "utf8");
  const release = readFileSync(join(packageDirectory, "method", "commands", "release.md"), "utf8");
  const testCaseTemplate = readFileSync(join(packageDirectory, "method", "templates", "03-test-case.md"), "utf8");
  const implementationTemplate = readFileSync(join(packageDirectory, "method", "templates", "04-implementation-plan.md"), "utf8");
  const testReportTemplate = readFileSync(join(packageDirectory, "method", "templates", "06-test-report.md"), "utf8");
  const requirementsSkill = readFileSync(join(packageDirectory, "method", "skills", "pm-ba", "requirements.md"), "utf8");
  const qaSkill = readFileSync(join(packageDirectory, "method", "skills", "qa", "test-design.md"), "utf8");
  const tddReference = readFileSync(join(packageDirectory, "method", "references", "tdd-and-test-design.md"), "utf8");
  const uxReference = readFileSync(join(packageDirectory, "method", "references", "ux-design-and-accessibility.md"), "utf8");
  const architectureReference = readFileSync(join(packageDirectory, "method", "references", "architecture-analysis.md"), "utf8");
  const reviewRubric = readFileSync(join(packageDirectory, "method", "references", "review-rubric.md"), "utf8");
  const releaseReference = readFileSync(join(packageDirectory, "method", "references", "release-readiness.md"), "utf8");
  const debuggingReference = readFileSync(join(packageDirectory, "method", "references", "systematic-debugging.md"), "utf8");
  const debuggingSkill = readFileSync(join(packageDirectory, "method", "skills", "debugging", "root-cause.md"), "utf8");
  const securityReference = readFileSync(join(packageDirectory, "method", "references", "security-review-frameworks.md"), "utf8");

  for (const command of ["/refine-requirement", "/user-story", "/api-design", "/rollback-plan", "/changelog", "/incident-report"]) {
    assert.match(commands, new RegExp(command.replace("/", "\\/")));
  }
  for (const maturity of ["production-depth", "template-backed", "alias/wrapper", "future deep specialization"]) {
    assert.match(commands, new RegExp(maturity));
  }
  for (const command of ["/refine-requirement", "/frenchie-refine-requirement", "/api-design", "/frenchie-api-design", "/postmortem", "/frenchie-postmortem"]) {
    assert.match(methodSkill, new RegExp(command.replace("/", "\\/")));
  }

  for (const heading of [
    "Task Classification",
    "Task Size",
    "Selected Workflow",
    "Current State",
    "Missing Artifacts",
    "Stale Artifacts",
    "Security Risk",
    "Quality Gates",
    "Human Approval Needed?",
    "Next Actions",
    "Next Skill"
  ]) {
    assert.match(orchestrator, new RegExp(`## ${heading.replace("?", "\\?")}`));
  }

  assert.match(prepareFeature, /deterministic suffix/i);
  assert.match(prepareFeature, /nested worktree/i);
  assert.match(prepareFeature, /git worktree prune/i);
  assert.match(prepareFeature, /nested repository/i);
  assert.match(prepareFeature, /filesystem failure/i);
  assert.match(prepareFeature, /branch defaults/i);

  assert.match(release, /release-check/i);
  assert.match(release, /taskType: spike/i);
  assert.match(release, /merge may deploy/i);
  assert.match(release, /09-release-checklist\.md/i);
  assert.match(release, /does not remove worktrees/i);
  for (const releaseCheckSection of [
    "CI/CD Status",
    "Tests",
    "Migrations",
    "Environment Variables",
    "Feature Flags",
    "Rollback",
    "Deploy Note",
    "Changelog",
    "Monitoring / Logging",
    "Risks",
    "Approval"
  ]) {
    assert.match(releaseCheck, new RegExp(releaseCheckSection));
  }
  assert.match(releaseCheck, /09-release-checklist\.md/);
  assert.match(releaseCheck, /Output Contract/);

  for (const scoring of ["Correctness 35%", "Code Quality 25%", "Test Coverage 20%", "Security 10%", "Documentation 10%"]) {
    assert.match(prReview, new RegExp(scoring));
    assert.match(reviewRubric, new RegExp(scoring));
  }
  assert.match(reviewRubric, /Decision Thresholds/);
  for (const threshold of ["90-100 Excellent", "80-89 Approved", "60-79 Request Changes", "<60 Rework"]) {
    assert.match(prReview, new RegExp(threshold));
    assert.match(reviewRubric, new RegExp(threshold));
  }

  for (const required of [
    "frenchieMethodVersion: 1",
    "feature:",
    "stage:",
    "updatedAt:",
    "## Happy Paths",
    "## Edge Cases",
    "## Negative Cases",
    "## Permission / Role Cases",
    "## Validation Cases",
    "## Automation Targets",
    "## Expected Results"
  ]) {
    assert.match(testCaseTemplate, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  for (const required of [
    "stage: sa-analysis",
    "## Requirement Summary",
    "## Current System Context",
    "## Proposed Solution",
    "## Impacted Modules",
    "## API Changes",
    "## Database Changes",
    "## Data Flow",
    "## Security",
    "## Performance",
    "## Risks",
    "## Step-by-Step Plan"
  ]) {
    assert.match(implementationTemplate, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  for (const required of [
    "## Pass / Fail",
    "## Output Summary",
    "## Failed Cases",
    "## Manual Validation",
    "## Remaining Risks"
  ]) {
    assert.match(testReportTemplate, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }

  assert.match(requirementsSkill, /INVEST/i);
  assert.match(requirementsSkill, /MoSCoW/i);
  assert.match(requirementsSkill, /acceptance criteria/i);
  assert.match(qaSkill, /boundary value/i);
  assert.match(qaSkill, /decision table/i);
  assert.match(qaSkill, /risk-based/i);
  assert.match(tddReference, /test pyramid/i);
  assert.match(tddReference, /Given\/When\/Then/i);
  assert.match(tddReference, /mutation/i);
  assert.match(uxReference, /WCAG/i);
  assert.match(uxReference, /keyboard/i);
  assert.match(uxReference, /screen reader/i);
  assert.match(architectureReference, /C4/i);
  assert.match(architectureReference, /ADR/i);
  assert.match(architectureReference, /rollback/i);
  assert.match(releaseReference, /feature flags/i);
  assert.match(releaseReference, /migration/i);
  assert.match(releaseReference, /monitoring/i);
  for (const required of ["evidence", "hypotheses", "reproduction", "narrowing strategy", "root cause", "fix plan", "regression validation"]) {
    assert.match(systematicDebug, new RegExp(required, "i"));
    assert.match(debuggingReference, new RegExp(required, "i"));
    assert.match(debuggingSkill, new RegExp(required, "i"));
  }
  assert.match(securityReference, /OWASP/i);
  assert.match(securityReference, /STRIDE/i);
  assert.match(securityReference, /threat model/i);
});

test("Method recommendation output preserves TDD command order after requirement", () => {
  const requirement = readFileSync(
    join(packageDirectory, "method", "commands", "requirement.md"),
    "utf8"
  );
  const orchestrator = readFileSync(
    join(packageDirectory, "method", "commands", "frenchie-method.md"),
    "utf8"
  );
  const standardFeature = readFileSync(
    join(packageDirectory, "method", "workflows", "standard-feature.md"),
    "utf8"
  );

  assert.match(standardFeature, /`\/requirement`\s*→\s*`\/qa-analysis`[\s\S]*`\/sa-analysis`/);
  assert.match(requirement, /Recommended Next Command/);
  assert.match(requirement, /Later Recommended Commands/);
  assert.match(requirement, /standard feature[\s\S]*\/requirement[\s\S]*\/qa-analysis[\s\S]*\/sa-analysis/i);
  assert.match(orchestrator, /selected workflow.*source of truth|source of truth.*selected workflow/i);
  assert.match(orchestrator, /Next Skill[\s\S]*single Method command/i);
});

test("Method pre-implement docs require decision reconciliation and boundary cleanup", () => {
  const implement = readFileSync(
    join(packageDirectory, "method", "commands", "implement.md"),
    "utf8"
  );
  const methodCheck = readFileSync(
    join(packageDirectory, "method", "commands", "method-check.md"),
    "utf8"
  );
  const saAnalysis = readFileSync(
    join(packageDirectory, "method", "commands", "sa-analysis.md"),
    "utf8"
  );
  const implementationTemplate = readFileSync(
    join(packageDirectory, "method", "templates", "04-implementation-plan.md"),
    "utf8"
  );

  assert.match(implement, /Decision Reconciliation/i);
  assert.match(implement, /critical nouns/i);
  assert.match(implement, /repair state\.json/i);
  assert.match(implement, /security-review\.md/i);
  assert.match(methodCheck, /Decision Reconciliation/i);
  assert.match(methodCheck, /semantic consistency/i);
  assert.match(saAnalysis, /Chosen Implementation Boundaries/i);
  assert.match(implementationTemplate, /## Chosen Implementation Boundaries/);
  assert.match(implementationTemplate, /## Decision Reconciliation/);
});

test("Method orchestrator routes freeform implementation requests through artifacts first", () => {
  const methodSkill = readFileSync(
    join(packageDirectory, "skills", "frenchie-method", "SKILL.md"),
    "utf8"
  );
  const orchestratorCommand = readFileSync(
    join(packageDirectory, "method", "commands", "frenchie-method.md"),
    "utf8"
  );
  const orchestratorSkill = readFileSync(
    join(packageDirectory, "method", "skills", "core", "orchestrator.md"),
    "utf8"
  );
  const gateCheck = readFileSync(
    join(packageDirectory, "method", "skills", "core", "gate-check.md"),
    "utf8"
  );
  const standardFeature = readFileSync(
    join(packageDirectory, "method", "workflows", "standard-feature.md"),
    "utf8"
  );
  const combined = `${methodSkill}\n${orchestratorCommand}\n${orchestratorSkill}\n${gateCheck}\n${standardFeature}`;

  assert.match(combined, /freeform implementation request/i);
  assert.match(combined, /do not edit production code/i);
  assert.match(combined, /chat approval[\s\S]*does not[\s\S]*replace[\s\S]*artifacts/i);
  assert.match(combined, /branch creation[\s\S]*\/prepare-feature/i);
  assert.match(combined, /01-requirement\.md[\s\S]*02-acceptance-criteria\.md[\s\S]*03-test-case\.md[\s\S]*04-implementation-plan\.md/);
  assert.match(combined, /05-design\.md[\s\S]*(user-facing|marketing|frontend|content)/i);
  assert.match(combined, /documented skip/i);
});

test("setup command advertises stdio as recommended and keeps HTTP as fallback", () => {
  const result = spawnSync("node", [join(packageDirectory, "bin", "install.cjs"), "setup"], {
    cwd: packageDirectory,
    encoding: "utf8"
  });

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Recommended first install/i);
  assert.match(result.stdout, /npx @lab94\/frenchie install --api-key fr_/);
  // Upgrade-mode for previously-installed global configs is documented
  // alongside the first-install commands so users discover it without
  // having to read MIGRATION.md.
  assert.match(result.stdout, /Upgrade every previously-installed global config/);
  assert.match(result.stdout, /install --global\b/);
  assert.match(result.stdout, /Antigravity\s+→ ~\/\.gemini\/antigravity\/mcp_config\.json \(requires --global\)/);
  assert.match(result.stdout, /For hosted agents/);
  assert.match(result.stdout, /https:\/\/mcp\.getfrenchie\.dev/);
  assert.doesNotMatch(result.stdout, /For hosted agents[\s\S]*Antigravity/);
});

async function writeFakeNodeVersionPreload(version: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "frenchie-fake-node-"));
  const preload = join(directory, "fake-node-version.cjs");
  await writeFile(
    preload,
    `Object.defineProperty(process, "versions", { value: { ...process.versions, node: ${JSON.stringify(version)} } });\n`
  );
  return preload;
}

function tsupTargets(source: string): string[] {
  return [...source.matchAll(/target: "(node\d+)"/g)].map((match) => match[1]);
}

test("package requires Node.js 22+ and its tsup builds target the same version", () => {
  const pkg = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8"));
  assert.equal(pkg.engines.node, ">=22.0.0");

  const targets = tsupTargets(readFileSync(join(packageDirectory, "tsup.config.ts"), "utf8"));
  assert.ok(targets.length > 0, "tsup.config.ts should declare a target");
  assert.deepEqual(targets, targets.map(() => "node22"));
});

for (const args of [["install", "--dry-run"], ["update"]]) {
  test(`${args[0]} refuses to run on a Node.js older than engines.node`, async () => {
    const preload = await writeFakeNodeVersionPreload("20.11.0");
    const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-old-node-"));
    const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-old-node-home-"));
    const result = spawnSync(
      process.execPath,
      ["--require", preload, join(packageDirectory, "bin", "install.cjs"), ...args],
      { cwd: projectDirectory, encoding: "utf8", env: { ...process.env, HOME: fakeHome } }
    );

    assert.equal(result.status, 1, result.stderr || result.stdout);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Frenchie needs Node\.js 22 or newer\. This is Node\.js 20\.11\.0\./);
    assert.match(result.stderr, /`node -v`/);
    assert.match(result.stderr, /https:\/\/getfrenchie\.dev\/docs\/troubleshooting#node-too-old/);
    assert.deepEqual(readdirSync(projectDirectory), [], "nothing should be written on an unsupported Node.js");
  });
}

test("mcp warns on stderr but keeps running on a Node.js older than engines.node", async () => {
  const preload = await writeFakeNodeVersionPreload("20.11.0");
  const pkg = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8"));
  const result = spawnSync(
    process.execPath,
    ["--require", preload, join(packageDirectory, "bin", "install.cjs"), "mcp", "--version"],
    { cwd: packageDirectory, encoding: "utf8" }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  // stdout is the MCP JSON-RPC channel, so the warning must never land there.
  assert.equal(result.stdout.trim(), pkg.version);
  assert.match(result.stderr, /Frenchie needs Node\.js 22 or newer, but this MCP server is running on Node\.js 20\.11\.0\./);
  assert.match(result.stderr, /re-run `npx @lab94\/frenchie@latest install`/);
});

test("installer prints no Node.js warning on the minimum supported version", async () => {
  const preload = await writeFakeNodeVersionPreload("22.0.0");
  const result = spawnSync(
    process.execPath,
    ["--require", preload, join(packageDirectory, "bin", "install.cjs"), "mcp", "--version"],
    { cwd: packageDirectory, encoding: "utf8" }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.doesNotMatch(result.stderr, /Frenchie needs Node\.js/);
});

test("install without a detected tested agent falls back to the generic agent skill target", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-install-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-install-home-"));
  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--dry-run"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /No tested agent markers found/i);
  assert.match(result.stdout, /\.agent\/skills\/frenchie/);
  assert.doesNotMatch(result.stdout, /\.claude\/commands\/ocr\.md/);
});

test("install auto-detects Codex when AGENTS.md is present and writes project-scoped MCP config", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-codex-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# My project\n");

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--api-key",
      "fr_TEST_KEY"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8"
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[Codex\]/);
  assert.match(result.stdout, /\.agents\/skills\/frenchie\/SKILL\.md/);
  assert.match(result.stdout, /\.codex\/config\.toml/);

  // Project-scoped Codex MCP config should exist with the api key inlined.
  const tomlPath = join(projectDirectory, ".codex", "config.toml");
  assert.ok(existsSync(tomlPath), "project .codex/config.toml should exist");
  const toml = readFileSync(tomlPath, "utf8");
  assert.match(toml, /\[mcp_servers\.frenchie\]/);
  // command is resolved to an absolute path at install time so GUI-launched
  // agents (Antigravity, Claude Desktop, …) can spawn the server even without
  // inheriting shell PATH. Bare "npx" is the fallback; either is acceptable.
  assert.match(toml, /command = "(?:[^"]*[\\/])?npx(?:\.cmd)?"/);
  // Package spec is pinned to the installer's own version so npx can't serve
  // a stale cached bundle (the 0.3.0 stdio-metadata bug).
  assert.match(toml, /args = \["-y", "@lab94\/frenchie@\d+\.\d+\.\d+", "mcp"\]/);
  assert.match(toml, /\[mcp_servers\.frenchie\.env\]/);
  assert.match(toml, /PATH = "/);
  assert.match(toml, /FRENCHIE_API_KEY = "fr_TEST_KEY"/);
  if (process.platform !== "win32") {
    assert.equal(statSync(tomlPath).mode & 0o777, 0o600, "secret-bearing project MCP config should be chmod 0600");
  }
  assert.match(
    result.stdout + result.stderr,
    /contains a Frenchie API key|Do not commit/i,
    "installer should warn when writing a project-scoped config containing a secret"
  );

  // Codex-native skill file should be copied into .agents/skills/frenchie/
  const skillPath = join(projectDirectory, ".agents", "skills", "frenchie", "SKILL.md");
  assert.ok(existsSync(skillPath), ".agents/skills/frenchie/SKILL.md should exist");
  assert.ok(existsSync(join(projectDirectory, ".agents", "skills", "frenchie-method", "SKILL.md")), ".agents/skills/frenchie-method/SKILL.md should exist");
  const requirementSkillPath = join(projectDirectory, ".agents", "skills", "requirement", "SKILL.md");
  assert.ok(existsSync(requirementSkillPath), ".agents/skills/requirement/SKILL.md should exist");
  const requirementSkill = readFileSync(requirementSkillPath, "utf8");
  assert.match(requirementSkill, /name: requirement/);
  assert.match(requirementSkill, /description: Frenchie Method command for \/requirement/);
  assert.doesNotMatch(requirementSkill, /description: Frenchie Method command: requirement/);
  assert.match(requirementSkill, /method\/commands\/requirement\.md/);
  const testCaseAliasPath = join(projectDirectory, ".agents", "skills", "test-case", "SKILL.md");
  assert.ok(existsSync(testCaseAliasPath), ".agents/skills/test-case/SKILL.md should exist");
  assert.match(readFileSync(testCaseAliasPath, "utf8"), /method\/commands\/qa-analysis\.md/);
});

test("install --init-method creates text-only Method config without requiring an API key", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-installer-init-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-method-installer-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# My project\n");

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--init-method",
      "--non-interactive"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome,
        FRENCHIE_API_KEY: ""
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Method config/i);
  assert.match(result.stderr, /No API key found/i);
  assert.match(result.stderr, /npx @lab94\/frenchie login/i);
  assert.ok(existsSync(join(projectDirectory, ".frenchie", "method.config.json")));
  assert.ok(existsSync(join(projectDirectory, ".frenchie", ".gitignore")));
  assert.equal(existsSync(join(projectDirectory, ".gitignore")), false, "installer must not edit root .gitignore");

  const config = JSON.parse(readFileSync(join(projectDirectory, ".frenchie", "method.config.json"), "utf8"));
  assert.deepEqual(config.skillTriggers.requirement, []);
  assert.deepEqual(config.skillTriggers.implement, []);
  assert.ok(Object.hasOwn(config.skillTriggers, "security-review"));
  assert.ok(Object.hasOwn(config.skillTriggers, "create-pr"));
  assert.ok(Object.hasOwn(config.skillTriggers, "redo"));
});

test("install --init-method supports explicit Method artifact language in non-interactive mode", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-installer-language-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-method-installer-language-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# My project\n");

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--init-method",
      "--non-interactive",
      "--method-artifact-language",
      "th"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome,
        FRENCHIE_API_KEY: ""
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const config = JSON.parse(readFileSync(join(projectDirectory, ".frenchie", "method.config.json"), "utf8"));
  assert.equal(config.language.artifacts, "th");
  assert.doesNotMatch(result.stdout + result.stderr, /Preferred Method artifact language/i);
});

test("installer source asks for Method artifact language during interactive setup", () => {
  const source = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");

  assert.match(source, /Preferred Method artifact language/);
  assert.match(source, /--method-artifact-language/);
  assert.match(source, /auto\|en\|th/);
});

test("interactive API-key prompt matches no-key MCP config behavior", () => {
  const source = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");

  assert.doesNotMatch(source, /Leave blank to skip MCP config/i);
  assert.match(source, /Leave blank to write MCP config without an API key/i);
  assert.match(source, /npx @lab94\/frenchie login/);
});

test("install --no-init-method and --non-interactive do not create Method config", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-installer-skip-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-method-installer-skip-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# My project\n");

  const noInit = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--no-init-method",
      "--non-interactive",
      "--api-key",
      "fr_TEST_KEY"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome
      }
    }
  );

  assert.equal(noInit.status, 0, noInit.stderr || noInit.stdout);
  assert.equal(existsSync(join(projectDirectory, ".frenchie", "method.config.json")), false);

  const nonInteractiveDefault = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--non-interactive",
      "--api-key",
      "fr_TEST_KEY"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome
      }
    }
  );

  assert.equal(nonInteractiveDefault.status, 0, nonInteractiveDefault.stderr || nonInteractiveDefault.stdout);
  assert.equal(existsSync(join(projectDirectory, ".frenchie", "method.config.json")), false);
  assert.doesNotMatch(nonInteractiveDefault.stdout + nonInteractiveDefault.stderr, /Initialize Frenchie Method/i);
});

test("Claude native command install emits prefixed Method alias command files", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-claude-aliases-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-method-claude-aliases-home-"));
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--agent",
      "claude",
      "--api-key",
      "fr_TEST_KEY",
      "--non-interactive"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  if (process.platform !== "win32") {
    assert.equal(
      statSync(join(projectDirectory, ".mcp.json")).mode & 0o777,
      0o600,
      "secret-bearing Claude project MCP config should be chmod 0600"
    );
  }
  assert.match(result.stdout + result.stderr, /contains a Frenchie API key|Do not commit/i);
  for (const file of [
    "frenchie-qa-analysis.md",
    "frenchie-test-case.md",
    "frenchie-implementation-plan.md",
    "frenchie-review-pr.md",
    "frenchie-debug.md",
    "frenchie-fix-bug.md",
    "refine-requirement.md",
    "frenchie-refine-requirement.md",
    "user-story.md",
    "frenchie-user-story.md",
    "api-design.md",
    "frenchie-api-design.md",
    "rollback-plan.md",
    "frenchie-rollback-plan.md",
    "changelog.md",
    "frenchie-changelog.md",
    "incident-report.md",
    "frenchie-incident-report.md",
    "postmortem.md",
    "frenchie-postmortem.md"
  ]) {
    assert.ok(existsSync(join(projectDirectory, ".claude", "commands", file)), `${file} should be installed`);
  }
  assert.match(
    readFileSync(join(projectDirectory, ".claude", "commands", "api-design.md"), "utf8"),
    /Routes to Frenchie Method/
  );
  assert.equal(existsSync(join(projectDirectory, ".claude", "commands", "frenchie.md")), false);
});

test("install --agent claude-code is accepted as a Claude Code alias", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-claude-code-alias-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-claude-code-alias-home-"));
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--agent",
      "claude-code",
      "--api-key",
      "fr_TEST_KEY",
      "--non-interactive"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[Claude Code\]/);
  assert.ok(existsSync(join(projectDirectory, ".claude", "commands", "ocr.md")));
  assert.ok(existsSync(join(projectDirectory, ".claude", "commands", "frenchie-method.md")));
});

test("Codex install copies Method source depth into the installed Method skill", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-codex-depth-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-method-codex-depth-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--agent",
      "codex",
      "--non-interactive"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.ok(existsSync(join(projectDirectory, ".agents", "skills", "frenchie", "SKILL.md")), "Kit skill should still install");
  assert.ok(existsSync(join(projectDirectory, ".agents", "skills", "frenchie-method", "SKILL.md")), "Method skill should install");
  assert.ok(existsSync(join(projectDirectory, ".agents", "skills", "frenchie-method", "method", "README.md")), "Method README should be copied");
  assert.ok(existsSync(join(projectDirectory, ".agents", "skills", "frenchie-method", "method", "references", "tdd-and-test-design.md")), "Method references should be copied");
  assert.ok(existsSync(join(projectDirectory, ".agents", "skills", "frenchie-method", "method", "templates", "04-implementation-plan.md")), "Method templates should be copied");
});

test("generic install copies both Kit skill and Method source depth", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-method-generic-depth-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-method-generic-depth-home-"));

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--non-interactive"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.ok(existsSync(join(projectDirectory, ".agent", "skills", "frenchie", "SKILL.md")), "Kit skill should still install");
  assert.ok(existsSync(join(projectDirectory, ".agent", "skills", "frenchie-method", "SKILL.md")), "Method skill should install");
  assert.ok(existsSync(join(projectDirectory, ".agent", "skills", "frenchie-method", "method", "README.md")), "Method README should be copied");
  assert.ok(existsSync(join(projectDirectory, ".agent", "skills", "frenchie-method", "method", "commands", "frenchie-method.md")), "Method commands should be copied");
  assert.ok(existsSync(join(projectDirectory, ".agent", "skills", "frenchie-method", "method", "workflows", "standard-feature.md")), "Method workflows should be copied");
});

test("install does not auto-detect Antigravity — it is opt-in only via --agent antigravity --global", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-antigravity-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-antigravity-home-"));
  // Even with ~/.gemini/antigravity/ present, Antigravity must not be auto-detected.
  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--dry-run"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.doesNotMatch(result.stdout, /\[Antigravity\]/);
  assert.match(result.stdout, /No tested agent markers found/i);
});

test("install --agent antigravity --global writes the Antigravity stdio config into ~/.gemini/antigravity/mcp_config.json", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-antigravity-global-project-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-antigravity-global-home-"));

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--agent",
      "antigravity",
      "--global",
      "--api-key",
      "fr_TEST_KEY"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[Antigravity\]/);
  assert.match(result.stdout, /\.gemini\/antigravity\/mcp_config\.json/);

  const configPath = join(fakeHome, ".gemini", "antigravity", "mcp_config.json");
  assert.ok(existsSync(configPath), "expected ~/.gemini/antigravity/mcp_config.json to exist");
  const parsed = JSON.parse(readFileSync(configPath, "utf8")) as {
    mcpServers: {
      frenchie?: {
        command?: string;
        args?: string[];
        env?: { FRENCHIE_API_KEY?: string; PATH?: string };
      };
    };
  };

  // Absolute `npx` path lets GUI-launched Antigravity spawn the server even
  // without inheriting shell PATH (fix for the "exec: npx not found" /
  // "env: node: No such file or directory" failures observed on macOS).
  assert.match(parsed.mcpServers.frenchie?.command ?? "", /(?:^|[\\/])npx(?:\.cmd)?$/);
  // Args must pin the package spec — unpinned lets npx serve whatever is
  // cached, which is how 0.3.0's stdio-metadata contract got shadowed by
  // stale 0.2.x bundles.
  const installerVersion = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")).version as string;
  assert.deepEqual(parsed.mcpServers.frenchie?.args, ["-y", `@lab94/frenchie@${installerVersion}`, "mcp"]);
  assert.equal(parsed.mcpServers.frenchie?.env?.FRENCHIE_API_KEY, "fr_TEST_KEY");
  // PATH must include Node's install dir so `#!/usr/bin/env node` inside npx resolves.
  assert.ok(parsed.mcpServers.frenchie?.env?.PATH, "env.PATH should be populated");
});

test("install --agent codex is idempotent and preserves neighbor TOML blocks on rerun", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-codex-rerun-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# Project\n");
  await mkdir(join(projectDirectory, ".codex"), { recursive: true });
  // Seed an existing TOML that has a frenchie block with a nested .env subtable
  // sandwiched between two unrelated mcp_servers. A naive regex fix would
  // replace only the outer header, orphan the nested subtable, and then append
  // a second frenchie block on the rerun.
  const initialToml = [
    "[mcp_servers.other]",
    'command = "other-mcp"',
    "",
    "[mcp_servers.frenchie]",
    'command = "npx"',
    'args = ["-y", "@lab94/frenchie", "mcp"]',
    "",
    "[mcp_servers.frenchie.env]",
    'FRENCHIE_API_KEY = "fr_OLD_KEY"',
    "",
    "[mcp_servers.another]",
    'command = "another-mcp"',
    ""
  ].join("\n");
  await writeFile(join(projectDirectory, ".codex", "config.toml"), initialToml);

  const run = () =>
    spawnSync(
      "node",
      [
        join(packageDirectory, "bin", "install.cjs"),
        "install",
        "--agent",
        "codex",
        "--api-key",
        "fr_NEW_KEY"
      ],
      { cwd: projectDirectory, encoding: "utf8" }
    );

  const first = run();
  assert.equal(first.status, 0, first.stderr || first.stdout);
  const second = run();
  assert.equal(second.status, 0, second.stderr || second.stdout);

  const toml = readFileSync(join(projectDirectory, ".codex", "config.toml"), "utf8");

  // Neighbor blocks preserved
  assert.match(toml, /\[mcp_servers\.other\]/);
  assert.match(toml, /\[mcp_servers\.another\]/);

  // Key rotated to the new value; old key no longer appears
  assert.match(toml, /FRENCHIE_API_KEY = "fr_NEW_KEY"/);
  assert.doesNotMatch(toml, /FRENCHIE_API_KEY = "fr_OLD_KEY"/);

  // Exactly one frenchie outer header + one nested .env — no duplicates after rerun
  const headerMatches = toml.match(/\[mcp_servers\.frenchie\]/g) ?? [];
  const envMatches = toml.match(/\[mcp_servers\.frenchie\.env\]/g) ?? [];
  assert.equal(headerMatches.length, 1, "expected exactly one [mcp_servers.frenchie] block");
  assert.equal(envMatches.length, 1, "expected exactly one [mcp_servers.frenchie.env] block");
});

test("install --agent zed without --global refuses to touch $HOME and prints the target path", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-zed-"));

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--agent",
      "zed",
      "--api-key",
      "fr_TEST_KEY"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8"
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[Zed\]/);
  assert.match(result.stdout, /skipped MCP config: no project-level MCP path — rerun with --global/);
});

test("install auto-detects Claude Code project markers", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-claude-"));
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });
  await writeFile(join(projectDirectory, ".claude", "settings.json"), "{}");

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--dry-run"],
    {
      cwd: projectDirectory,
      encoding: "utf8"
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[Claude Code\]/);
  assert.match(result.stdout, /copy \.claude\/commands/);
});

test("install.cjs does not ship malformed Windows PATH defaults", async () => {
  // Regression guard for a shipped bug: the Windows branch of resolvePathEnv
  // had `C\\:\\Program Files\\nodejs` etc., which after string-escape produces
  // literal runtime strings `C\:\Program Files\nodejs` — not valid Windows
  // paths. Drive letters on Windows are `C:\`, not `C\:\`.
  const installerSource = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");
  assert.doesNotMatch(
    installerSource,
    /C\\\\:/,
    "resolvePathEnv should not contain backslash-before-colon sequences — Windows drive letters are `C:\\\\`, not `C\\\\:\\\\`"
  );
});

test("install warns when a legacy 0.1.x HTTP frenchie entry shadows the new stdio config", async () => {
  // Seed a project .mcp.json that looks like a pre-0.2 HTTP Frenchie install.
  // Without the warning, the user would re-run install, restart their agent,
  // and still see upload+curl behavior because the old entry wins precedence.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-legacy-"));
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });
  await writeFile(
    join(projectDirectory, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          url: "https://mcp.getfrenchie.dev",
          headers: { Authorization: "Bearer fr_old" }
        }
      }
    })
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--dry-run"],
    { cwd: projectDirectory, encoding: "utf8" }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const output = result.stdout + result.stderr;
  assert.match(output, /Legacy Frenchie HTTP config detected/i);
  assert.match(output, /\.mcp\.json/);
  assert.match(output, /docs#migrating/);
});

test("install reuses FRENCHIE_API_KEY from an existing project MCP config (JSON)", async () => {
  // API keys are shown only once at creation. Re-running `install` without
  // --api-key must recover the key from the current MCP config so the
  // upgrade path stays one command long. Regression guard against the
  // 0.3.0 → 0.3.1 experience where re-running install without the key
  // silently skipped the MCP rewrite.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-key-reuse-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-key-reuse-home-"));
  // Seed a pre-existing .mcp.json with a stored key and an unpinned args
  // array (what a 0.3.0 install looked like). We assert the key is reused
  // *and* the 0.3.1 pin is rewritten.
  await writeFile(
    join(projectDirectory, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_REUSE_METEST_abcd1234" }
        }
      }
    })
  );
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome,
        // Explicitly unset FRENCHIE_API_KEY so env-fallback can't satisfy
        // the resolver before the config-scan step runs.
        FRENCHIE_API_KEY: ""
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  // Key is logged with the last-4 redaction pattern.
  assert.match(result.stdout, /Reusing API key fr_…1234/, `expected redacted reuse log; got: ${result.stdout}`);
  // And never prints the full key.
  assert.doesNotMatch(result.stdout, /fr_REUSE_METEST_abcd1234/, "full API key must never be logged");

  // MCP config was rewritten with the 0.3.1 pin AND the original key.
  const rewritten = JSON.parse(readFileSync(join(projectDirectory, ".mcp.json"), "utf8"));
  assert.equal(rewritten.mcpServers.frenchie.env.FRENCHIE_API_KEY, "fr_REUSE_METEST_abcd1234");
  const installerVersion = JSON.parse(
    readFileSync(join(packageDirectory, "package.json"), "utf8")
  ).version as string;
  assert.deepEqual(rewritten.mcpServers.frenchie.args, ["-y", `@lab94/frenchie@${installerVersion}`, "mcp"]);
});

test("install reuses FRENCHIE_API_KEY from an existing Codex TOML config", async () => {
  // Same contract as the JSON case, exercised against the line-based TOML
  // reader.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-toml-reuse-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-toml-reuse-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");
  await mkdir(join(projectDirectory, ".codex"), { recursive: true });
  await writeFile(
    join(projectDirectory, ".codex", "config.toml"),
    [
      "[mcp_servers.frenchie]",
      'command = "npx"',
      'args = ["-y", "@lab94/frenchie", "mcp"]',
      "",
      "[mcp_servers.frenchie.env]",
      'FRENCHIE_API_KEY = "fr_TOML_REUSE_wxyz9876"'
    ].join("\n")
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: fakeHome,
        FRENCHIE_API_KEY: ""
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Reusing API key fr_…9876/, `expected redacted reuse log; got: ${result.stdout}`);

  const toml = readFileSync(join(projectDirectory, ".codex", "config.toml"), "utf8");
  assert.match(toml, /FRENCHIE_API_KEY = "fr_TOML_REUSE_wxyz9876"/);
});

test("install --api-key overrides a config-scanned key", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-override-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-override-home-"));
  await writeFile(
    join(projectDirectory, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_OLD_KEY_should_not_win" }
        }
      }
    })
  );
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--api-key",
      "fr_NEW_ROTATED_KEY"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  // CLI flag wins — no reuse log at all.
  assert.doesNotMatch(result.stdout, /Reusing API key/);
  const rewritten = JSON.parse(readFileSync(join(projectDirectory, ".mcp.json"), "utf8"));
  assert.equal(rewritten.mcpServers.frenchie.env.FRENCHIE_API_KEY, "fr_NEW_ROTATED_KEY");
});

test("FRENCHIE_API_KEY env beats a config-scanned key", async () => {
  // Sourcing order contract: --api-key > FRENCHIE_API_KEY env > config
  // scan > TTY > null. Without a test that an env-var wins over config
  // scan, someone could swap the order in `resolveApiKey()` and CI
  // wouldn't catch it — rotation flows (`FRENCHIE_API_KEY=fr_new install`)
  // would silently keep writing the old key.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-env-override-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-env-override-home-"));
  await writeFile(
    join(projectDirectory, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_CONFIG_KEY_should_not_win" }
        }
      }
    })
  );
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "fr_ENV_WINS_abcd1234" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  // Env shortcut returned before the config scan ran — no reuse log.
  assert.doesNotMatch(result.stdout, /Reusing API key/);
  const rewritten = JSON.parse(readFileSync(join(projectDirectory, ".mcp.json"), "utf8"));
  assert.equal(rewritten.mcpServers.frenchie.env.FRENCHIE_API_KEY, "fr_ENV_WINS_abcd1234");
});

test("project-scoped config key beats user-global when both exist", async () => {
  // Probe order starts with project-scoped paths so `install` in a
  // project prefers that project's own key. This test pins the order
  // down — a seemingly-harmless reshuffle of `jsonMcpConfigPaths()`
  // (putting `~/.claude.json` before `.mcp.json`) would silently flip
  // which key a user sees reused when both are present.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-precedence-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-precedence-home-"));
  await writeFile(
    join(projectDirectory, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_PROJECT_KEY_wxyz1111" }
        }
      }
    })
  );
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });

  // Seed a different key at the user-global path (~/.claude.json). If
  // probe order were reversed, this would win and the test would fail.
  await writeFile(
    join(fakeHome, ".claude.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_HOME_KEY_abcd2222" }
        }
      }
    })
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(
    result.stdout,
    /Reusing API key fr_…1111/,
    `expected project key (suffix 1111) to win; got: ${result.stdout}`
  );
  // Redaction also implies the home key (suffix 2222) was never selected.
  assert.doesNotMatch(result.stdout, /fr_…2222/);
});

test("install ignores a malformed API key in the existing config", async () => {
  // A seed key that doesn't match /^fr_[A-Za-z0-9_-]+$/ (e.g. a placeholder
  // the user pasted in, or a different vendor's key) must be ignored
  // rather than propagated. Without this guard the installer could
  // rewrite valid configs with garbage.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-malformed-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-malformed-home-"));
  await writeFile(
    join(projectDirectory, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "REPLACE_ME_PLACEHOLDER" }
        }
      }
    })
  );
  await mkdir(join(projectDirectory, ".claude"), { recursive: true });

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.doesNotMatch(result.stdout, /Reusing API key/);
  // With no valid key sourced and no TTY in the child process, the installer
  // writes MCP config without FRENCHIE_API_KEY and points the user to login.
  assert.match(result.stdout + result.stderr, /No API key found/);
  assert.match(result.stdout + result.stderr, /npx @lab94\/frenchie login/);
});

test("install does not treat another flag as --api-key value", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-flag-value-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-flag-value-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--api-key",
      "--non-interactive"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout + result.stderr, /No API key found/);
  const tomlPath = join(projectDirectory, ".codex", "config.toml");
  assert.ok(existsSync(tomlPath), "MCP config should still be written without an API key");
  assert.doesNotMatch(readFileSync(tomlPath, "utf8"), /FRENCHIE_API_KEY/);
});

test("install validates CLI and env API keys before writing MCP config", async () => {
  const envProject = await mkdtemp(join(tmpdir(), "frenchie-skill-invalid-env-"));
  const cliProject = await mkdtemp(join(tmpdir(), "frenchie-skill-invalid-cli-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-invalid-key-home-"));
  await writeFile(join(envProject, "AGENTS.md"), "# project\n");
  await writeFile(join(cliProject, "AGENTS.md"), "# project\n");

  const envResult = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--non-interactive"],
    {
      cwd: envProject,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "not-a-frenchie-key" }
    }
  );
  assert.equal(envResult.status, 0, envResult.stderr || envResult.stdout);
  assert.match(envResult.stdout + envResult.stderr, /Invalid FRENCHIE_API_KEY/i);
  const envTomlPath = join(envProject, ".codex", "config.toml");
  assert.ok(existsSync(envTomlPath), "MCP config should still be written without an invalid env key");
  assert.doesNotMatch(readFileSync(envTomlPath, "utf8"), /FRENCHIE_API_KEY/);

  const cliResult = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--api-key",
      "not-a-frenchie-key",
      "--non-interactive"
    ],
    {
      cwd: cliProject,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );
  assert.equal(cliResult.status, 0, cliResult.stderr || cliResult.stdout);
  assert.match(cliResult.stdout + cliResult.stderr, /Invalid --api-key/i);
  const cliTomlPath = join(cliProject, ".codex", "config.toml");
  assert.ok(existsSync(cliTomlPath), "MCP config should still be written without an invalid CLI key");
  assert.doesNotMatch(readFileSync(cliTomlPath, "utf8"), /FRENCHIE_API_KEY/);
});

test("install pins the MCP package spec to the installer's own version so npx cannot spawn stale cached bundles", async () => {
  // Regression guard for the 0.3.0 stdio-metadata contract: with an unpinned
  // `@lab94/frenchie`, `npx -y @lab94/frenchie mcp` would happily reuse a
  // cached 0.2.x bundle and return full markdown inline, defeating the whole
  // point of 0.3.0. Pinning to the installer's own version keeps the spawned
  // server on the same release the installer was shipped with.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-pin-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--api-key",
      "fr_PIN_TEST"
    ],
    { cwd: projectDirectory, encoding: "utf8" }
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const installerVersion = JSON.parse(
    readFileSync(join(packageDirectory, "package.json"), "utf8")
  ).version as string;

  // Codex TOML path exercises upsertCodexTomlBlock
  const toml = readFileSync(join(projectDirectory, ".codex", "config.toml"), "utf8");
  assert.match(
    toml,
    new RegExp(`args = \\["-y", "@lab94/frenchie@${installerVersion.replace(/\./g, "\\.")}", "mcp"\\]`),
    `Codex TOML should pin to @lab94/frenchie@${installerVersion}`
  );
  assert.doesNotMatch(
    toml,
    /args = \["-y", "@lab94\/frenchie", "mcp"\]/,
    "Codex TOML must not emit an unpinned package spec"
  );
});

test("mcp --help exits 0 quickly with non-empty stdout (preflight safety)", () => {
  // Some agents (observed: VS Code Copilot) preflight the stdio binary with
  // `--help` and treat any hang as a failure. The subcommand must short-circuit
  // before booting the stdio server.
  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "mcp", "--help"],
    { cwd: packageDirectory, encoding: "utf8", timeout: 5_000 }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /stdio MCP server/i);
  assert.match(result.stdout, /--selftest/);
});

test("mcp --version prints the package version", () => {
  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "mcp", "--version"],
    { cwd: packageDirectory, encoding: "utf8", timeout: 5_000 }
  );

  const pkg = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as {
    version?: string;
  };
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stdout.trim(), pkg.version);
});

test("mcp --selftest boots the stdio server and lists the expected tools", () => {
  // Require the bundled dist/mcp.cjs — if it's missing the test fails loudly,
  // not silently. The npm-pack test above runs `pnpm build` so the bundle is
  // always present in CI. A fresh local checkout that runs `pnpm test`
  // directly will get a clear error pointing at the missing bundle rather
  // than a false pass.
  const bundlePath = join(packageDirectory, "dist", "mcp.cjs");
  assert.ok(
    existsSync(bundlePath),
    `dist/mcp.cjs missing — run \`pnpm --filter @lab94/frenchie build\` before running this test, or let CI's pack step build for you.`
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "mcp", "--selftest"],
    { cwd: packageDirectory, encoding: "utf8", timeout: 15_000 }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /PASS/);
  assert.match(result.stdout, /ocr_to_markdown/);
  assert.match(result.stdout, /transcribe_to_markdown/);
});

test("npm pack dry-run includes the bundled mcp binary and skill docs", async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-pack-"));
  const cacheDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-pack-cache-"));
  // Build from the package directory so the test runs identically in the
  // monorepo (cwd = packages/skill) and in the synced public mirror repo
  // (cwd = repo root). `--filter` would require a workspace config the
  // public mirror doesn't have.
  const build = spawnSync("pnpm", ["build"], {
    cwd: packageDirectory,
    encoding: "utf8"
  });

  assert.equal(build.status, 0, build.stderr || build.stdout);

  const result = spawnSync(
    "npm",
    ["pack", "--json", "--dry-run", "--pack-destination", outputDirectory],
    {
      cwd: packageDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        NPM_CONFIG_CACHE: cacheDirectory
      }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const parsed = JSON.parse(result.stdout) as Array<{ files?: Array<{ path: string }> }>;
  const packedFiles = new Set(parsed[0]?.files?.map((file) => file.path));

  assert.ok(packedFiles.has("LICENSE"), "LICENSE must ship in the npm tarball — MIT is required for PulseMCP/Smithery submission");
  assert.ok(packedFiles.has("smithery.yaml"), "smithery.yaml must ship so Smithery's npm-scan path can pick up the config schema without hitting the HTTP server card");
  assert.ok(packedFiles.has("dist/index.js"));
  assert.ok(packedFiles.has("dist/index.cjs"));
  assert.ok(packedFiles.has("dist/index.d.ts"));
  assert.ok(packedFiles.has("dist/mcp.cjs"), "stdio MCP bundle should be packed");
  assert.ok(packedFiles.has("dist/mcp-runtime.js"));
  assert.ok(packedFiles.has("instructions.md"));
  assert.ok(packedFiles.has("commands.md"));
  assert.ok(packedFiles.has("config.md"));
  assert.ok(packedFiles.has("README.md"));
  assert.ok(packedFiles.has("MIGRATION.md"), "MIGRATION.md should ship so users can read it via `npm view @lab94/frenchie`");
  assert.ok(packedFiles.has("skills/frenchie/SKILL.md"));
  assert.ok(packedFiles.has("skills/frenchie-method/SKILL.md"));
  assert.ok(packedFiles.has("method/README.md"));
  assert.ok(packedFiles.has("method/commands/frenchie-method.md"));
});

test("Batch A — 05-design.md template ships and references WCAG 2.2 AA criteria by number", () => {
  const designTemplatePath = join(packageDirectory, "method", "templates", "05-design.md");
  assert.equal(existsSync(designTemplatePath), true, "05-design.md template should ship in the package");

  const designTemplate = readFileSync(designTemplatePath, "utf8");
  assert.match(designTemplate, /^---\n[\s\S]*artifactType:\s*design\b[\s\S]*\n---/m, "design template needs frontmatter");
  assert.match(designTemplate, /^# Design$/m, "design template needs H1");
  assert.match(designTemplate, /## Primary Flow/);
  assert.match(designTemplate, /## States/);
  assert.match(designTemplate, /## Accessibility/);
  assert.match(designTemplate, /## Responsive/);
  assert.match(designTemplate, /## Copy/);
  assert.match(designTemplate, /## Implementation Notes/);

  const uxRef = readFileSync(
    join(packageDirectory, "method", "references", "ux-design-and-accessibility.md"),
    "utf8"
  );
  for (const criterion of ["1.4.3", "1.4.10", "1.4.11", "2.1.1", "2.4.3", "2.4.7", "2.4.11", "2.5.5", "2.5.8", "3.3.1", "3.3.7", "4.1.2"]) {
    assert.match(uxRef, new RegExp(`\\b${criterion.replace(/\./g, "\\.")}\\b`), `WCAG ${criterion} should be cited by number`);
  }
  assert.match(uxRef, /WCAG 2\.2/);
  assert.match(uxRef, /Nielsen|heuristic/i, "Nielsen heuristics should be referenced");
  assert.match(uxRef, /mobile.first/i);

  // v1.6.2 — design template should also cite the same WCAG criteria
  for (const criterion of ["1.4.10", "2.4.11"]) {
    assert.match(designTemplate, new RegExp(`\\b${criterion.replace(/\./g, "\\.")}\\b`), `design template should cite WCAG ${criterion}`);
  }

  // v1.6.2 — "(new in 2.2)" markers must be consistent: 2.4.11, 2.5.8, and 3.3.7 are all new in 2.2
  for (const criterion of ["2.4.11", "2.5.8", "3.3.7"]) {
    const re = new RegExp(`${criterion.replace(/\./g, "\\.")}[^\\n]*new in 2\\.2`, "i");
    assert.match(uxRef, re, `WCAG ${criterion} should be marked "(new in 2.2)" in the reference`);
  }
});

test("Batch A — security reference cites OWASP API Top 10 2023, crypto, SCA/SBOM", () => {
  const secRef = readFileSync(
    join(packageDirectory, "method", "references", "security-review-frameworks.md"),
    "utf8"
  );
  for (const id of ["API1:2023", "API2:2023", "API3:2023", "API4:2023", "API5:2023", "API6:2023", "API7:2023", "API8:2023", "API9:2023", "API10:2023"]) {
    assert.match(secRef, new RegExp(id), `${id} should be cited`);
  }
  assert.match(secRef, /BOLA/);
  assert.match(secRef, /BFLA/);
  assert.match(secRef, /never roll your own/i, "crypto guidance should warn against custom crypto");
  assert.match(secRef, /TLS/);
  assert.match(secRef, /key rotation/i);
  assert.match(secRef, /\bSCA\b/, "SCA acronym should appear");
  assert.match(secRef, /\bSBOM\b/, "SBOM acronym should appear");
  assert.match(secRef, /secrets? scanning/i);
});

test("Batch A — architecture reference names SOLID, Clean Architecture, and Michael Nygard ADR format", () => {
  const archRef = readFileSync(
    join(packageDirectory, "method", "references", "architecture-analysis.md"),
    "utf8"
  );
  assert.match(archRef, /\bSOLID\b/);
  assert.match(archRef, /Single Responsibility/);
  assert.match(archRef, /Open\/Closed/);
  assert.match(archRef, /Liskov/);
  assert.match(archRef, /Interface Segregation/);
  assert.match(archRef, /Dependency Inversion/);
  assert.match(archRef, /Clean Architecture/);
  assert.match(archRef, /Hexagonal|Ports and Adapters/);
  assert.match(archRef, /Michael Nygard/);
  for (const section of ["Status", "Context", "Decision", "Consequences", "Alternatives"]) {
    assert.match(archRef, new RegExp(`\\*\\*${section}\\*\\*`), `ADR section ${section} should be in bold`);
  }
});

test("Batch A — 02-acceptance-criteria template uses Gherkin and AC-NNN traceability IDs", () => {
  const acTemplate = readFileSync(
    join(packageDirectory, "method", "templates", "02-acceptance-criteria.md"),
    "utf8"
  );
  assert.match(acTemplate, /\bAC-001\b/);
  assert.match(acTemplate, /Given/);
  assert.match(acTemplate, /When/);
  assert.match(acTemplate, /Then/);
  assert.match(acTemplate, /\*\*Gherkin\*\*|## Gherkin|Given-When-Then|gherkin/);
  assert.match(acTemplate, /traceability/i);
});

test("Batch A — /create-pr command prescribes a PR description template", () => {
  const createPr = readFileSync(
    join(packageDirectory, "method", "commands", "create-pr.md"),
    "utf8"
  );
  for (const section of ["Problem", "Solution", "Testing", "Rollback", "Flags"]) {
    assert.match(createPr, new RegExp(`## ${section}`), `PR template should include ${section} section`);
  }
  assert.match(createPr, /artifact links/i);
  assert.match(createPr, /AC-NNN|AC-001/, "PR template should reference AC traceability");
});

test("Batch B — hotfix workflow defines SEV1-SEV4 triage with warning-only gates", () => {
  const hotfix = readFileSync(
    join(packageDirectory, "method", "workflows", "hotfix.md"),
    "utf8"
  );
  for (const sev of ["SEV1", "SEV2", "SEV3", "SEV4"]) {
    assert.match(hotfix, new RegExp(`\\b${sev}\\b`), `${sev} severity tier should be named`);
  }
  assert.match(hotfix, /data.loss/i);
  assert.match(hotfix, /\bsecurity\b/i);
  assert.match(hotfix, /\bdegraded\b/i);
  assert.match(hotfix, /\bcosmetic\b/i);
  assert.match(hotfix, /postmortem/i);
  assert.match(hotfix, /warning.only|warn.*never block|never refuses/i, "hotfix gates should be warning-only");
  assert.match(hotfix, /\/security-review/);
  assert.match(hotfix, /\/release-check/);
  assert.match(hotfix, /\/job-done/);
  assert.match(hotfix, /## Triage|## Severity|severity tier/i);
});

test("Batch B — spike workflow defines a timebox and promote/discard contract", () => {
  const spike = readFileSync(
    join(packageDirectory, "method", "workflows", "spike.md"),
    "utf8"
  );
  assert.match(spike, /timebox/i);
  assert.match(spike, /\b2 working days\b|\b16 (focused )?hours\b/i, "default timebox should be specified");
  assert.match(spike, /## Promote|## Promotion|promote.to.feature/i);
  assert.match(spike, /## Discard|## Disposal/i);
  assert.match(spike, /reuse.*folder|same folder|folder.*reused/i, "promote contract should specify folder reuse");
  assert.match(spike, /spikeDecision/);
  assert.match(spike, /taskType.*spike.*new-feature|new-feature.*from.*spike|spike.*to.*new-feature/i, "promote should flip taskType");
  assert.match(spike, /03-test-case|04-implementation-plan/, "fresh-start artifacts should be named");
  assert.match(spike, /Background/i, "spike findings should survive promote as Background");
  assert.match(spike, /branch rename|git branch -m/i);
});

test("Batch B — workflow-router points to revised hotfix and spike workflows", () => {
  const router = readFileSync(
    join(packageDirectory, "method", "skills", "core", "workflow-router.md"),
    "utf8"
  );
  assert.doesNotMatch(router, /unchanged in this phase/i);
  assert.match(router, /workflows\/hotfix\.md/);
  assert.match(router, /workflows\/spike\.md/);
  assert.match(router, /SEV1|severity tier/i, "router should mention severity tier as the hotfix entry signal");
  assert.match(router, /timebox/i, "router should mention spike timebox as the spike entry signal");
});

test("Batch B — /job-done references the spike promote/discard contract", () => {
  const jobDone = readFileSync(
    join(packageDirectory, "method", "commands", "job-done.md"),
    "utf8"
  );
  assert.match(jobDone, /workflows\/spike\.md/);
  assert.match(jobDone, /promote|discard/i);
});

test("Batch B — /frenchie-method orchestrator surfaces severity tier and timebox", () => {
  const orch = readFileSync(
    join(packageDirectory, "method", "commands", "frenchie-method.md"),
    "utf8"
  );
  assert.match(orch, /SEV1|severity tier/i);
  assert.match(orch, /timebox/i);
});

test("v1.6.2 — hotfix wording fixed and user-impacting SEV3 is operationally defined", () => {
  const hotfix = readFileSync(
    join(packageDirectory, "method", "workflows", "hotfix.md"),
    "utf8"
  );
  // The earlier "writes it as the first line of 01-requirement.md" misled — line 1 is frontmatter.
  assert.doesNotMatch(hotfix, /first line of `?01-requirement/i, "wording should not say 'first line' of 01-requirement.md");
  assert.match(hotfix, /first body line|under the H1/i, "hotfix should say 'first body line under the H1'");

  // user-impacting SEV3 must be operationalized so two agents draw the same line.
  assert.match(hotfix, /user.impacting/i);
  assert.match(hotfix, /customer report/i, "user-impacting criterion (a): customer report");
  assert.match(hotfix, /public.facing|public page/i, "user-impacting criterion (b): public-facing page degraded");
  assert.match(hotfix, /paid feature|paying users/i, "user-impacting criterion (c): paid feature broke");
});

test("v1.6.2 — spike workflow uses placeholder dates and marks the frozen Background section", () => {
  const spike = readFileSync(
    join(packageDirectory, "method", "workflows", "spike.md"),
    "utf8"
  );
  // Hardcoded literal example date should be replaced with a placeholder.
  assert.doesNotMatch(spike, /\b2026-05-06 EOD\b/, "literal example date should be a placeholder");
  assert.match(spike, /<YYYY-MM-DD>/, "spike example should use <YYYY-MM-DD> placeholder");

  // Promote contract should rename the heading with a frozen-at marker.
  assert.match(spike, /Background[^\n]*frozen at promote/i, "Background heading should include a 'frozen at promote' marker");
});

test("v1.6.2 — /create-pr describes the mixed-PR tiebreaker", () => {
  const createPr = readFileSync(
    join(packageDirectory, "method", "commands", "create-pr.md"),
    "utf8"
  );
  assert.match(createPr, /touches code outside|touches both|outside `?\.frenchie/i, "PR template should address mixed PRs");
  assert.match(createPr, /full template/i, "mixed PR rule should require the full template");
});

test("Batch C — state schema v2 adds lastModifiedAt and lastModifiedBy with v1 read compat", async () => {
  const { validateMethodState } = await import("../src/method-runtime.ts");

  const v2 = {
    schemaVersion: 2,
    feature: "test-feature",
    taskType: "new-feature",
    taskSize: "medium",
    currentStage: "requirement",
    artifactRoot: ".frenchie/docs/feature/test-feature",
    artifacts: {},
    decisions: [],
    lastModifiedAt: "2026-05-04T12:00:00.000Z",
    lastModifiedBy: "claude-code"
  };
  const v2Result = validateMethodState(v2);
  assert.equal(v2Result.ok, true, `v2 state should validate; errors: ${v2Result.errors.join(", ")}`);
  assert.equal(v2Result.state.schemaVersion, 2);
  assert.equal(v2Result.state.lastModifiedAt, "2026-05-04T12:00:00.000Z");
  assert.equal(v2Result.state.lastModifiedBy, "claude-code");

  const v1 = {
    schemaVersion: 1,
    feature: "legacy-feature",
    taskType: "new-feature",
    taskSize: "small",
    currentStage: "requirement",
    artifactRoot: ".frenchie/docs/feature/legacy-feature",
    artifacts: {},
    decisions: []
  };
  const v1Result = validateMethodState(v1);
  assert.equal(v1Result.ok, true, "v1 state should still read");
  assert.equal(v1Result.state.schemaVersion, 1, "v1 state preserves its schemaVersion until next write");
  assert.equal(typeof v1Result.state.lastModifiedAt, "string", "lastModifiedAt should default for legacy state");
  assert.equal(v1Result.state.lastModifiedBy, "unknown", "lastModifiedBy should default to 'unknown' for legacy state");
});

test("Batch C — /redo command file ships and documents stage routing", () => {
  const redoPath = join(packageDirectory, "method", "commands", "redo.md");
  assert.equal(existsSync(redoPath), true, "/redo command file should ship");
  const redo = readFileSync(redoPath, "utf8");
  assert.match(redo, /^# \/redo\b/m);
  for (const stage of ["requirement", "qa-analysis", "design", "sa-analysis", "run-test", "walkthrough", "pr-review", "release-check"]) {
    assert.match(redo, new RegExp(`\\b${stage}\\b`), `/redo should document the ${stage} stage`);
  }
  assert.match(redo, /downstream|cascade/i, "/redo should describe downstream cascade");
  assert.match(redo, /decisions\[\]|state\.json\.decisions/i, "/redo should record into state.json.decisions[]");
  assert.match(redo, /warn|never block|user can/i, "/redo must follow warning-only philosophy");
});

test("Batch C — /redo registered in FRENCHIE_METHOD_COMMANDS with /frenchie-redo alias", async () => {
  const { FRENCHIE_METHOD_COMMANDS, FRENCHIE_METHOD_COMMAND_ALIASES } = await import("../src/index.ts");
  assert.ok(FRENCHIE_METHOD_COMMANDS.includes("/redo"), "/redo should be registered");
  assert.deepEqual(
    (FRENCHIE_METHOD_COMMAND_ALIASES as Record<string, string[]>)["/redo"],
    ["/frenchie-redo"],
    "/redo should expose /frenchie-redo alias"
  );
});

test("Batch C — state-check.md documents active-feature derivation rules", () => {
  const stateCheck = readFileSync(
    join(packageDirectory, "method", "skills", "core", "state-check.md"),
    "utf8"
  );
  assert.match(stateCheck, /active feature/i);
  assert.match(stateCheck, /worktreePath|worktree path/i);
  assert.match(stateCheck, /branch/i);
  assert.match(stateCheck, /multiple|parallel|simultaneously/i, "should acknowledge multi-worktree case");
  assert.match(stateCheck, /schemaVersion|schema version/i);
  assert.match(stateCheck, /lastModifiedAt/);
  assert.match(stateCheck, /advisory|CAS|concurrency|race/i);
});

test("Batch C — /method-check output includes Active Feature section", () => {
  const methodCheck = readFileSync(
    join(packageDirectory, "method", "commands", "method-check.md"),
    "utf8"
  );
  assert.match(methodCheck, /## Active Feature|Active Feature/);
});

test("Batch E — /job-done documents an explicit cleanup policy (no archive, no delete)", () => {
  const jobDone = readFileSync(
    join(packageDirectory, "method", "commands", "job-done.md"),
    "utf8"
  );
  assert.match(jobDone, /## Cleanup Policy|Cleanup Policy/);
  assert.match(jobDone, /no auto.archive|never.*archive|does not auto.archive|do not auto.archive/i);
  assert.match(jobDone, /no auto.delete|never.*delete|does not auto.delete|do not auto.delete/i);
  assert.match(jobDone, /explicit.*approval|user.*explicit|opt.in/i);
});

test("Batch F — MethodTaskType enum includes refactor, tech-debt, and dep-bump", async () => {
  const { validateMethodState } = await import("../src/method-runtime.ts");
  for (const taskType of ["refactor", "tech-debt", "dep-bump"]) {
    const result = validateMethodState({
      schemaVersion: 2,
      feature: "f",
      taskType,
      taskSize: "small",
      currentStage: "requirement",
      artifactRoot: ".frenchie/docs/feature/f",
      artifacts: {},
      decisions: [],
      lastModifiedAt: "2026-05-04T00:00:00.000Z",
      lastModifiedBy: "test"
    });
    assert.equal(result.ok, true, `taskType=${taskType} should validate; errors: ${result.errors.join(", ")}`);
    assert.equal(result.state.taskType, taskType);
  }
});

test("Batch F — workflows/refactor.md ships and covers refactor / tech-debt / dep-bump", () => {
  const refactorPath = join(packageDirectory, "method", "workflows", "refactor.md");
  assert.equal(existsSync(refactorPath), true, "workflows/refactor.md should ship");
  const refactor = readFileSync(refactorPath, "utf8");
  for (const taskType of ["refactor", "tech-debt", "dep-bump"]) {
    assert.match(refactor, new RegExp(`\\b${taskType}\\b`), `${taskType} should be mentioned`);
  }
  assert.match(refactor, /skip|optional/i, "refactor flow should mark some gates skippable");
  assert.match(refactor, /\/run-test/, "refactor flow should keep /run-test");
  assert.match(refactor, /\/security-review/, "refactor flow should mention /security-review (esp. dep-bump)");
  assert.match(refactor, /CVE|advisor|vulnerab/i, "dep-bump should mention CVE / vulnerability concerns");
});

test("Batch F — prepare-feature, frenchie-method, workflow-router mention new task types", () => {
  const prepare = readFileSync(
    join(packageDirectory, "method", "commands", "prepare-feature.md"),
    "utf8"
  );
  for (const taskType of ["refactor", "tech-debt", "dep-bump"]) {
    assert.match(prepare, new RegExp(`\\b${taskType}\\b`), `prepare-feature should describe ${taskType}`);
  }

  const orch = readFileSync(
    join(packageDirectory, "method", "commands", "frenchie-method.md"),
    "utf8"
  );
  const classificationStep = orch
    .split("\n")
    .find((line) => line.includes("Identify task type")) ?? "";
  for (const taskType of ["refactor", "tech-debt", "dep-bump"]) {
    assert.match(classificationStep, new RegExp(`\\b${taskType}\\b`), `frenchie-method classification step should list ${taskType}`);
  }

  const router = readFileSync(
    join(packageDirectory, "method", "skills", "core", "workflow-router.md"),
    "utf8"
  );
  assert.match(router, /workflows\/refactor\.md/);
});

test("Batch D — install --help prints subcommand help via flag (CLI source documents it)", () => {
  const installer = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");
  // The installer must recognise --help as a flag and emit help output.
  assert.match(installer, /--help/);
  assert.match(installer, /printInstallHelp|installHelp|HELP_TEXT|HELP_FLAG/i,
    "installer should have an explicit help-printing helper");
});

test("Batch D — install.cjs warns on unknown flags and logs MCP merges", () => {
  const installer = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");
  assert.match(installer, /KNOWN_FLAGS|knownFlags|UNKNOWN_FLAG|unknownFlags?/,
    "installer should track known flags");
  assert.match(installer, /unknown flag/i, "installer should warn on unknown flags");
  // MCP merge logging: when wrote = true, log the path.
  assert.match(installer, /mcp.*config.*written|wrote MCP|MCP.*\(updated\)|→ .*\.mcp\.json|MCP config: /i,
    "installer should log when MCP config is written");
});

test("Batch D — --init-method prints a Method quick-start banner", () => {
  const installer = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");
  assert.match(installer, /quick.start|Quick Start|QUICK_START/i,
    "installer should have a Method quick-start banner for --init-method");
  // Banner should reference at least the entry-point commands so users see the flow.
  assert.match(installer, /\/frenchie-method|\/requirement|\/method-check/);
});

test("v1.8.1 — state-check.md notes that advisory CAS does not apply to v1 reads", () => {
  const stateCheck = readFileSync(
    join(packageDirectory, "method", "skills", "core", "state-check.md"),
    "utf8"
  );
  // CAS section must explicitly carve out v1 reads.
  assert.match(stateCheck, /v1.*skip|v1 reads.*CAS|advisory CAS only applies to v2|v2 only|skip the drift check/i,
    "state-check.md should say advisory CAS only applies to v2 states");
  // Mention that the runtime synthesises lastModifiedAt for v1 — agents must not
  // compare those synthesised values across reads.
  assert.match(stateCheck, /synthe[ts]i[sz]ed?|defaulted|"now"/i,
    "state-check.md should explain that v1 lastModifiedAt is synthesised");
});

test("v1.8.1 — /redo notes that design → qa-analysis cascade is manual", () => {
  const redo = readFileSync(
    join(packageDirectory, "method", "commands", "redo.md"),
    "utf8"
  );
  // Manual cascade hint when design touches user-facing affordances.
  assert.match(redo, /user.facing affordances|button labels|control visibility|flows?/i,
    "/redo should hint at the design-affects-Gherkin case");
  assert.match(redo, /\/redo qa-analysis/, "/redo should suggest /redo qa-analysis as manual follow-up");
});

test("v1.8.1 — installer suggests close-match flag on typos", () => {
  const installer = readFileSync(join(packageDirectory, "bin", "install.cjs"), "utf8");
  assert.match(installer, /levenshtein|Did you mean|distance/i,
    "installer should compute close-match suggestions on unknown flags");
});

test("v1.8.1 — /job-done rationale notes that no auto-archive keeps /method-check deterministic", () => {
  const jobDone = readFileSync(
    join(packageDirectory, "method", "commands", "job-done.md"),
    "utf8"
  );
  assert.match(jobDone, /determinist|method-check|find features/i,
    "/job-done rationale should mention /method-check determinism");
});

test("v1.8.4 — Stage 4 (Verify) and close artifacts ship as templates: 07/08/09/10", () => {
  const templates = ["07-walkthrough.md", "08-review-report.md", "09-release-checklist.md", "10-postmortem.md"];
  for (const filename of templates) {
    const path = join(packageDirectory, "method", "templates", filename);
    assert.equal(existsSync(path), true, `${filename} template should ship`);
    const body = readFileSync(path, "utf8");
    assert.match(body, /^---\n[\s\S]*\n---/m, `${filename} should have frontmatter`);
    assert.match(body, /^# /m, `${filename} should have an H1`);
  }

  // 07 walkthrough — user POV checks
  const walkthrough = readFileSync(join(packageDirectory, "method", "templates", "07-walkthrough.md"), "utf8");
  assert.match(walkthrough, /artifactType:\s*walkthrough/);
  for (const section of ["AC Verification", "States", "Copy", "Data Behavior", "Errors"]) {
    assert.match(walkthrough, new RegExp(`## ${section}`), `walkthrough template should include ${section} section`);
  }

  // 08 review report — diff-vs-artifacts
  const review = readFileSync(join(packageDirectory, "method", "templates", "08-review-report.md"), "utf8");
  assert.match(review, /artifactType:\s*review-report/);
  for (const section of ["Scope", "Blocking Findings", "Quality Score", "Security", "Coverage", "Artifact Drift"]) {
    assert.match(review, new RegExp(`## ${section}`), `review-report template should include ${section} section`);
  }

  // 09 release checklist — sections come from /release-check.md
  const release = readFileSync(join(packageDirectory, "method", "templates", "09-release-checklist.md"), "utf8");
  assert.match(release, /artifactType:\s*release-checklist/);
  for (const section of ["CI/CD Status", "Tests", "Migrations", "Environment Variables", "Feature Flags", "Rollback", "Deploy Note", "Changelog", "Monitoring", "Risks", "Approval"]) {
    const escaped = section.replace(/\//g, "\\/");
    assert.match(release, new RegExp(`## ${escaped}`), `release-checklist template should include ${section} section`);
  }

  // 10 postmortem — sections come from /workflows/hotfix.md
  const postmortem = readFileSync(join(packageDirectory, "method", "templates", "10-postmortem.md"), "utf8");
  assert.match(postmortem, /artifactType:\s*postmortem/);
  for (const section of ["Timeline", "Root Cause", "Contributing Factors", "Customer Impact", "Fix", "Validation", "Action Items"]) {
    assert.match(postmortem, new RegExp(`## ${section}`), `postmortem template should include ${section} section`);
  }
});

test("v1.8.4 — /walkthrough, /pr-review, /job-done specify artifact contracts", () => {
  const walkthrough = readFileSync(join(packageDirectory, "method", "commands", "walkthrough.md"), "utf8");
  assert.match(walkthrough, /## Artifact Contract/);
  assert.match(walkthrough, /07-walkthrough\.md/);

  const prReview = readFileSync(join(packageDirectory, "method", "commands", "pr-review.md"), "utf8");
  assert.match(prReview, /## Artifact Contract/);
  assert.match(prReview, /08-review-report\.md/);

  const jobDone = readFileSync(join(packageDirectory, "method", "commands", "job-done.md"), "utf8");
  assert.match(jobDone, /## Postmortem Contract|## Artifact Contract/);
  assert.match(jobDone, /10-postmortem\.md/);
});

test("v1.8.4 — /release-check stays warning-only and does not contradict Method gates", () => {
  const releaseCheck = readFileSync(
    join(packageDirectory, "method", "commands", "release-check.md"),
    "utf8"
  );

  assert.doesNotMatch(releaseCheck, /Block on stale artifacts/i);
  assert.match(releaseCheck, /warning|warnings/i);
  assert.match(releaseCheck, /user.*confirm|explicit.*approval|user decides/i);
});

test("install --global (no --agent) rewrites the pinned spec on existing $HOME frenchie entries", async () => {
  // The 0.4.5 → 0.5.0 fix: running `install` from a project never updated
  // user-level configs (Antigravity, Claude Desktop, Windsurf/Zed globals)
  // because their `detect()` is hard-coded to false. Upgrade-mode `install
  // --global` walks every Tier A `mcp.global` path and rewrites entries
  // that already declare frenchie. This is the regression guard.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-global-scan-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-global-scan-home-"));

  // Seed three different global configs with stale (unpinned) frenchie
  // entries representing what a 0.3.x or 0.4.x install left behind.
  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });
  await writeFile(
    join(fakeHome, ".gemini", "antigravity", "mcp_config.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_ANTIGRAV_abcd1234", PATH: "/old/path" }
        }
      }
    })
  );
  await mkdir(join(fakeHome, ".codeium", "windsurf"), { recursive: true });
  await writeFile(
    join(fakeHome, ".codeium", "windsurf", "mcp_config.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie@0.3.0", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_WIND_abcd5678", PATH: "/old/path" }
        }
      }
    })
  );
  await mkdir(join(fakeHome, ".codex"), { recursive: true });
  await writeFile(
    join(fakeHome, ".codex", "config.toml"),
    [
      "[mcp_servers.frenchie]",
      'command = "npx"',
      'args = ["-y", "@lab94/frenchie@0.4.0", "mcp"]',
      "",
      "[mcp_servers.frenchie.env]",
      'FRENCHIE_API_KEY = "fr_CODEXG_efgh9999"',
      'PATH = "/old/path"'
    ].join("\n")
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Scanning global MCP configs/);
  assert.match(result.stdout, /\[Antigravity\]/);
  assert.match(result.stdout, /\[Windsurf\]/);
  assert.match(result.stdout, /\[Codex\]/);

  const installerVersion = JSON.parse(
    readFileSync(join(packageDirectory, "package.json"), "utf8")
  ).version as string;

  // Antigravity: pin rewritten, key preserved
  const antigrav = JSON.parse(
    readFileSync(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), "utf8")
  );
  assert.deepEqual(antigrav.mcpServers.frenchie.args, ["-y", `@lab94/frenchie@${installerVersion}`, "mcp"]);
  assert.equal(antigrav.mcpServers.frenchie.env.FRENCHIE_API_KEY, "fr_ANTIGRAV_abcd1234");

  // Windsurf: stale 0.3.0 pin replaced
  const wind = JSON.parse(
    readFileSync(join(fakeHome, ".codeium", "windsurf", "mcp_config.json"), "utf8")
  );
  assert.deepEqual(wind.mcpServers.frenchie.args, ["-y", `@lab94/frenchie@${installerVersion}`, "mcp"]);
  assert.equal(wind.mcpServers.frenchie.env.FRENCHIE_API_KEY, "fr_WIND_abcd5678");

  // Codex global TOML: same contract, different format
  const codexToml = readFileSync(join(fakeHome, ".codex", "config.toml"), "utf8");
  assert.match(
    codexToml,
    new RegExp(`args = \\["-y", "@lab94/frenchie@${installerVersion.replace(/\./g, "\\.")}", "mcp"\\]`)
  );
  assert.match(codexToml, /FRENCHIE_API_KEY = "fr_CODEXG_efgh9999"/);
});

test("install --global (no --agent) prints help and exits cleanly when no $HOME configs declare frenchie", async () => {
  // First-time global install must NOT happen via upgrade-mode. If a user
  // has never set up global Frenchie, `install --global` (no --agent)
  // should report nothing-to-do and point at the explicit first-install
  // commands rather than silently writing new configs under $HOME.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-global-empty-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-global-empty-home-"));

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /No existing Frenchie entries found/);
  assert.match(result.stdout, /install --agent <name> --global/);
  assert.match(result.stdout, /install --all --global/);
  // Crucially, no config files were created under $HOME.
  assert.equal(existsSync(join(fakeHome, ".gemini", "antigravity", "mcp_config.json")), false);
  assert.equal(existsSync(join(fakeHome, ".claude.json")), false);
});

test("install --global (no --agent) leaves $HOME configs without a frenchie entry untouched", async () => {
  // Upgrade-mode must not surprise-install. A user with a populated
  // ~/.cursor/mcp.json that has other servers but no frenchie entry should
  // see no change to that file.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-global-skip-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-global-skip-home-"));

  await mkdir(join(fakeHome, ".cursor"), { recursive: true });
  const otherOnlyConfig = JSON.stringify({
    mcpServers: {
      "some-other-server": {
        command: "node",
        args: ["server.js"]
      }
    }
  });
  await writeFile(join(fakeHome, ".cursor", "mcp.json"), otherOnlyConfig);

  // Seed a real frenchie entry somewhere else so the run isn't a no-op
  // (otherwise the API-key prompt path would short-circuit before we
  // exercise the skip behaviour).
  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });
  await writeFile(
    join(fakeHome, ".gemini", "antigravity", "mcp_config.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_REUSE_THIS_abcd1234" }
        }
      }
    })
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  // Cursor config bytes unchanged.
  const cursorAfter = readFileSync(join(fakeHome, ".cursor", "mcp.json"), "utf8");
  assert.equal(cursorAfter, otherOnlyConfig, "Cursor global config without frenchie entry must not be modified");
  // Antigravity config got rewritten with the current pin.
  const antigrav = JSON.parse(
    readFileSync(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), "utf8")
  );
  const installerVersion = JSON.parse(
    readFileSync(join(packageDirectory, "package.json"), "utf8")
  ).version as string;
  assert.deepEqual(antigrav.mcpServers.frenchie.args, ["-y", `@lab94/frenchie@${installerVersion}`, "mcp"]);
});

test("install --global rewrites entries nested under ~/.claude.json projects[*].mcpServers in place", async () => {
  // Claude Code's `claude mcp add frenchie` from inside a project lands
  // entries under `projects[<absPath>].mcpServers.frenchie`, not at the
  // top level. `findFrenchieServerEntry` walks both layouts, so upgrade-
  // mode would correctly *detect* the nested entry — but the old
  // implementation called `mergeJsonMcpServers`, which always wrote to
  // the top level. Result: a fresh top-level entry on the new pin, and a
  // stale 0.3.0 entry left under projects[<path>] that Claude Code in
  // that project would still spawn. This test pins the new in-place
  // rewrite path down.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-projects-nested-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-projects-nested-home-"));
  const projectPath = "/work/some-project";

  await writeFile(
    join(fakeHome, ".claude.json"),
    JSON.stringify({
      projects: {
        [projectPath]: {
          mcpServers: {
            frenchie: {
              command: "npx",
              args: ["-y", "@lab94/frenchie@0.3.0", "mcp"],
              env: { FRENCHIE_API_KEY: "fr_NESTED_abcd1234", PATH: "/old/path" }
            }
          }
        }
      }
    })
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[Claude Code\]/);

  const installerVersion = JSON.parse(
    readFileSync(join(packageDirectory, "package.json"), "utf8")
  ).version as string;

  const after = JSON.parse(readFileSync(join(fakeHome, ".claude.json"), "utf8"));
  // Nested entry must be rewritten with the current pin and original key.
  const nestedFrenchie = after.projects[projectPath].mcpServers.frenchie;
  assert.deepEqual(nestedFrenchie.args, ["-y", `@lab94/frenchie@${installerVersion}`, "mcp"]);
  assert.equal(nestedFrenchie.env.FRENCHIE_API_KEY, "fr_NESTED_abcd1234");
  // No surprise top-level entry was created — the old buggy path would
  // create one at top level while leaving the nested 0.3.0 stale.
  assert.equal(after.mcpServers, undefined, "no surprise top-level mcpServers should be created when only nested entry exists");
});

test("install --global with --api-key rotates every config to the new key", async () => {
  // Rotation contract: when `--api-key` is passed explicitly, the
  // upgrade-mode preserves nothing — every entry it touches gets the
  // new key. Without this test, someone could change `explicitKey` to
  // `?? perFileKey` (preserving instead of rotating) and CI wouldn't
  // catch the regression. Rotation is the inverse of the "preserve
  // per-file keys" promise, both have to be testable.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-rotation-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-rotation-home-"));

  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });
  await writeFile(
    join(fakeHome, ".gemini", "antigravity", "mcp_config.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_OLD_ANTIGRAV_abcd" }
        }
      }
    })
  );
  await mkdir(join(fakeHome, ".cursor"), { recursive: true });
  await writeFile(
    join(fakeHome, ".cursor", "mcp.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_OLD_CURSOR_efgh" }
        }
      }
    })
  );

  const result = spawnSync(
    "node",
    [
      join(packageDirectory, "bin", "install.cjs"),
      "install",
      "--global",
      "--api-key",
      "fr_ROTATED_NEW_zzzz1234"
    ],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const antigrav = JSON.parse(
    readFileSync(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), "utf8")
  );
  const cursor = JSON.parse(readFileSync(join(fakeHome, ".cursor", "mcp.json"), "utf8"));
  assert.equal(antigrav.mcpServers.frenchie.env.FRENCHIE_API_KEY, "fr_ROTATED_NEW_zzzz1234");
  assert.equal(cursor.mcpServers.frenchie.env.FRENCHIE_API_KEY, "fr_ROTATED_NEW_zzzz1234");
});

test("install --global ignores FRENCHIE_API_KEY env and preserves per-file keys", async () => {
  // Regression guard for the env-override bug: if upgrade-mode falls back
  // to `process.env.FRENCHIE_API_KEY` to seed writes, a user with
  // `export FRENCHIE_API_KEY=fr_X` in their shell would see that single
  // key written into every existing config. The fix is "only --api-key
  // rotates"; this test pins it.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-env-noop-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-env-noop-home-"));

  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });
  await writeFile(
    join(fakeHome, ".gemini", "antigravity", "mcp_config.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_PRESERVE_THIS_aaaa1234" }
        }
      }
    })
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "fr_SHELL_EXPORT_should_NOT_win" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const antigrav = JSON.parse(
    readFileSync(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), "utf8")
  );
  assert.equal(
    antigrav.mcpServers.frenchie.env.FRENCHIE_API_KEY,
    "fr_PRESERVE_THIS_aaaa1234",
    "shell-exported FRENCHIE_API_KEY must not silently overwrite per-file keys"
  );
});

test("install --global skips entries that have no FRENCHIE_API_KEY to reuse", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-no-key-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-no-key-home-"));

  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });
  // Frenchie entry exists but env block is empty — no key to reuse.
  const beforeRaw = JSON.stringify({
    mcpServers: {
      frenchie: {
        command: "npx",
        args: ["-y", "@lab94/frenchie@0.3.0", "mcp"]
      }
    }
  });
  await writeFile(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), beforeRaw);

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /skipped: existing entry has no FRENCHIE_API_KEY to reuse/);
  // Summary line counts the no-key entry as skipped, not updated.
  assert.match(result.stdout, /Done\. 0 global config\(s\) updated/);

  // File on disk is unchanged — the stale 0.3.0 pin stays, but at least we
  // didn't blow it away with a buildMcpEntry that would lose the original
  // command/args without authority to do so.
  const after = readFileSync(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), "utf8");
  assert.equal(after, beforeRaw);
});

test("install --global rewrites Zed context_servers entries (json-zed-context-servers format)", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-zed-global-scan-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-zed-global-scan-home-"));

  await mkdir(join(fakeHome, ".config", "zed"), { recursive: true });
  await writeFile(
    join(fakeHome, ".config", "zed", "settings.json"),
    JSON.stringify({
      context_servers: {
        frenchie: {
          source: "custom",
          command: "npx",
          args: ["-y", "@lab94/frenchie@0.3.0", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_ZED_KEY_abcd1234" }
        },
        "other-server": { source: "custom", command: "other" }
      }
    })
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[Zed\]/);

  const installerVersion = JSON.parse(
    readFileSync(join(packageDirectory, "package.json"), "utf8")
  ).version as string;

  const after = JSON.parse(readFileSync(join(fakeHome, ".config", "zed", "settings.json"), "utf8"));
  assert.equal(after.context_servers.frenchie.source, "custom");
  assert.deepEqual(after.context_servers.frenchie.args, ["-y", `@lab94/frenchie@${installerVersion}`, "mcp"]);
  assert.equal(after.context_servers.frenchie.env.FRENCHIE_API_KEY, "fr_ZED_KEY_abcd1234");
  // Neighbour entry preserved.
  assert.equal(after.context_servers["other-server"].command, "other");
});

test("install --global summary count matches the number of files actually rewritten", async () => {
  // Pinned regression guard for issue #3 in PR review: when a candidate
  // is skipped mid-loop (e.g. no FRENCHIE_API_KEY to reuse), the summary
  // line must reflect the real write count, not the unfiltered candidate
  // count. A wrong "1 updated" with 0 actual writes would tell the user
  // the upgrade succeeded when the file on disk is still stale.
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-summary-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-summary-home-"));

  // Antigravity entry has a key (will be updated). Windsurf entry has no key
  // (will be skipped). Final count must be 1, not 2.
  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });
  await writeFile(
    join(fakeHome, ".gemini", "antigravity", "mcp_config.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"],
          env: { FRENCHIE_API_KEY: "fr_HAS_KEY_aaaa1234" }
        }
      }
    })
  );
  await mkdir(join(fakeHome, ".codeium", "windsurf"), { recursive: true });
  await writeFile(
    join(fakeHome, ".codeium", "windsurf", "mcp_config.json"),
    JSON.stringify({
      mcpServers: {
        frenchie: {
          command: "npx",
          args: ["-y", "@lab94/frenchie", "mcp"]
          // no env.FRENCHIE_API_KEY → must be skipped, not counted as updated
        }
      }
    })
  );

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Done\. 1 global config\(s\) updated/);
  // Both Antigravity (has key, updated) and Windsurf (no key, skipped) are
  // candidates so neither shows up in `skipped` for "no frenchie entry".
  // The skip count covers Windsurf only via the "no API key" branch.
  assert.match(result.stdout, /skipped: existing entry has no FRENCHIE_API_KEY/);
});

test("install --global --dry-run scans without writing", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-skill-global-dry-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-skill-global-dry-home-"));

  await mkdir(join(fakeHome, ".gemini", "antigravity"), { recursive: true });
  const before = JSON.stringify({
    mcpServers: {
      frenchie: {
        command: "npx",
        args: ["-y", "@lab94/frenchie@0.3.0", "mcp"],
        env: { FRENCHIE_API_KEY: "fr_DRY_abcd1234" }
      }
    }
  });
  await writeFile(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), before);

  const result = spawnSync(
    "node",
    [join(packageDirectory, "bin", "install.cjs"), "install", "--global", "--dry-run"],
    {
      cwd: projectDirectory,
      encoding: "utf8",
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\[plan\] update/);
  // File on disk is unchanged.
  const after = readFileSync(join(fakeHome, ".gemini", "antigravity", "mcp_config.json"), "utf8");
  assert.equal(after, before);
});

function readMethodDoc(...segments: string[]): string {
  return readFileSync(join(packageDirectory, "method", ...segments), "utf8");
}

function walkMarkdownFiles(root: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(root)) {
    const full = join(root, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walkMarkdownFiles(full));
    } else if (entry.endsWith(".md")) {
      files.push(full);
    }
  }
  return files;
}

test("Lead / Implementer mode — workflow doc covers roles, gates, git, tracks, and status lines", () => {
  const workflow = readMethodDoc("workflows", "lead-implementer.md");

  for (const heading of [
    "## When It Applies",
    "## Roles",
    "## Session Order",
    "## Gates Before Code",
    "## Git Conventions",
    "## Parallel Tracks",
    "## Status Lines",
    "## Running the Implementer"
  ]) {
    assert.ok(workflow.toLowerCase().includes(heading.toLowerCase()), `workflow should have ${heading}`);
  }

  for (const phrase of [
    "Lead",
    "Implementer",
    "Designer",
    "Reader",
    "Owner",
    "fixable here",
    "/fix-review",
    "final commit",
    "one topic at a time",
    "decisions[]",
    "away mode",
    "PR-READY",
    "QUESTIONS-CLEARED",
    "PROTOTYPE-READY",
    "BLOCKED"
  ]) {
    assert.ok(workflow.toLowerCase().includes(phrase.toLowerCase()), `workflow should mention ${phrase}`);
  }

  assert.match(workflow, /splits the findings:\s*\n\s*- \*\*fixable here\*\*/);
  assert.match(workflow, /\/walkthrough/);
  assert.match(workflow, /commit and push policy/i);
  assert.match(workflow, /away-mode: deferred question/);
  const awayStart = workflow.indexOf("Away mode");
  const awaySection = workflow.slice(awayStart, workflow.indexOf("\n## ", awayStart));
  assert.match(awaySection, /openQuestions\[\]/);
  const close = workflow.indexOf("**Close.**");
  assert.ok(close >= 0 && workflow.indexOf("/release-check", close) > close, "/release-check belongs to the Close step");
  assert.match(readMethodDoc("workflows", "standard-feature.md"), /\/release-check`? when recommended/);
});

test("Lead / Implementer mode — orchestrator documents execution mode in the output contract", () => {
  const orchestrator = readMethodDoc("commands", "frenchie-method.md");
  const selected = orchestrator.indexOf("\n## Selected Workflow");
  const roles = orchestrator.indexOf("\n## Roles / Execution Mode");
  const current = orchestrator.indexOf("\n## Current State");

  assert.ok(selected >= 0 && roles > selected && current > roles, "Roles / Execution Mode sits between Selected Workflow and Current State");
  assert.match(orchestrator, /workflows\/lead-implementer\.md/);
  assert.match(orchestrator, /Medium/);
  assert.match(orchestrator, /Large/);
  assert.match(orchestrator, /decisions\[\]/);
});

test("Lead / Implementer mode — handoff template carries the contract", () => {
  const template = readMethodDoc("templates", "11-implementer-handoff.md");

  assert.match(template, /artifactType: implementer-handoff/);
  assert.match(template, /frenchieMethodVersion: 1/);
  assert.match(template, /stage: task-plan/);

  for (const pattern of [/cd </, /&&/, /never push/i, /dependency/i, /stop and report/i, /300 words/i, /pass\/fail/i, /kill/i, /secret/i, /commit policy/i]) {
    assert.match(template, pattern);
  }
});

test("Lead / Implementer mode — command docs link the workflow and carry mode rules", () => {
  const expectations: Array<[string, RegExp[]]> = [
    ["task-plan.md", [/11-implementer-handoff\.md/, /execution-mode/, /away mode/i, /away-mode: deferred question/]],
    ["implement.md", [/11-implementer-handoff\.md/, /away-mode: deferred question/]],
    ["pr-review.md", [/fixable here/i, /later/i]],
    ["fix-review.md", [/same Implementer/i, /failing test/i]],
    ["job-done.md", [/push once/i, /push policy/i, /CI once/i, /draft/i, /merge/i]],
    ["run-test.md", [/final commit/i]]
  ];

  for (const [file, patterns] of expectations) {
    const text = readMethodDoc("commands", file);
    assert.match(text, /workflows\/lead-implementer\.md/, `${file} should link the workflow`);
    for (const pattern of patterns) {
      assert.match(text, pattern, `${file} should match ${pattern}`);
    }
  }
});

test("Lead / Implementer mode — create-pr exception lives inside the PR template", () => {
  const createPr = readMethodDoc("commands", "create-pr.md");
  const template = createPr.indexOf("## PR Description Template");
  assert.ok(template >= 0);
  const mentions = createPr.match(/lead-implementer/g) ?? [];
  assert.equal(mentions.length, 1, "create-pr.md should mention the workflow once");
  const afterTemplate = createPr.slice(template);
  assert.match(afterTemplate, /Exception/);
  assert.match(afterTemplate, /workflows\/lead-implementer\.md/);
});

test("Lead / Implementer mode — design doc defines the clickable prototype gate", () => {
  const design = readMethodDoc("commands", "design.md");

  for (const phrase of ["index.html", "proto.js", "proto.css", "preset", "theme", "http", "Designer", "decisions[]"]) {
    assert.ok(design.includes(phrase), `design.md should mention ${phrase}`);
  }
});

test("Lead / Implementer mode — every adapter explains how to run the Implementer", () => {
  for (const host of ["claude-code", "codex", "cursor", "antigravity", "generic"]) {
    const routing = readMethodDoc("adapters", host, "routing.md");
    const start = routing.indexOf("## Running the Implementer");
    assert.ok(start >= 0, `${host} should have a Running the Implementer section`);
    const section = routing.slice(start);
    assert.match(section, /11-implementer-handoff\.md/, `${host} should name the handoff`);
    assert.match(section, /second [\w ]{0,20}(session|agent|chat)/i, `${host} should describe a second session`);
    assert.match(section, /role switch/i, `${host} should describe the role switch`);
    assert.match(section, /lower assurance/i, `${host} should flag lower assurance`);
    assert.match(section, /diff/i, `${host} should say the Lead reviews only the diff`);
    if (host === "claude-code") assert.doesNotMatch(section, /run_in_background/);
    if (host === "antigravity") assert.match(section, /second Antigravity session/i);
  }
});

test("Lead / Implementer mode — Method docs stay host-neutral outside adapters", () => {
  const methodRoot = join(packageDirectory, "method");
  const files = walkMarkdownFiles(methodRoot).filter((file) => !file.includes(`${join(methodRoot, "adapters")}`));
  assert.ok(files.length > 0);

  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(
      text,
      /\b(opus|sonnet|haiku|gpt-\d|subagent_type|run_in_background|SendMessage)\b/i,
      `${file} should not name vendor models or host tools`
    );
  }
});

test("Lead / Implementer mode — shipped Method docs hold nothing private", () => {
  const files = [
    ...walkMarkdownFiles(join(packageDirectory, "method")),
    join(packageDirectory, "skills", "frenchie-method", "SKILL.md")
  ];

  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /[\u0E00-\u0E7F]/, `${file} should not contain Thai text`);
    assert.doesNotMatch(text, /github\.com\/Lab94\/frenchie(?!-skill)/, `${file} should not link the private repo`);
    assert.doesNotMatch(text, /\/Users\//, `${file} should not contain user home paths`);
    assert.doesNotMatch(text, /\.nvm\//, `${file} should not contain version-manager paths`);
  }
});

const METHOD_TREE_BY_TARGET: Record<string, string[]> = {
  claude: [".claude", "frenchie-method", "method"],
  codex: [".agents", "skills", "frenchie-method", "method"],
  antigravity: [".agent", "skills", "frenchie-method", "method"],
  cursor: [".agent", "skills", "frenchie-method", "method"],
  windsurf: [".agent", "skills", "frenchie-method", "method"],
  vscode: [".agent", "skills", "frenchie-method", "method"],
  gemini: [".agent", "skills", "frenchie-method", "method"],
  zed: [".agent", "skills", "frenchie-method", "method"],
  generic: [".agent", "skills", "frenchie-method", "method"]
};

const METHOD_SECTIONS = "adapters|commands|references|skills|templates|workflows";

// Backticked paths into the Method tree, e.g. `workflows/spike.md` or `<prefix>/method/templates/`.
// A path such as `.claude/commands/*.md` is the agent's own folder, not Method's, so it is not matched.
function methodPathReferences(text: string): string[] {
  const pattern = new RegExp("`((?:(?:[\\w.-]+/)*method/)?(?:" + METHOD_SECTIONS + ")/[^`\\s]*)`", "g");
  return [...text.matchAll(pattern)].map((match) => match[1] ?? "");
}

// `adapters/<host>/routing.md` stands for one file per host, so check the folder before the placeholder.
function withoutPlaceholder(reference: string): string {
  return reference.includes("<") ? reference.slice(0, reference.indexOf("<")) : reference;
}

async function runInstaller(args: string[], projectDirectory?: string) {
  const cwd = projectDirectory ?? (await mkdtemp(join(tmpdir(), "frenchie-method-files-")));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-method-files-home-"));
  const result = spawnSync("node", [join(packageDirectory, "bin", "install.cjs"), ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return { cwd, stdout: result.stdout };
}

for (const [target, treeSegments] of Object.entries(METHOD_TREE_BY_TARGET)) {
  test(`install --agent ${target} installs every Method file that the installed docs name`, async () => {
    const { cwd } = await runInstaller(["install", "--agent", target, "--non-interactive"]);
    const methodSource = join(packageDirectory, "method");
    const installedTree = join(cwd, ...treeSegments);

    const shipped = walkMarkdownFiles(methodSource).map((file) => relative(methodSource, file));
    assert.ok(shipped.length > 0, `${target}: the package should ship Method files`);
    for (const file of shipped) {
      assert.ok(existsSync(join(installedTree, file)), `${target}: ${file} should be installed`);
    }

    // Docs inside the tree use paths relative to it and are covered by the next test. A skill file
    // next to the tree (Codex, Antigravity) may also name paths relative to its own folder.
    // Rules files without a .md extension (.cursorrules, .windsurfrules, .rules) hold the inlined rules.
    const plainRulesFiles = [".cursorrules", ".windsurfrules", ".rules"].map((name) => join(cwd, name)).filter(existsSync);
    const installedDocs = [...walkMarkdownFiles(cwd), ...plainRulesFiles].filter((file) => !file.startsWith(installedTree + sep));
    let checked = 0;
    for (const file of installedDocs) {
      for (const reference of methodPathReferences(readFileSync(file, "utf8"))) {
        const path = withoutPlaceholder(reference);
        const bases = file.endsWith(`${sep}SKILL.md`) ? [cwd, dirname(file)] : [cwd];
        assert.ok(
          bases.some((base) => existsSync(join(base, path))),
          `${target}: ${relative(cwd, file)} names ${reference}, which is not in the project`
        );
        checked += 1;
      }
    }
    assert.ok(checked > 0, `${target}: expected at least one Method path in the installed docs`);
  });
}

test("Method docs only name Method files that ship in the package", () => {
  const methodSource = join(packageDirectory, "method");
  for (const file of walkMarkdownFiles(methodSource)) {
    for (const reference of methodPathReferences(readFileSync(file, "utf8"))) {
      const path = withoutPlaceholder(reference).replace(/^method\//, "");
      assert.ok(existsSync(join(methodSource, path)), `${relative(methodSource, file)} names ${reference}, which does not ship`);
    }
  }
});

test("Claude Code commands name the installed Method path, not a path relative to the package", async () => {
  const { cwd } = await runInstaller(["install", "--agent", "claude", "--non-interactive"]);
  const command = readFileSync(join(cwd, ".claude", "commands", "frenchie-method.md"), "utf8");
  assert.match(command, /`\.claude\/frenchie-method\/method\/workflows\/lead-implementer\.md`/);
  assert.equal(existsSync(join(cwd, ".claude", "skills")), false, "a .claude skill would shadow /frenchie-method");
});

test("Codex command wrappers say which folder Method paths are relative to", async () => {
  const { cwd } = await runInstaller(["install", "--agent", "codex", "--non-interactive"]);
  const wrapper = readFileSync(join(cwd, ".agents", "skills", "task-plan", "SKILL.md"), "utf8");
  assert.match(wrapper, /relative to `\.agents\/skills\/frenchie-method\/method\/`/);
});

for (const [target, name] of [
  ["claude", "Claude Code"],
  ["cursor", "Cursor"],
  ["windsurf", "Windsurf"],
  ["gemini", "Gemini CLI"],
  ["zed", "Zed"]
] as const) {
  test(`Method files from install --agent ${target} do not make auto-detect pick up another agent`, async () => {
    const { cwd } = await runInstaller(["install", "--agent", target, "--non-interactive"]);
    const { stdout } = await runInstaller(["install", "--dry-run", "--non-interactive"], cwd);
    const detected = [...stdout.matchAll(/^ {2}\[([A-Z][^\]]*)\]$/gm)].map((match) => match[1]);
    assert.deepEqual(detected, [name]);
  });
}

test("update adds the Method files to a project that was installed without them", async () => {
  const { cwd } = await runInstaller(["install", "--agent", "claude", "--non-interactive"]);
  const tree = join(cwd, ".claude", "frenchie-method");
  await rm(tree, { recursive: true, force: true });
  await runInstaller(["update"], cwd);
  assert.ok(existsSync(join(tree, "method", "workflows", "lead-implementer.md")), "update should restore the Method files");
});

test("install --dry-run lists the Method folder and writes nothing", async () => {
  const { cwd, stdout } = await runInstaller(["install", "--agent", "claude", "--dry-run", "--non-interactive"]);
  assert.match(stdout, /\[plan\] copy Method source into \.claude\/frenchie-method\/method\//);
  assert.deepEqual(readdirSync(cwd), []);
});

test("inlined rules do not name a bare `method/` folder that is missing from the project", async () => {
  for (const [target, file] of [
    ["claude", join(".claude", "instructions.md")],
    ["cursor", ".cursorrules"]
  ] as const) {
    const { cwd } = await runInstaller(["install", "--agent", target, "--non-interactive"]);
    const text = readFileSync(join(cwd, file), "utf8");
    assert.equal(text.includes("`method/`"), false, `${target}: ${file} should not name a bare method/ folder`);
  }
});
