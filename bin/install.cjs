#!/usr/bin/env node

/**
 * @lab94/frenchie CLI
 *
 * Usage:
 *   npx @lab94/frenchie install                    — auto-detect + install (project-level only)
 *   npx @lab94/frenchie install --agent <name>     — install for a specific agent
 *   npx @lab94/frenchie install --all              — install for every supported agent
 *   npx @lab94/frenchie install --global           — allow writes to $HOME configs
 *   npx @lab94/frenchie install --api-key fr_...   — seed the MCP config with an API key (re-runs reuse the existing key automatically)
 *   npx @lab94/frenchie install --init-method      — create .frenchie/method.config.json
 *   npx @lab94/frenchie install --no-init-method   — skip Method config initialization
 *   npx @lab94/frenchie install --non-interactive  — never prompt
 *   npx @lab94/frenchie login                      — create an API key and write MCP config
 *   npx @lab94/frenchie list                       — list bundled skills
 *   npx @lab94/frenchie setup                      — print MCP setup instructions
 *   npx @lab94/frenchie update                     — re-run installers for already-installed agents
 *   npx @lab94/frenchie mcp                        — run the bundled stdio MCP server (used by MCP clients)
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const readline = require("readline");
const { execFileSync } = require("child_process");

const SKILLS_DIR = path.join(__dirname, "..", "skills");
const METHOD_DIR = path.join(__dirname, "..", "method");
const PROJECT_ROOT = process.cwd();
const HOME = os.homedir();
const SECRET_FILE_MODE = 0o600;

// Pin the package spec in every MCP config we write. Unpinned `@lab94/frenchie`
// lets npx serve whatever is cached — users who upgraded the installer still
// spawned the older cached server, which defeated 0.3.0's stdio-metadata
// contract. Reading version directly from our own manifest keeps pin and
// package in lockstep without a separate config step.
const PACKAGE_SPEC = `@lab94/frenchie@${require("../package.json").version}`;

const argv = process.argv.slice(2);
const command = argv[0];
const rawFlags = argv.slice(1);

// ─── Flag parsing ─────────────────────────────────────────────────────────────

function hasFlag(flag) {
  return rawFlags.includes(flag);
}

function flagValue(flag) {
  const idx = rawFlags.indexOf(flag);
  if (idx === -1) return null;
  const value = rawFlags[idx + 1];
  if (!value || value.startsWith("--")) return null;
  return value;
}

const DRY_RUN = hasFlag("--dry-run");
const INSTALL_ALL = hasFlag("--all");
const GLOBAL_MODE = hasFlag("--global");
const AGENT_FLAG = flagValue("--agent");
const CLI_API_KEY = flagValue("--api-key");
const INIT_METHOD = hasFlag("--init-method");
const NO_INIT_METHOD = hasFlag("--no-init-method");
const NON_INTERACTIVE = hasFlag("--non-interactive");
const METHOD_ARTIFACT_LANGUAGE = flagValue("--method-artifact-language");
const DEVICE_LOGIN_API_BASE_URL = (process.env.FRENCHIE_API_BASE_URL || "https://api.getfrenchie.dev").replace(/\/+$/, "");
const HELP_FLAG = hasFlag("--help") || hasFlag("-h");

// KNOWN_FLAGS lists every flag the installer accepts. Surfacing unknowns helps
// users spot typos like `--api-keys fr_...` (extra "s") that would otherwise
// silently leave the install unauthenticated.
const KNOWN_FLAGS = new Set([
  "--dry-run",
  "--all",
  "--global",
  "--agent",
  "--api-key",
  "--init-method",
  "--no-init-method",
  "--non-interactive",
  "--method-artifact-language",
  "--help",
  "-h"
]);

// Flags that consume the next argv as their value — used by detectUnknownFlags
// so it doesn't mistake a flag value (e.g. "fr_..." after --api-key) for an
// unknown flag.
const FLAGS_WITH_VALUES = new Set(["--agent", "--api-key", "--method-artifact-language"]);

function detectUnknownFlags() {
  const unknown = [];
  for (let i = 0; i < rawFlags.length; i += 1) {
    const arg = rawFlags[i];
    if (!arg.startsWith("-")) continue;
    if (KNOWN_FLAGS.has(arg)) {
      if (FLAGS_WITH_VALUES.has(arg)) i += 1;
      continue;
    }
    unknown.push(arg);
  }
  return unknown;
}

// Suggest a known flag when a user types something close. Catches the
// common typo class (--api-keys → --api-key, --globl → --global) without
// changing the warn-and-continue policy.
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function suggestKnownFlag(unknownFlag) {
  let best = null;
  for (const known of KNOWN_FLAGS) {
    if (known === "-h") continue;
    const distance = levenshtein(unknownFlag, known);
    if (distance > 2) continue;
    if (!best || distance < best.distance) {
      best = { flag: known, distance };
    }
  }
  return best ? best.flag : null;
}

function warnUnknownFlags() {
  const unknown = detectUnknownFlags();
  if (unknown.length === 0) return;
  for (const flag of unknown) {
    const suggestion = suggestKnownFlag(flag);
    if (suggestion) {
      console.warn(`! Unknown flag: ${flag}. Did you mean \`${suggestion}\`?`);
    } else {
      console.warn(`! Unknown flag: ${flag}`);
    }
  }
  console.warn(`  Run \`npx @lab94/frenchie ${command || "help"} --help\` for the full flag list.`);
  console.warn(`  Continuing — Frenchie does not block on unknown flags.`);
  console.warn();
}

const METHOD_CONFIG = {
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
  skillTriggers: {
    "frenchie-method": [],
    "method-check": [],
    redo: [],
    "prepare-feature": [],
    "documenting-code": [],
    requirement: [],
    "qa-analysis": [],
    design: [],
    "security-review": [],
    "sa-analysis": [],
    "task-plan": [],
    implement: [],
    "run-test": [],
    walkthrough: [],
    "create-pr": [],
    "pr-review": [],
    "quality-score": [],
    "fix-review": [],
    "systematic-debug": [],
    "release-check": [],
    release: [],
    "job-done": []
  }
};

const METHOD_GITIGNORE = "cache/\ntmp/\nasync/\n*.log\n*.local.json\n";

const METHOD_COMMAND_ALIASES = {
  "qa-analysis.md": ["test-case.md", "frenchie-qa-analysis.md", "frenchie-test-case.md"],
  "sa-analysis.md": ["implementation-plan.md", "frenchie-sa-analysis.md", "frenchie-implementation-plan.md"],
  "pr-review.md": ["review-pr.md", "frenchie-pr-review.md", "frenchie-review-pr.md"],
  "systematic-debug.md": ["debug.md", "fix-bug.md", "frenchie-systematic-debug.md", "frenchie-debug.md", "frenchie-fix-bug.md"],
  "method-check.md": ["frenchie-method-check.md"],
  "prepare-feature.md": ["frenchie-prepare-feature.md"],
  "documenting-code.md": ["frenchie-documenting-code.md"],
  "requirement.md": ["frenchie-requirement.md"],
  "design.md": ["frenchie-design.md"],
  "security-review.md": ["frenchie-security-review.md"],
  "task-plan.md": ["frenchie-task-plan.md"],
  "implement.md": ["frenchie-implement.md"],
  "run-test.md": ["frenchie-run-test.md"],
  "walkthrough.md": ["frenchie-walkthrough.md"],
  "create-pr.md": ["frenchie-create-pr.md"],
  "quality-score.md": ["frenchie-quality-score.md"],
  "fix-review.md": ["frenchie-fix-review.md"],
  "release-check.md": ["frenchie-release-check.md"],
  "release.md": ["frenchie-release.md"],
  "job-done.md": ["frenchie-job-done.md"]
};

const PRD_METHOD_COMMAND_FILES = [
  "refine-requirement.md",
  "user-story.md",
  "scope-check.md",
  "open-questions.md",
  "stakeholder-summary.md",
  "impact-analysis.md",
  "api-design.md",
  "db-design.md",
  "architecture-review.md",
  "risk-analysis.md",
  "regression-test.md",
  "e2e-scenario.md",
  "test-data.md",
  "bug-repro.md",
  "write-unit-test.md",
  "update-docs.md",
  "performance-review.md",
  "rollback-plan.md",
  "changelog.md",
  "incident-report.md",
  "postmortem.md"
];

// ─── Agent registry ───────────────────────────────────────────────────────────

function homePath(...segments) {
  return path.join(HOME, ...segments);
}

function projectPath(...segments) {
  return path.join(PROJECT_ROOT, ...segments);
}

function claudeDesktopGlobalPath() {
  if (process.platform === "darwin") {
    return homePath("Library", "Application Support", "Claude", "claude_desktop_config.json");
  }
  if (process.platform === "win32") {
    const appData = process.env.APPDATA;
    if (appData) return path.join(appData, "Claude", "claude_desktop_config.json");
    return homePath("AppData", "Roaming", "Claude", "claude_desktop_config.json");
  }
  return homePath(".config", "Claude", "claude_desktop_config.json");
}

function antigravityGlobalPath() {
  return homePath(".gemini", "antigravity", "mcp_config.json");
}

const DOCS_BASE = "https://getfrenchie.dev/docs/tools";

const AGENT_ALIASES = {
  "claude-code": "claude"
};

function normalizeAgentKey(key) {
  return AGENT_ALIASES[key] || key;
}

const AGENTS_TIER_A = {
  claude: {
    name: "Claude Code",
    detect: () => fs.existsSync(projectPath(".claude")),
    installSkill: installClaudeSkill,
    mcp: {
      project: { path: projectPath(".mcp.json"), format: "json-mcp-servers" },
      global: { path: homePath(".claude.json"), format: "json-mcp-servers" }
    },
    hint: {
      restart: "Restart Claude Code.",
      invocations: ["/ocr TOR.pdf", "/transcribe meeting.mp3", "/frenchie-status"],
      docsUrl: `${DOCS_BASE}/claude-code`,
      notes: []
    }
  },
  cursor: {
    name: "Cursor",
    detect: () =>
      fs.existsSync(projectPath(".cursorrules")) || fs.existsSync(projectPath(".cursor")),
    installSkill: installCursorSkill,
    mcp: {
      project: { path: projectPath(".cursor", "mcp.json"), format: "json-mcp-servers" },
      global: { path: homePath(".cursor", "mcp.json"), format: "json-mcp-servers" }
    },
    hint: {
      restart: "Restart Cursor (or reload MCP settings).",
      invocations: ["Use Frenchie to OCR TOR.pdf"],
      docsUrl: `${DOCS_BASE}/cursor`,
      notes: [
        "First-time install can land with the MCP server disabled in Cursor Settings.",
        "If you see \"MCP server does not exist: frenchie\", open Settings → MCP and toggle `frenchie` on.",
        "https://getfrenchie.dev/docs/troubleshooting#mcp-server-does-not-exist-cursor"
      ]
    }
  },
  codex: {
    name: "Codex",
    detect: () =>
      fs.existsSync(projectPath("AGENTS.md")) ||
      fs.existsSync(projectPath(".agents")) ||
      fs.existsSync(projectPath(".codex")),
    installSkill: installCodexSkill,
    mcp: {
      project: { path: projectPath(".codex", "config.toml"), format: "toml-codex" },
      global: { path: homePath(".codex", "config.toml"), format: "toml-codex" }
    },
    hint: {
      restart: "Restart Codex.",
      invocations: ["/frenchie TOR.pdf", "@frenchie ocr TOR.pdf", "OCR TOR.pdf with Frenchie"],
      docsUrl: `${DOCS_BASE}/codex`,
      notes: [
        "The MCP panel labels frenchie as \"Auth unsupported\" — that's informational, not an error. stdio env-var auth works fine.",
        "Codex Method slash commands are installed as wrapper skills; restart Codex, then use /requirement or fall back to `Frenchie Method requirement ...`."
      ]
    }
  },
  antigravity: {
    name: "Antigravity",
    // Antigravity is a user-level/desktop tool with no project marker — opt-in only via
    // `--agent antigravity --global`, same pattern as claude-desktop.
    detect: () => false,
    installSkill: installAntigravitySkill,
    mcp: {
      project: null,
      global: { path: antigravityGlobalPath(), format: "json-mcp-servers" }
    },
    hint: {
      restart: "Reload Antigravity's MCP server list.",
      invocations: ["/frenchie TOR.pdf"],
      docsUrl: `${DOCS_BASE}/antigravity`,
      notes: [
        "Antigravity invokes MCP servers by server name, not skill name — /ocr and @frenchie won't route."
      ]
    }
  },
  windsurf: {
    name: "Windsurf",
    detect: () => fs.existsSync(projectPath(".windsurfrules")),
    installSkill: installWindsurfSkill,
    mcp: {
      project: null,
      global: { path: homePath(".codeium", "windsurf", "mcp_config.json"), format: "json-mcp-servers" }
    },
    hint: {
      restart: "Reload Windsurf.",
      invocations: ["OCR TOR.pdf via Frenchie"],
      docsUrl: `${DOCS_BASE}/windsurf`,
      notes: []
    }
  },
  vscode: {
    name: "VS Code (GitHub Copilot)",
    detect: () => fs.existsSync(projectPath(".vscode")),
    installSkill: installVSCodeSkill,
    mcp: {
      project: { path: projectPath(".vscode", "mcp.json"), format: "json-vscode" },
      // User settings.json is a dense multi-key file — safer to print a snippet
      // and let the user paste it into Settings (JSON) themselves than to merge
      // programmatically and risk mangling other editor config.
      global: {
        path: "VS Code → Settings (JSON) → top-level \"mcp\" key",
        format: "json-vscode",
        printOnly: true
      }
    },
    hint: {
      restart: "Reload the VS Code window so Copilot picks up the new MCP server.",
      invocations: ["/frenchie TOR.pdf"],
      docsUrl: `${DOCS_BASE}/vscode`,
      notes: []
    }
  },
  gemini: {
    name: "Gemini CLI",
    detect: () => fs.existsSync(projectPath("GEMINI.md")),
    installSkill: installGeminiSkill,
    mcp: {
      project: { path: projectPath(".gemini", "settings.json"), format: "json-mcp-servers" },
      global: { path: homePath(".gemini", "settings.json"), format: "json-mcp-servers" }
    },
    hint: {
      restart: "Restart Gemini CLI.",
      invocations: ["OCR TOR.pdf with Frenchie"],
      docsUrl: `${DOCS_BASE}/gemini-cli`,
      notes: []
    }
  },
  zed: {
    name: "Zed",
    detect: () => fs.existsSync(projectPath(".rules")),
    installSkill: installZedSkill,
    mcp: {
      project: null,
      global: { path: homePath(".config", "zed", "settings.json"), format: "json-zed-context-servers" }
    },
    hint: {
      restart: "Reload the Zed assistant panel.",
      invocations: ["OCR TOR.pdf via Frenchie"],
      docsUrl: `${DOCS_BASE}/zed`,
      notes: []
    }
  },
  "claude-desktop": {
    name: "Claude Desktop",
    detect: () => false, // desktop app — never auto-detect from project files
    installSkill: null, // no project skill files
    mcp: {
      project: null,
      global: { path: claudeDesktopGlobalPath(), format: "json-mcp-servers" }
    },
    hint: {
      restart: "Fully quit and reopen Claude Desktop (Cmd+Q on macOS).",
      invocations: ["Use Frenchie to OCR TOR.pdf"],
      docsUrl: `${DOCS_BASE}/claude-desktop`,
      notes: []
    }
  }
};

const TIER_B = {
  amp: { name: "Amp", docs: "https://ampcode.com/manual#mcp" },
  cline: { name: "Cline", docs: "https://docs.cline.bot/mcp/configuring-mcp-servers" },
  continue: { name: "Continue", docs: "https://docs.continue.dev/customize/deep-dives/mcp" },
  junie: { name: "JetBrains Junie", docs: "https://www.jetbrains.com/help/junie/model-context-protocol-mcp.html" },
  roo: { name: "Roo Code", docs: "https://docs.roocode.com/features/mcp/using-mcp-in-roo" },
  kilo: { name: "Kilo Code", docs: "https://kilo.ai/docs/features/mcp/using-mcp-in-kilo-code" },
  "amazon-q": {
    name: "Amazon Q",
    docs: "https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/mcp-ide.html"
  },
  opencode: { name: "opencode", docs: "https://opencode.ai/docs/mcp-servers/" }
};

// Generic fallback target — the `.agent/skills/frenchie/` tree for any MCP-aware agent
// that doesn't have its own first-class installer.
const GENERIC_AGENT = {
  name: "Agent Skills (.agent/skills)",
  skillDir: projectPath(".agent", "skills"),
  detect: () => fs.existsSync(projectPath(".agent"))
};

// Detection order matters only for output logging. All detected agents are independent.
const AUTO_DETECT_ORDER = ["claude", "cursor", "codex", "antigravity", "windsurf", "vscode", "gemini", "zed"];

// ─── Skill helpers ────────────────────────────────────────────────────────────

function getSkills() {
  if (!fs.existsSync(SKILLS_DIR)) return [];
  return fs.readdirSync(SKILLS_DIR).filter((name) => {
    const skillPath = path.join(SKILLS_DIR, name);
    return (
      fs.statSync(skillPath).isDirectory() &&
      fs.existsSync(path.join(skillPath, "SKILL.md"))
    );
  });
}

function getSkillDescription(skillName) {
  const skillMd = path.join(SKILLS_DIR, skillName, "SKILL.md");
  if (!fs.existsSync(skillMd)) return "";
  const content = fs.readFileSync(skillMd, "utf8");
  const match = content.match(/^description:\s*(.+)$/m);
  return match ? match[1].trim() : "";
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src)) {
    const srcPath = path.join(src, entry);
    const destPath = path.join(dest, entry);
    if (fs.statSync(srcPath).isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function readSkillBody(skillName) {
  const skillMd = path.join(SKILLS_DIR, skillName, "SKILL.md");
  if (!fs.existsSync(skillMd)) return "";
  const content = fs.readFileSync(skillMd, "utf8");
  // Strip frontmatter for inline embedding into AGENTS.md-style files
  return content.replace(/^---[\s\S]*?---\n*/, "").trim();
}

// Where each agent's copy of the Method tree lives, relative to the project root (posix style,
// because the text is read by agents, not by the file system).
const METHOD_ROOT_CLAUDE = ".claude/frenchie-method/method";
const METHOD_ROOT_CODEX = ".agents/skills/frenchie-method/method";
const METHOD_ROOT_AGENT = ".agent/skills/frenchie-method/method";

const METHOD_SECTION_PATTERN = "adapters|commands|references|skills|templates|workflows";

/**
 * Rewrite backticked Method paths such as `workflows/spike.md` to the path the file has in the
 * installed project, e.g. `.claude/frenchie-method/method/workflows/spike.md`. A path is only
 * rewritten when it starts with a Method folder (an optional `method/` in front is dropped) and
 * exists in the package. For a placeholder such as `adapters/<host>/routing.md` the folder before
 * the `<` has to exist. Everything else stays as written.
 */
function linkMethodPaths(text, root) {
  const pattern = new RegExp("`(?:method/)?((?:" + METHOD_SECTION_PATTERN + ")/[^`\\s]*)`", "g");
  return text.replace(/`(?:method\/)`/g, "`" + root + "/`").replace(pattern, (match, rest) => {
    const checked = rest.includes("<") ? rest.slice(0, rest.indexOf("<")) : rest;
    if (!fs.existsSync(path.join(METHOD_DIR, checked))) return match;
    return "`" + root + "/" + rest + "`";
  });
}

function readInstallInstructions(methodRoot) {
  const parts = [readSkillBody("frenchie"), readSkillBody("frenchie-method")].filter(Boolean);
  const text = parts.join("\n\n---\n\n");
  return methodRoot ? linkMethodPaths(text, methodRoot) : text;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function copyMethodCommands(destDir, methodRoot) {
  const commandsSrc = path.join(METHOD_DIR, "commands");
  if (!fs.existsSync(commandsSrc)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const prdRouter = path.join(commandsSrc, "prd-router.md");
  for (const file of fs.readdirSync(commandsSrc)) {
    if (!file.endsWith(".md")) continue;
    const sourcePath = path.join(commandsSrc, file);
    copyCommandFile(sourcePath, path.join(destDir, file), methodRoot);
    for (const aliasFile of METHOD_COMMAND_ALIASES[file] ?? []) {
      copyCommandFile(sourcePath, path.join(destDir, aliasFile), methodRoot);
    }
  }
  if (fs.existsSync(prdRouter)) {
    for (const file of PRD_METHOD_COMMAND_FILES) {
      copyCommandFile(prdRouter, path.join(destDir, file), methodRoot);
      copyCommandFile(prdRouter, path.join(destDir, `frenchie-${file}`), methodRoot);
    }
  }
}

function codexMethodSkillDescription(commandName, canonicalCommandName) {
  const readable = canonicalCommandName.replace(/-/g, " ");
  if (commandName === canonicalCommandName) {
    return `Frenchie Method command for /${commandName} (${readable}).`;
  }
  return `Frenchie Method alias for /${canonicalCommandName}.`;
}

function writeCodexMethodCommandSkill(destRoot, commandName, canonicalFile) {
  if (commandName === "frenchie-method") return;
  const canonicalCommandName = canonicalFile.replace(/\.md$/, "");
  const destDir = path.join(destRoot, commandName);
  const destPath = path.join(destDir, "SKILL.md");
  const description = codexMethodSkillDescription(commandName, canonicalCommandName);
  const triggerKey = canonicalCommandName === "prd-router" ? commandName : canonicalCommandName;
  const content = `---
name: ${commandName}
description: ${description}
---

# Frenchie Method Command: /${commandName}

This is a Codex wrapper skill for Frenchie Method command \`/${commandName}\`.
Codex exposes slash entrypoints by skill name, while Claude Code reads
\`.claude/commands/*.md\` directly.

When invoked:

1. Treat the user's message as a Frenchie Method command invocation.
2. Read \`.agents/skills/frenchie-method/SKILL.md\` for Method runtime rules.
3. Read \`.agents/skills/frenchie-method/method/commands/${canonicalFile}\` and follow that command. Method paths in that command are relative to \`.agents/skills/frenchie-method/method/\`.
4. Read \`.frenchie/method.config.json.skillTriggers["${triggerKey}"]\`; if absent and this is an alias, also check \`.skillTriggers["${canonicalCommandName}"]\`.
5. Preserve the exact invoked command name \`/${commandName}\` in chat output or artifact notes when relevant.

\`/frenchie\` is Frenchie Kit, not Method. Do not route \`/frenchie\` here.
`;

  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(destPath, content);
  console.log(`  + ${path.relative(PROJECT_ROOT, destPath)}`);
}

function installCodexMethodCommandSkills(destRoot) {
  const commandsSrc = path.join(METHOD_DIR, "commands");
  if (!fs.existsSync(commandsSrc)) return;
  for (const file of fs.readdirSync(commandsSrc)) {
    if (!file.endsWith(".md")) continue;
    if (file === "prd-router.md") continue;
    const commandName = file.replace(/\.md$/, "");
    writeCodexMethodCommandSkill(destRoot, commandName, file);
    for (const aliasFile of METHOD_COMMAND_ALIASES[file] ?? []) {
      writeCodexMethodCommandSkill(destRoot, aliasFile.replace(/\.md$/, ""), file);
    }
  }
  const prdRouter = path.join(commandsSrc, "prd-router.md");
  if (fs.existsSync(prdRouter)) {
    for (const file of PRD_METHOD_COMMAND_FILES) {
      writeCodexMethodCommandSkill(destRoot, file.replace(/\.md$/, ""), "prd-router.md");
      writeCodexMethodCommandSkill(destRoot, `frenchie-${file.replace(/\.md$/, "")}`, "prd-router.md");
    }
  }
}

function copyCommandFile(sourcePath, destPath, methodRoot) {
  if (methodRoot) {
    fs.writeFileSync(destPath, linkMethodPaths(fs.readFileSync(sourcePath, "utf8"), methodRoot));
  } else {
    fs.copyFileSync(sourcePath, destPath);
  }
  console.log(`  + ${path.relative(PROJECT_ROOT, destPath)}`);
}

function copyMethodSourceDepth(destDir) {
  const dest = path.join(destDir, "method");
  copyDir(METHOD_DIR, dest);
  console.log(`  + ${path.relative(PROJECT_ROOT, dest)}/`);
}

// Installs only the Method tree (no SKILL.md) for agents that read their rules from one file.
function installSharedMethodTree(dryRun) {
  if (dryRun) {
    console.log(`  [plan] copy Method source into ${METHOD_ROOT_AGENT}/`);
    return;
  }
  copyMethodSourceDepth(projectPath(".agent", "skills", "frenchie-method"));
}

const SKILL_MARKER_START = "<!-- frenchie-skill -->";
const SKILL_MARKER_END = "<!-- /frenchie-skill -->";

function upsertBlock(filePath, content) {
  let existing = "";
  if (fs.existsSync(filePath)) {
    existing = fs.readFileSync(filePath, "utf8");
  }

  const block = `${SKILL_MARKER_START}\n${content}\n${SKILL_MARKER_END}`;

  if (existing.includes(SKILL_MARKER_START)) {
    let updated;
    if (existing.includes(SKILL_MARKER_END)) {
      const pattern = new RegExp(
        escapeRegExp(SKILL_MARKER_START) + "[\\s\\S]*?" + escapeRegExp(SKILL_MARKER_END),
        "g"
      );
      updated = existing.replace(pattern, block);
    } else {
      // Legacy: no end marker — replace from start marker to EOF
      const idx = existing.indexOf(SKILL_MARKER_START);
      updated = existing.substring(0, idx) + block;
    }
    fs.writeFileSync(filePath, updated);
    logWrite(filePath, "updated");
    return;
  }

  const separator = existing.length > 0 ? "\n\n" : "";
  fs.writeFileSync(filePath, existing + separator + block);
  logWrite(filePath, "installed");
}

function logWrite(filePath, kind) {
  const rel = path.relative(PROJECT_ROOT, filePath);
  const label = rel.startsWith("..") ? filePath : rel;
  const sigil = kind === "updated" ? "~" : "+";
  console.log(`  ${sigil} ${label} (${kind})`);
}

// ─── Skill installers (per-agent) ─────────────────────────────────────────────

function installClaudeSkill(dryRun) {
  const commandsSrc = path.join(SKILLS_DIR, "frenchie", "commands");
  const commandsDir = projectPath(".claude", "commands");
  const instructionsFile = projectPath(".claude", "instructions.md");

  if (dryRun) {
    console.log("  [plan] copy .claude/commands/*.md");
    console.log("  [plan] copy Method commands into .claude/commands/");
    console.log(`  [plan] copy Method source into ${METHOD_ROOT_CLAUDE}/`);
    console.log("  [plan] upsert .claude/instructions.md");
    return;
  }

  fs.mkdirSync(commandsDir, { recursive: true });
  for (const file of fs.readdirSync(commandsSrc)) {
    fs.copyFileSync(path.join(commandsSrc, file), path.join(commandsDir, file));
    console.log(`  + .claude/commands/${file}`);
  }
  copyMethodCommands(commandsDir, METHOD_ROOT_CLAUDE);
  copyMethodSourceDepth(projectPath(".claude", "frenchie-method"));
  upsertBlock(instructionsFile, readInstallInstructions(METHOD_ROOT_CLAUDE));
}

function installCursorSkill(dryRun) {
  const rulesFile = projectPath(".cursorrules");
  if (dryRun) {
    console.log("  [plan] upsert .cursorrules");
    installSharedMethodTree(true);
    return;
  }
  installSharedMethodTree(false);
  upsertBlock(rulesFile, readInstallInstructions(METHOD_ROOT_AGENT));
}

function installCodexSkill(dryRun) {
  const agentsFile = projectPath("AGENTS.md");
  const codexSkillDir = projectPath(".agents", "skills", "frenchie");
  const codexMethodSkillDir = projectPath(".agents", "skills", "frenchie-method");
  const canonicalSkill = path.join(SKILLS_DIR, "frenchie", "SKILL.md");
  const methodSkill = path.join(SKILLS_DIR, "frenchie-method", "SKILL.md");

  if (dryRun) {
    console.log("  [plan] copy .agents/skills/frenchie/SKILL.md");
    console.log("  [plan] copy .agents/skills/frenchie-method/SKILL.md");
    console.log("  [plan] copy Method source into .agents/skills/frenchie-method/method/");
    console.log("  [plan] write Codex Method command wrapper skills into .agents/skills/");
    console.log("  [plan] upsert AGENTS.md");
    return;
  }

  fs.mkdirSync(codexSkillDir, { recursive: true });
  fs.copyFileSync(canonicalSkill, path.join(codexSkillDir, "SKILL.md"));
  console.log(`  + .agents/skills/frenchie/SKILL.md`);
  fs.mkdirSync(codexMethodSkillDir, { recursive: true });
  fs.copyFileSync(methodSkill, path.join(codexMethodSkillDir, "SKILL.md"));
  console.log(`  + .agents/skills/frenchie-method/SKILL.md`);
  copyMethodSourceDepth(codexMethodSkillDir);
  installCodexMethodCommandSkills(projectPath(".agents", "skills"));
  upsertBlock(agentsFile, readInstallInstructions(METHOD_ROOT_CODEX));
}

function installWindsurfSkill(dryRun) {
  const rulesFile = projectPath(".windsurfrules");
  if (dryRun) {
    console.log("  [plan] upsert .windsurfrules");
    installSharedMethodTree(true);
    return;
  }
  installSharedMethodTree(false);
  upsertBlock(rulesFile, readInstallInstructions(METHOD_ROOT_AGENT));
}

function installAntigravitySkill(dryRun) {
  installGenericAgentSkill(dryRun);
}

function installVSCodeSkill(dryRun) {
  const instructionsFile = projectPath(".github", "copilot-instructions.md");
  if (dryRun) {
    console.log("  [plan] upsert .github/copilot-instructions.md");
    installSharedMethodTree(true);
    return;
  }
  installSharedMethodTree(false);
  fs.mkdirSync(path.dirname(instructionsFile), { recursive: true });
  upsertBlock(instructionsFile, readInstallInstructions(METHOD_ROOT_AGENT));
}

function installGeminiSkill(dryRun) {
  const rulesFile = projectPath("GEMINI.md");
  if (dryRun) {
    console.log("  [plan] upsert GEMINI.md");
    installSharedMethodTree(true);
    return;
  }
  installSharedMethodTree(false);
  upsertBlock(rulesFile, readInstallInstructions(METHOD_ROOT_AGENT));
}

function installZedSkill(dryRun) {
  const rulesFile = projectPath(".rules");
  if (dryRun) {
    console.log("  [plan] upsert .rules");
    installSharedMethodTree(true);
    return;
  }
  installSharedMethodTree(false);
  upsertBlock(rulesFile, readInstallInstructions(METHOD_ROOT_AGENT));
}

function installGenericAgentSkill(dryRun) {
  const dest = path.join(GENERIC_AGENT.skillDir, "frenchie");
  const methodDest = path.join(GENERIC_AGENT.skillDir, "frenchie-method");
  const src = path.join(SKILLS_DIR, "frenchie");
  const methodSrc = path.join(SKILLS_DIR, "frenchie-method");
  const exists = fs.existsSync(dest);
  const methodExists = fs.existsSync(methodDest);

  if (dryRun) {
    console.log(`  [plan] ${exists ? "update" : "install"} .agent/skills/frenchie/`);
    console.log(`  [plan] ${methodExists ? "update" : "install"} .agent/skills/frenchie-method/`);
    console.log("  [plan] copy Method source into .agent/skills/frenchie-method/method/");
    return;
  }

  copyDir(src, dest);
  console.log(`  + .agent/skills/frenchie/ (${exists ? "updated" : "installed"})`);
  copyDir(methodSrc, methodDest);
  console.log(`  + .agent/skills/frenchie-method/ (${methodExists ? "updated" : "installed"})`);
  copyMethodSourceDepth(methodDest);
}

// ─── MCP config writers ───────────────────────────────────────────────────────

/**
 * Resolve an absolute path to `npx` so GUI-launched agents (Antigravity, Claude
 * Desktop, Windsurf, Zed, etc.) can spawn the stdio server even when they
 * inherit a sterile launchd PATH. Falls back to the bare `"npx"` string if
 * nothing can be resolved.
 */
function resolveNpxPath() {
  const isWindows = process.platform === "win32";
  try {
    const which = isWindows ? "where" : "which";
    const out = execFileSync(which, ["npx"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .trim()
      .split(/\r?\n/)[0];
    if (out && fs.existsSync(out)) return out;
  } catch {
    // fall through to heuristic
  }
  const nodeDir = path.dirname(process.execPath);
  const candidate = path.join(nodeDir, isWindows ? "npx.cmd" : "npx");
  if (fs.existsSync(candidate)) return candidate;
  return "npx";
}

/**
 * Build a PATH value for the MCP server's env block that includes Node's own
 * install dir plus common system paths, so the `#!/usr/bin/env node` shebang
 * inside `npx` can still resolve `node` when the parent launched us with an
 * empty PATH.
 */
function resolvePathEnv() {
  const nodeDir = path.dirname(process.execPath);
  const defaults = process.platform === "win32"
    ? [nodeDir, "C:\\Program Files\\nodejs", "C:\\Windows\\System32", "C:\\Windows"]
    : [nodeDir, "/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/bin"];
  const current = (process.env.PATH || process.env.Path || "").split(path.delimiter).filter(Boolean);
  const seen = new Set();
  const merged = [];
  for (const p of [...defaults, ...current]) {
    if (p && !seen.has(p)) {
      seen.add(p);
      merged.push(p);
    }
  }
  return merged.join(path.delimiter);
}

function buildMcpEntry(apiKey) {
  const env = { PATH: resolvePathEnv() };
  if (apiKey) env.FRENCHIE_API_KEY = apiKey;
  return {
    command: resolveNpxPath(),
    args: ["-y", PACKAGE_SPEC, "mcp"],
    env
  };
}

function mergeJsonMcpServers(filePath, apiKey, { servers = "mcpServers" } = {}) {
  const existing = readJsonSafe(filePath);
  existing[servers] = existing[servers] || {};
  existing[servers].frenchie = buildMcpEntry(apiKey);
  writeJson(filePath, existing, { containsApiKey: Boolean(apiKey) });
}

function mergeJsonZedContextServers(filePath, apiKey) {
  const existing = readJsonSafe(filePath);
  existing.context_servers = existing.context_servers || {};
  existing.context_servers.frenchie = {
    source: "custom",
    ...buildMcpEntry(apiKey)
  };
  writeJson(filePath, existing, { containsApiKey: Boolean(apiKey) });
}

/**
 * Upgrade-mode write helper for JSON MCP configs. Unlike `mergeJsonMcpServers`
 * (which always writes to top-level `mcpServers.frenchie`), this rewrites
 * every frenchie entry in place — top-level AND any nested under
 * `projects[<absPath>].mcpServers` (the per-project layout Claude Code uses
 * when users run `claude mcp add` from inside a project).
 *
 * Without this helper, upgrade-mode would create a fresh top-level entry
 * while leaving the nested 0.3.0 entry under `projects[*]` untouched —
 * Claude Code in that project would still spawn the cached 0.3.0 server.
 *
 * Returns the number of entries actually rewritten.
 */
function rewriteAllFrenchieJsonEntries(filePath, apiKey, format) {
  const existing = readJsonSafe(filePath);
  const isZed = format === "json-zed-context-servers";
  const isVscode = format === "json-vscode";
  const targetKey = isZed ? "context_servers" : isVscode ? "servers" : "mcpServers";

  const containers = [existing];
  if (existing.projects && typeof existing.projects === "object") {
    for (const project of Object.values(existing.projects)) {
      if (project && typeof project === "object") containers.push(project);
    }
  }

  let writes = 0;
  for (const container of containers) {
    const servers = container[targetKey];
    if (!servers || typeof servers !== "object") continue;
    if (!servers.frenchie || typeof servers.frenchie !== "object") continue;
    const replacement = buildMcpEntry(apiKey);
    servers.frenchie = isZed
      ? { source: servers.frenchie.source ?? "custom", ...replacement }
      : replacement;
    writes++;
  }

  if (writes > 0) writeJson(filePath, existing);
  return writes;
}

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, "utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Cannot merge MCP config: ${filePath} is not valid JSON (${err.message}). Fix it and re-run.`
    );
  }
}

function writeJson(filePath, data, { containsApiKey = false } = {}) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const existed = fs.existsSync(filePath);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", {
    encoding: "utf8",
    mode: containsApiKey ? SECRET_FILE_MODE : undefined
  });
  if (containsApiKey) hardenSecretConfigFile(filePath);
  logWrite(filePath, existed ? "updated" : "installed");
}

function upsertCodexTomlBlock(filePath, apiKey) {
  let existing = "";
  if (fs.existsSync(filePath)) existing = fs.readFileSync(filePath, "utf8");

  const entry = buildMcpEntry(apiKey);
  const blockLines = [
    "[mcp_servers.frenchie]",
    `command = ${JSON.stringify(entry.command)}`,
    `args = ${tomlStringArray(entry.args)}`,
    "",
    "[mcp_servers.frenchie.env]",
    `PATH = ${JSON.stringify(entry.env.PATH)}`
  ];
  if (apiKey) blockLines.push(`FRENCHIE_API_KEY = "${apiKey}"`);

  // Replace the existing frenchie block (including any nested `[mcp_servers.frenchie.env]`
  // subtables) rather than just the first header, so reruns stay idempotent.
  const existed = fs.existsSync(filePath);
  const next = replaceCodexFrenchieBlock(existing, blockLines);

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, next, {
    encoding: "utf8",
    mode: apiKey ? SECRET_FILE_MODE : undefined
  });
  if (apiKey) hardenSecretConfigFile(filePath);
  logWrite(filePath, existed ? "updated" : "installed");
}

function hardenSecretConfigFile(filePath) {
  if (process.platform !== "win32") {
    try {
      fs.chmodSync(filePath, SECRET_FILE_MODE);
    } catch (err) {
      console.warn(`  ⚠ Could not restrict permissions on ${displayPath(filePath)}: ${err.message}`);
    }
  }

  if (isProjectScopedPath(filePath)) {
    console.warn(
      `  ⚠ ${displayPath(filePath)} contains a Frenchie API key. File permissions were set to 0600. ` +
      "Do not commit this file; prefer `npx @lab94/frenchie login` or `--global` for personal configs."
    );
  }
}

function isProjectScopedPath(filePath) {
  const relative = path.relative(PROJECT_ROOT, filePath);
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function displayPath(filePath) {
  if (isProjectScopedPath(filePath)) {
    return path.relative(PROJECT_ROOT, filePath);
  }
  return filePath.startsWith(HOME) ? filePath.replace(HOME, "~") : filePath;
}

/**
 * Line-based TOML editor scoped to the `mcp_servers.frenchie` block.
 *
 * - Finds the first `[mcp_servers.frenchie]` header.
 * - Consumes through any following nested `[mcp_servers.frenchie.*]` subtables.
 * - Stops at the next top-level header that isn't nested under `mcp_servers.frenchie`, or EOF.
 * - Replaces that whole span with `blockLines` (an array of lines for the new block).
 * - Appends if no existing block is found.
 */
function replaceCodexFrenchieBlock(source, blockLines) {
  const lines = source.split("\n");
  const block = blockLines.join("\n");

  let startIdx = -1;
  let endIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (startIdx === -1) {
      if (/^\s*\[mcp_servers\.frenchie\]\s*$/.test(line)) {
        startIdx = i;
      }
      continue;
    }
    // Inside the block — stop when we hit a header that isn't nested under frenchie.
    const headerMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (headerMatch) {
      const name = headerMatch[1].trim();
      const nested = name === "mcp_servers.frenchie" || name.startsWith("mcp_servers.frenchie.");
      if (!nested) {
        endIdx = i; // `i` is the first line after our block
        break;
      }
    }
  }

  if (startIdx === -1) {
    const separator = source.length > 0 && !source.endsWith("\n\n") ? "\n\n" : "";
    return source + separator + block + "\n";
  }

  if (endIdx === -1) endIdx = lines.length;

  const beforeLines = lines.slice(0, startIdx);
  const afterLines = lines.slice(endIdx);

  const before = beforeLines.join("\n");
  const after = afterLines.join("\n");

  // Preserve the blank line between the previous block and our frenchie header.
  // `beforeLines` ending with "" means there *was* a blank line; `.join("\n")`
  // on `[..., ""]` produces "...\n" rather than "...\n\n", so add a newline back.
  const beforeSuffix = before
    ? beforeLines[beforeLines.length - 1] === "" ? "\n" : "\n\n"
    : "";

  // Mirror logic for the trailing side: preserve a blank line between our
  // block and whatever follows.
  const afterPrefix = after
    ? afterLines[0] === "" ? "\n" : "\n\n"
    : "";

  return before + beforeSuffix + block + afterPrefix + after;
}

function writeMcpConfig(agent, apiKey, { global }) {
  const mcp = agent.mcp;
  if (!mcp) return { wrote: false, reason: "agent has no MCP config" };

  const target = global ? mcp.global : mcp.project;
  if (!target) {
    const alt = global ? mcp.project : mcp.global;
    if (alt) {
      return {
        wrote: false,
        reason: global
          ? `no global MCP path — drop --global or configure per-project at ${path.relative(PROJECT_ROOT, alt.path)}`
          : `no project-level MCP path — rerun with --global to write ${alt.path.replace(HOME, "~")}`,
        suggestPath: alt.path
      };
    }
    return { wrote: false, reason: "no MCP config path defined for this agent" };
  }

  if (target.printOnly) {
    return {
      wrote: false,
      printOnly: true,
      reason: `paste this into ${target.path}`,
      suggestPath: target.path
    };
  }

  if (DRY_RUN) {
    console.log(`  [plan] write MCP entry to ${target.path.replace(HOME, "~")}`);
    return { wrote: true, path: target.path };
  }

  switch (target.format) {
    case "json-mcp-servers":
      mergeJsonMcpServers(target.path, apiKey);
      break;
    case "json-vscode":
      mergeJsonMcpServers(target.path, apiKey, { servers: "servers" });
      break;
    case "json-zed-context-servers":
      mergeJsonZedContextServers(target.path, apiKey);
      break;
    case "toml-codex":
      upsertCodexTomlBlock(target.path, apiKey);
      break;
    default:
      return { wrote: false, reason: `unknown format: ${target.format}` };
  }

  return { wrote: true, path: target.path };
}

// ─── API-key sourcing ─────────────────────────────────────────────────────────

// Shape check only — not authentication. Matches "fr_" followed by any
// URL-safe characters. Intentionally looser than the real key format
// (`apps/worker/src/auth/auth.utils.ts` generates `fr_` + 32 hex) so this
// regex doesn't reject test fixtures or keys issued with different
// lengths in the future. The server validates real keys; this just
// filters out obvious non-keys like "REPLACE_ME" or another vendor's
// key format when we're scanning existing configs.
const API_KEY_SHAPE = /^fr_[A-Za-z0-9_-]+$/;

// Shared probe order for both legacy-detect and key-reuse: project-scoped
// first (so an install run in a project prefers that project's own
// frenchie entry), then user-global. Hoisted into a function because the
// concrete paths depend on HOME (which is resolved at runtime) and
// projectPath (which resolves against process.cwd()). DRY here matters —
// adding a new MCP host means editing one list, not two.
function jsonMcpConfigPaths() {
  return [
    projectPath(".mcp.json"),
    projectPath(".cursor", "mcp.json"),
    projectPath(".vscode", "mcp.json"),
    projectPath(".gemini", "settings.json"),
    homePath(".cursor", "mcp.json"),
    homePath(".claude.json"),
    homePath(".gemini", "settings.json"),
    homePath(".codeium", "windsurf", "mcp_config.json"),
    homePath(".config", "zed", "settings.json"),
    antigravityGlobalPath(),
    claudeDesktopGlobalPath()
  ];
}

function tomlMcpConfigPaths() {
  return [projectPath(".codex", "config.toml"), homePath(".codex", "config.toml")];
}

/**
 * Walk a parsed JSON config for the frenchie server entry. Handles:
 *   - Top-level `mcpServers` / `servers` / `context_servers`
 *   - Claude Code's `~/.claude.json` that nests servers under `projects[*]`
 *
 * Returns the first frenchie object found (or `null`). Callers then pull
 * `url` (legacy-detect) or `env.FRENCHIE_API_KEY` (key-reuse) off it.
 * This shared helper is why the detect and reuse paths stay consistent
 * when we add a new nesting convention in the future.
 */
function findFrenchieServerEntry(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  const containers = [parsed];
  const mcpServerKeys = ["mcpServers", "servers", "context_servers"];
  if (parsed.projects && typeof parsed.projects === "object") {
    for (const project of Object.values(parsed.projects)) {
      if (project && typeof project === "object") containers.push(project);
    }
  }
  for (const container of containers) {
    for (const key of mcpServerKeys) {
      const servers = container[key];
      if (!servers || typeof servers !== "object") continue;
      const frenchie = servers.frenchie;
      if (frenchie && typeof frenchie === "object") return frenchie;
    }
  }
  return null;
}

function redactApiKey(apiKey) {
  // Never log a full key. Last 4 chars is enough for a user to recognize
  // which key was picked up ("yes that's the one I rotated last week")
  // without creating a log-file leak of the plaintext secret.
  if (typeof apiKey !== "string" || apiKey.length < 8) return "fr_***";
  return `fr_…${apiKey.slice(-4)}`;
}

async function resolveApiKey() {
  if (CLI_API_KEY) return validateSourcedApiKey(CLI_API_KEY, "--api-key");
  if (process.env.FRENCHIE_API_KEY) {
    return validateSourcedApiKey(process.env.FRENCHIE_API_KEY, "FRENCHIE_API_KEY");
  }

  const reused = readApiKeyFromExistingConfig();
  if (reused) {
    console.log(
      `✓ Reusing API key ${redactApiKey(reused.apiKey)} from ${reused.path.replace(HOME, "~")}`
    );
    return reused.apiKey;
  }

  if (NON_INTERACTIVE) return null;
  if (!process.stdin.isTTY) return null;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) =>
    rl.question("Frenchie API key (starts with fr_). Leave blank to write MCP config without an API key; run npx @lab94/frenchie login later: ", (v) =>
      resolve(v.trim())
    )
  );
  rl.close();
  return answer ? validateSourcedApiKey(answer, "prompted API key") : null;
}

function validateSourcedApiKey(apiKey, sourceLabel) {
  if (API_KEY_SHAPE.test(apiKey)) return apiKey;
  console.error(`! Invalid ${sourceLabel}: expected a Frenchie API key starting with fr_. MCP config writes will be skipped.`);
  return null;
}

async function resolveShouldInitMethodConfig() {
  if (INIT_METHOD && NO_INIT_METHOD) {
    throw new Error("Use either --init-method or --no-init-method, not both.");
  }
  validateMethodArtifactLanguage(METHOD_ARTIFACT_LANGUAGE);
  if (INIT_METHOD) return true;
  if (NO_INIT_METHOD || NON_INTERACTIVE || DRY_RUN) return false;
  if (!process.stdin.isTTY) return false;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) =>
    rl.question("Initialize Frenchie Method config in .frenchie/? [Y/n] ", (v) =>
      resolve(v.trim().toLowerCase())
    )
  );
  rl.close();
  return answer === "" || answer === "y" || answer === "yes";
}

async function resolveMethodArtifactLanguage(shouldInitMethod) {
  validateMethodArtifactLanguage(METHOD_ARTIFACT_LANGUAGE);
  if (!shouldInitMethod) return "auto";
  if (METHOD_ARTIFACT_LANGUAGE) return METHOD_ARTIFACT_LANGUAGE;
  if (NON_INTERACTIVE || DRY_RUN || !process.stdin.isTTY) return "auto";

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) =>
    rl.question("Preferred Method artifact language (auto|en|th) [auto]: ", (v) =>
      resolve(v.trim().toLowerCase())
    )
  );
  rl.close();
  return answer || "auto";
}

function validateMethodArtifactLanguage(value) {
  if (value && !["auto", "en", "th"].includes(value)) {
    throw new Error("--method-artifact-language must be one of: auto|en|th");
  }
}

function buildMethodConfig(artifactLanguage) {
  return {
    ...METHOD_CONFIG,
    language: {
      ...METHOD_CONFIG.language,
      artifacts: artifactLanguage
    }
  };
}

function initMethodConfig(dryRun, { artifactLanguage = "auto" } = {}) {
  const configPath = projectPath(".frenchie", "method.config.json");
  const gitignorePath = projectPath(".frenchie", ".gitignore");
  const methodConfig = buildMethodConfig(artifactLanguage);

  if (dryRun) {
    console.log("  [plan] create .frenchie/method.config.json");
    console.log("  [plan] create .frenchie/.gitignore");
    return { configCreated: false, gitignoreCreated: false };
  }

  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const configCreated = !fs.existsSync(configPath);
  if (configCreated) {
    fs.writeFileSync(configPath, JSON.stringify(methodConfig, null, 2) + "\n");
    logWrite(configPath, "installed");
  } else {
    console.log("  · Method config already exists: .frenchie/method.config.json");
  }

  const gitignoreCreated = !fs.existsSync(gitignorePath);
  if (gitignoreCreated) {
    fs.writeFileSync(gitignorePath, METHOD_GITIGNORE);
    logWrite(gitignorePath, "installed");
  } else {
    console.log("  · Method .gitignore already exists: .frenchie/.gitignore");
  }

  return { configCreated, gitignoreCreated };
}

/**
 * Scan the shared MCP config probe paths for an existing
 * `env.FRENCHIE_API_KEY` on the frenchie server entry. First match wins —
 * see `jsonMcpConfigPaths` for the canonical order.
 *
 * Frenchie API keys are shown only once at creation (see dashboard), so
 * forcing `--api-key fr_…` on every re-run of `install` leaves users
 * without an upgrade path if they've lost the plaintext copy. Reading
 * the key back from an existing MCP config fixes that.
 *
 * Returns `{ apiKey, path }` or `null`. A key that doesn't match
 * `API_KEY_SHAPE` is ignored (malformed seed, typo, accidental placeholder).
 */
function readApiKeyFromExistingConfig() {
  for (const filePath of jsonMcpConfigPaths()) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      const frenchie = findFrenchieServerEntry(parsed);
      const apiKey = frenchie?.env?.FRENCHIE_API_KEY;
      if (typeof apiKey === "string" && apiKey.length > 0 && API_KEY_SHAPE.test(apiKey)) {
        return { apiKey, path: filePath };
      }
    } catch {
      // Non-JSON / malformed — skip without crashing.
    }
  }

  for (const filePath of tomlMcpConfigPaths()) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const source = fs.readFileSync(filePath, "utf8");
      const apiKey = tomlReadFrenchieApiKey(source);
      if (apiKey && API_KEY_SHAPE.test(apiKey)) {
        return { apiKey, path: filePath };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

function tomlReadFrenchieApiKey(source) {
  // Line-based scan — no TOML parser dependency. We look for a line of the
  // form `FRENCHIE_API_KEY = "fr_…"` inside an `[mcp_servers.frenchie.env]`
  // block. The legacy-detect helper uses the same line walk pattern for
  // `url = "…"`, so the risk surface is well-understood.
  const lines = source.split(/\r?\n/);
  let inEnvBlock = false;
  for (const line of lines) {
    const headerMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (headerMatch) {
      inEnvBlock = headerMatch[1].trim() === "mcp_servers.frenchie.env";
      continue;
    }
    if (!inEnvBlock) continue;
    const keyMatch = line.match(/^\s*FRENCHIE_API_KEY\s*=\s*"([^"]+)"/);
    if (keyMatch) return keyMatch[1];
  }
  return null;
}

// ─── Command: install ─────────────────────────────────────────────────────────

function detectTierAAgents() {
  return AUTO_DETECT_ORDER.filter((key) => AGENTS_TIER_A[key].detect());
}

/**
 * Scan common MCP config locations for legacy 0.1.x-style HTTP `frenchie`
 * entries. Those entries shadow the new project-scoped stdio config and are
 * the single most common source of "upgraded but nothing changed" reports.
 * Returns a list of `{ path, kind }` hits so the installer can warn the user.
 *
 * Shares probe-path lists + the frenchie-entry walker with
 * `readApiKeyFromExistingConfig` — adding a new MCP host means editing
 * `jsonMcpConfigPaths()` / `tomlMcpConfigPaths()` once.
 */
function detectLegacyHttpConfig() {
  const hits = [];

  for (const filePath of jsonMcpConfigPaths()) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (jsonHasLegacyFrenchieHttp(parsed)) {
        hits.push({ path: filePath, kind: "HTTP url" });
      }
    } catch {
      // Non-JSON or malformed — skip rather than crash the installer.
    }
  }

  // Codex TOML — grep for a `url = "https://...mcp.getfrenchie..."` inside an
  // `[mcp_servers.frenchie]` block. Line-based is safer than pulling in a TOML
  // parser for what is essentially a detect-and-warn pass.
  for (const filePath of tomlMcpConfigPaths()) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const source = fs.readFileSync(filePath, "utf8");
      if (tomlHasLegacyFrenchieHttp(source)) {
        hits.push({ path: filePath, kind: "HTTP url in [mcp_servers.frenchie]" });
      }
    } catch {
      // ignore
    }
  }

  return hits;
}

function jsonHasLegacyFrenchieHttp(parsed) {
  const frenchie = findFrenchieServerEntry(parsed);
  if (!frenchie) return false;
  if (typeof frenchie.url === "string" && frenchie.url.length > 0) return true;
  if (typeof frenchie.serverUrl === "string" && frenchie.serverUrl.length > 0) return true;
  return false;
}

function tomlHasLegacyFrenchieHttp(source) {
  const lines = source.split(/\r?\n/);
  let inFrenchieBlock = false;
  for (const line of lines) {
    const headerMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (headerMatch) {
      const name = headerMatch[1].trim();
      inFrenchieBlock = name === "mcp_servers.frenchie" || name.startsWith("mcp_servers.frenchie.");
      continue;
    }
    if (!inFrenchieBlock) continue;
    if (/^\s*url\s*=\s*"/.test(line)) return true;
  }
  return false;
}

function printInstallHelp() {
  console.log(`
@lab94/frenchie install — install skill files + MCP config

Usage:
  npx @lab94/frenchie install [options]

Options:
  --agent <name>             Install for a specific agent (e.g. claude-code, cursor, codex, antigravity, claude-desktop)
  --all                      Install for every Tier A agent
  --global                   Allow writes to $HOME MCP configs (required for Antigravity, Claude Desktop)
  --api-key fr_...           Seed the MCP config with an API key (re-runs reuse the existing key automatically)
  --init-method              Create .frenchie/method.config.json + .frenchie/.gitignore and print a Method quick-start
  --no-init-method           Skip Method config initialization
  --method-artifact-language auto|en|th
                             Language for Method artifacts when initializing config (default: auto)
  --non-interactive          Never prompt
  --dry-run                  Preview what would be installed without touching files
  -h, --help                 Print this help and exit

Frenchie Method text workflows do not require an API key. \`--api-key\` only
seeds the MCP config so Frenchie Kit (OCR, transcription, file extraction,
image generation) is callable without prompting again.

Quick start once installed:
  /frenchie-method   start an artifact-driven flow
  /method-check      see the current feature's gate status
  /requirement       turn a request into a requirement artifact
  /redo <stage>      mark a stage as needing rework

Codex Desktop exposes slash entrypoints by skill name. The installer writes
Method wrapper skills such as \`requirement\` and \`qa-analysis\`; restart Codex
before trying \`/requirement\`. If a host has no slash support, use natural
language such as \`Frenchie Method requirement ...\`.

See the full flag list and Tier A agent list:  npx @lab94/frenchie help
`);
}

function printMethodQuickStart() {
  console.log(`
─── Frenchie Method quick start ─────────────────────────────────────────────
Method config initialized at .frenchie/method.config.json. Try this flow on
your next change:

  1. /frenchie-method <one-line description of the change>
     Classifies the task type, picks a workflow, and recommends the next
     command. Direct command invocation always works too.
  2. /requirement
     Turns the request into 01-requirement.md. Auto-creates the feature
     folder if one doesn't exist yet. The default skillTriggers map leaves
     command slots empty so teams can opt into their own installed skills.
  3. /qa-analysis    →  /design (if user-facing)  →  /implement  →  /run-test
     Each step writes an artifact under .frenchie/docs/feature/<slug>/.
     Method emits warnings when prereqs are missing but never blocks; you
     can skip steps with explicit confirmation.
  4. /pr-review  →  /release-check  →  /release  →  /job-done
     Method's release gates are advisory; you decide when to ship.

Helpful commands:
  /method-check      Health check for the active feature
  /redo <stage>      Mark a stage as needing rework (cascades downstream)
  /frenchie-method   Always available as the orchestrator entry point

Codex Desktop note:
  Codex uses skill names for slash entrypoints. This installer wrote Method
  wrapper skills such as requirement and qa-analysis, so restart Codex before
  trying /requirement. Immediate fallback:
  Frenchie Method requirement <your request>

Docs: https://getfrenchie.dev/docs/method
─────────────────────────────────────────────────────────────────────────────
`);
}

async function cmdInstall() {
  if (HELP_FLAG) {
    printInstallHelp();
    return;
  }
  warnUnknownFlags();
  if (DRY_RUN) console.log("\nDry run — no files will be written:\n");
  else console.log("\nInstalling Frenchie skills...\n");

  // `install --global` (no --agent, no --all) is upgrade-mode: scan every known
  // global MCP config path, rewrite the pinned package spec on entries that
  // already have frenchie, leave everything else alone. First-time global
  // installs still go through `--agent <name> --global` (or `--all --global`)
  // to keep "auto-detect never surprise-installs under $HOME" intact.
  if (GLOBAL_MODE && !AGENT_FLAG && !INSTALL_ALL) {
    await runGlobalScanInstall();
    return;
  }

  const targets = resolveInstallTargets();
  if (targets.length === 0) return;

  const legacyHits = detectLegacyHttpConfig();
  if (legacyHits.length > 0) {
    console.warn(
      "⚠️  Legacy Frenchie HTTP config detected — these will shadow the new stdio entry on some agents:"
    );
    for (const hit of legacyHits) {
      console.warn(`     ${hit.path.replace(HOME, "~")} (${hit.kind})`);
    }
    console.warn(
      "  Fix (removes the shadow):\n" +
      "     https://getfrenchie.dev/docs/troubleshooting#http-shadow\n" +
      "  Full upgrade guide:\n" +
      "     https://getfrenchie.dev/docs#migrating\n"
    );
  }

  const apiKey = await resolveApiKey();
  if (!apiKey) {
    console.warn(
      "! No API key found — skill files and MCP config will still be installed without FRENCHIE_API_KEY.\n" +
      "  Run `npx @lab94/frenchie login` to connect Frenchie Kit tools.\n" +
      "  Fallback: rerun `npx @lab94/frenchie install --api-key fr_...`.\n" +
      "  Frenchie Method text workflows do not require an API key.\n" +
      "  Common issues: https://getfrenchie.dev/docs/troubleshooting\n"
    );
  }

  const shouldInitMethod = await resolveShouldInitMethodConfig();
  const methodArtifactLanguage = await resolveMethodArtifactLanguage(shouldInitMethod);
  if (shouldInitMethod) {
    console.log("  [Frenchie Method config]");
    initMethodConfig(DRY_RUN, { artifactLanguage: methodArtifactLanguage });
    console.log();
    if (!DRY_RUN) printMethodQuickStart();
  } else if (NON_INTERACTIVE && !INIT_METHOD && !NO_INIT_METHOD) {
    console.log("  · Method config not initialized (non-interactive; pass --init-method to create it).");
    console.log();
  }

  for (const key of targets) {
    const tier = resolveAgentTier(key);
    if (!tier) continue;

    if (tier === "tier-b") {
      runTierBInstall(key, apiKey);
      continue;
    }

    if (tier === "generic") {
      runGenericInstall();
      continue;
    }

    runTierAInstall(key, apiKey);
  }
}

/**
 * Upgrade-mode for `install --global` (no `--agent`, no `--all`). Walks every
 * Tier A agent's `mcp.global` config, finds entries that already declare a
 * `frenchie` server, and rewrites them with the current PACKAGE_SPEC + reused
 * API key. Paths without an existing frenchie entry are left untouched — the
 * goal is "upgrade what I configured", not "auto-install everything globally".
 *
 * First-time global installs are still explicit:
 *   `install --agent <name> --global --api-key fr_...`  (one agent)
 *   `install --all --global --api-key fr_...`           (every Tier A agent)
 */
async function runGlobalScanInstall() {
  console.log("Scanning global MCP configs for existing Frenchie entries...\n");

  const candidates = [];
  const printOnly = [];
  const skipped = [];

  for (const key of Object.keys(AGENTS_TIER_A)) {
    const agent = AGENTS_TIER_A[key];
    const target = agent.mcp?.global;
    if (!target) continue;
    if (target.printOnly) {
      // VS Code Settings (JSON) is a non-file pseudo-path — we can't scan it.
      // Surface as a manual-update hint when something else gets updated.
      printOnly.push({ key, agent, target });
      continue;
    }
    if (!fs.existsSync(target.path)) {
      skipped.push({ key, agent, reason: "no config file" });
      continue;
    }
    if (!hasFrenchieEntryAtPath(target.path, target.format)) {
      skipped.push({ key, agent, reason: "no frenchie entry" });
      continue;
    }
    candidates.push({ key, agent, target });
  }

  if (candidates.length === 0) {
    console.log("No existing Frenchie entries found in global MCP configs.");
    console.log();
    console.log("First-time global install:");
    console.log("  npx @lab94/frenchie install --agent <name> --global --api-key fr_...");
    console.log("  npx @lab94/frenchie install --all --global --api-key fr_...");
    console.log();
    console.log("Or, for project-level install (auto-detects markers in cwd):");
    console.log("  npx @lab94/frenchie install --api-key fr_...");
    return;
  }

  // Rotation case: an explicit `--api-key fr_...` applies to every config
  // we touch. We deliberately do NOT fall back to `process.env.FRENCHIE_API_KEY`
  // here — a `FRENCHIE_API_KEY` exported in the user's shell would otherwise
  // silently overwrite per-file keys, breaking the "preserve each file's own
  // key" promise (a user who wired Antigravity with one account and Cursor
  // with another should never see them merged behind their back). To rotate,
  // pass `--api-key fr_…` explicitly.
  const explicitKey = CLI_API_KEY || null;

  let updatedCount = 0;
  for (const { agent, target } of candidates) {
    console.log(`  [${agent.name}]`);
    const perFileKey = explicitKey || readApiKeyFromPath(target.path, target.format);
    if (!perFileKey) {
      console.log(`  · skipped: existing entry has no FRENCHIE_API_KEY to reuse — pass --api-key fr_... to seed`);
      console.log();
      continue;
    }
    if (DRY_RUN) {
      console.log(`  [plan] update ${target.path.replace(HOME, "~")}`);
      updatedCount++;
    } else {
      let writes = 0;
      switch (target.format) {
        case "json-mcp-servers":
        case "json-vscode":
        case "json-zed-context-servers":
          writes = rewriteAllFrenchieJsonEntries(target.path, perFileKey, target.format);
          break;
        case "toml-codex":
          upsertCodexTomlBlock(target.path, perFileKey);
          writes = 1;
          break;
        default:
          console.log(`  · skipped: unknown format ${target.format}`);
          console.log();
          continue;
      }
      if (writes > 1) {
        // Claude Code's ~/.claude.json keeps a top-level entry plus one
        // per-project entry under `projects[<path>].mcpServers`. Surface
        // the multi-write so users understand both layouts got refreshed.
        console.log(`  · rewrote ${writes} frenchie entries (top-level + nested under projects[*])`);
      }
      updatedCount++;
    }
    if (!DRY_RUN) printAgentHint(agent);
    console.log();
  }

  if (updatedCount > 0 && printOnly.length > 0) {
    // VS Code Settings (JSON) is a non-file pseudo-path; we can't detect
    // whether the user actually has a frenchie entry there. Only mention it
    // when something else got upgraded, so users on Claude Code-only or
    // Cursor-only setups don't see noise about an editor they don't use.
    const snippetKey = explicitKey || "fr_YOUR_KEY";
    console.log("If you set up Frenchie in VS Code Settings (JSON), update it manually:");
    for (const { agent, target } of printOnly) {
      console.log(`  · ${agent.name} → ${target.path}`);
      console.log(`${indent(formatSnippet(agent, snippetKey), "    ")}`);
    }
    console.log();
  }

  const skippedNoKey = candidates.length - updatedCount;
  console.log(
    `Done. ${updatedCount} global config(s) ${DRY_RUN ? "would be updated" : "updated"}. ` +
    `${skipped.length + skippedNoKey} path(s) skipped (no frenchie entry, file missing, or no API key to reuse).`
  );
}

/**
 * Read the FRENCHIE_API_KEY off a single MCP config file. Used by global
 * upgrade-mode so each file keeps the key it was set up with — unlike
 * `readApiKeyFromExistingConfig` which short-circuits on the first match
 * across all probe paths.
 */
function readApiKeyFromPath(filePath, format) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    if (format === "toml-codex") {
      const key = tomlReadFrenchieApiKey(raw);
      return key && API_KEY_SHAPE.test(key) ? key : null;
    }
    const parsed = JSON.parse(raw);
    const frenchie = findFrenchieServerEntry(parsed);
    const key = frenchie?.env?.FRENCHIE_API_KEY;
    if (typeof key === "string" && API_KEY_SHAPE.test(key)) return key;
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns true when `filePath` parses as the expected MCP-config format AND
 * contains a `frenchie` server entry. Used by `runGlobalScanInstall` to decide
 * which paths are upgrade candidates vs. "leave alone, no Frenchie here".
 */
function hasFrenchieEntryAtPath(filePath, format) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    if (format === "toml-codex") {
      return /^\s*\[mcp_servers\.frenchie(?:\.[^\]]+)?\]\s*$/m.test(raw);
    }
    const parsed = JSON.parse(raw);
    return findFrenchieServerEntry(parsed) !== null;
  } catch {
    return false;
  }
}

function resolveInstallTargets() {
  if (AGENT_FLAG) {
    const agentKey = normalizeAgentKey(AGENT_FLAG);
    if (AGENTS_TIER_A[agentKey]) return [agentKey];
    if (TIER_B[agentKey]) return [agentKey];
    if (agentKey === "agent" || agentKey === "generic") return ["generic"];
    console.error(`Unknown agent: "${AGENT_FLAG}"`);
    console.log("\nAvailable agents:");
    console.log("  Tier A (auto-install): " + Object.keys(AGENTS_TIER_A).join(", "));
    console.log("  Tier B (copy-paste):   " + Object.keys(TIER_B).join(", "));
    console.log("  Generic:               agent");
    process.exit(1);
  }

  if (INSTALL_ALL) return Object.keys(AGENTS_TIER_A);

  const detected = detectTierAAgents();
  if (detected.length > 0) return detected;

  // Nothing detected — fall back to generic skill install.
  console.log("No tested agent markers found. Falling back to the generic skill target at .agent/skills/frenchie/\n");
  console.log("For a first-class install, rerun with one of:");
  console.log("  npx @lab94/frenchie install --agent claude|cursor|codex|antigravity|windsurf|vscode|gemini|zed|claude-desktop\n");
  return ["generic"];
}

function resolveAgentTier(key) {
  if (key === "generic") return "generic";
  if (AGENTS_TIER_A[key]) return "tier-a";
  if (TIER_B[key]) return "tier-b";
  return null;
}

function runTierAInstall(key, apiKey) {
  const agent = AGENTS_TIER_A[key];
  console.log(`  [${agent.name}]`);

  if (agent.installSkill) agent.installSkill(DRY_RUN);

  const mcpResult = writeMcpConfig(agent, apiKey, { global: GLOBAL_MODE });
  if (!mcpResult.wrote) {
    const prefix = mcpResult.printOnly ? "MCP snippet" : "skipped MCP config";
    console.log(`  · ${prefix}: ${mcpResult.reason}`);
    if (mcpResult.suggestPath) {
      console.log(
        `    ${mcpResult.printOnly ? "snippet" : "example entry"}:\n${indent(formatSnippet(agent, apiKey || "fr_YOUR_KEY"), "    ")}`
      );
    }
  } else if (mcpResult.path) {
    // Logging the touched MCP config makes it visible to the user which file
    // the installer just wrote — earlier silent merges meant users could not
    // tell whether their MCP entry actually landed.
    const displayPath = mcpResult.path.startsWith(HOME)
      ? mcpResult.path.replace(HOME, "~")
      : path.relative(PROJECT_ROOT, mcpResult.path) || mcpResult.path;
    const action = DRY_RUN ? "would write" : "wrote MCP config";
    console.log(`  · ${action}: ${displayPath}`);
  }

  if (!DRY_RUN) printAgentHint(agent);
  console.log();
}

function printAgentHint(agent) {
  const hint = agent.hint;
  if (!hint) return;
  if (typeof hint === "string") {
    // Legacy string-form hints, still supported for future additions.
    console.log(`  → ${hint}`);
    return;
  }
  console.log(`  → ${hint.restart} To invoke Frenchie in ${agent.name}:`);
  for (const invocation of hint.invocations) {
    console.log(`       ${invocation}`);
  }
  for (const note of hint.notes) {
    console.log(`     Note: ${note}`);
  }
  if (hint.docsUrl) {
    console.log(`     Full guide: ${hint.docsUrl}`);
  }
}

function runTierBInstall(key, apiKey) {
  const tb = TIER_B[key];
  console.log(`  [${tb.name}]`);
  if (!DRY_RUN) {
    installGenericAgentSkill(false);
    console.log(
      `  · ${tb.name} has no auto-install path. Paste this snippet wherever ${tb.name} reads MCP config:\n` +
      indent(formatJsonMcpSnippet(apiKey || "fr_YOUR_KEY"), "    ")
    );
    console.log(`  · Docs: ${tb.docs}`);
  }
  console.log();
}

function runGenericInstall() {
  console.log(`  [${GENERIC_AGENT.name}]`);
  installGenericAgentSkill(DRY_RUN);
  console.log();
}

function formatSnippet(agent, apiKey) {
  const target = (GLOBAL_MODE ? agent.mcp?.global : agent.mcp?.project) || agent.mcp?.global || agent.mcp?.project;
  if (!target) return formatJsonMcpSnippet(apiKey);
  switch (target.format) {
    case "toml-codex":
      return formatCodexTomlSnippet(apiKey);
    case "json-zed-context-servers":
      return formatZedSnippet(apiKey);
    case "json-vscode":
      return formatVSCodeSnippet(apiKey);
    default:
      return formatJsonMcpSnippet(apiKey);
  }
}

function formatJsonMcpSnippet(apiKey) {
  return JSON.stringify({ mcpServers: { frenchie: buildMcpEntry(apiKey) } }, null, 2);
}

function formatVSCodeSnippet(apiKey) {
  return JSON.stringify({ servers: { frenchie: buildMcpEntry(apiKey) } }, null, 2);
}

function formatZedSnippet(apiKey) {
  return JSON.stringify(
    {
      context_servers: {
        frenchie: { source: "custom", ...buildMcpEntry(apiKey) }
      }
    },
    null,
    2
  );
}

function formatCodexTomlSnippet(apiKey) {
  const entry = buildMcpEntry(apiKey);
  const lines = [
    "[mcp_servers.frenchie]",
    `command = ${JSON.stringify(entry.command)}`,
    `args = ${tomlStringArray(entry.args)}`,
    "",
    "[mcp_servers.frenchie.env]",
    `PATH = ${JSON.stringify(entry.env.PATH)}`
  ];
  if (apiKey) lines.push(`FRENCHIE_API_KEY = "${apiKey}"`);
  return lines.join("\n");
}

function indent(str, prefix) {
  return str
    .split("\n")
    .map((line) => prefix + line)
    .join("\n");
}

function tomlStringArray(values) {
  return "[" + values.map((v) => JSON.stringify(v)).join(", ") + "]";
}

// ─── Command: login ───────────────────────────────────────────────────────────

async function cmdLogin() {
  const targets = resolveLoginTargets();
  if (targets.length === 0) return;

  console.log("\nFrenchie login\n");

  try {
    const start = validateDeviceStartResponse(
      await postDeviceJson("/auth/device/start", buildDeviceStartBody(targets))
    );

    console.log("Open this URL to authorize Frenchie:");
    console.log(`  ${start.verificationUriComplete}`);
    console.log(`User code: ${start.userCode}`);

    if (!NON_INTERACTIVE && process.stdin.isTTY) {
      openBrowserBestEffort(start.verificationUriComplete);
    }

    const approved = await pollDeviceApproval(start);
    console.log(`✓ Login approved. API key ${redactApiKey(approved.apiKey)} will be written to MCP config.`);

    for (const key of targets) {
      const agent = AGENTS_TIER_A[key];
      console.log(`  [${agent.name}]`);
      const result = writeMcpConfig(agent, approved.apiKey, { global: GLOBAL_MODE });
      if (!result.wrote) {
        const prefix = result.printOnly ? "MCP snippet" : "skipped MCP config";
        console.log(`  · ${prefix}: ${result.reason}`);
        if (result.suggestPath) {
          console.log(`    snippet:\n${indent(formatSnippet(agent, approved.apiKey), "    ")}`);
        }
      }
      console.log();
    }

    console.log("Done. Restart your agent so it picks up the updated Frenchie MCP config.");
  } catch (err) {
    console.error(`! Login failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

function resolveLoginTargets() {
  if (AGENT_FLAG) {
    const agentKey = normalizeAgentKey(AGENT_FLAG);
    if (AGENTS_TIER_A[agentKey]) return [agentKey];
    console.error(`Unknown or unsupported login target: "${AGENT_FLAG}"`);
    console.error("Login can write MCP config for Tier A agents: " + Object.keys(AGENTS_TIER_A).join(", "));
    process.exit(1);
  }

  if (INSTALL_ALL) return Object.keys(AGENTS_TIER_A);

  const detected = detectTierAAgents();
  if (detected.length > 0) return detected;

  console.error("No tested-agent markers detected. Rerun with `--agent <name>` to choose where to write MCP config.");
  console.error("Available agents: " + Object.keys(AGENTS_TIER_A).join(", "));
  process.exit(1);
}

function buildDeviceStartBody(targets) {
  if (INSTALL_ALL) return { installTarget: "all" };
  if (AGENT_FLAG) return { installTarget: AGENT_FLAG };
  if (targets.length === 1) return { installTarget: targets[0] };
  return { installTarget: targets.join(",") };
}

async function postDeviceJson(pathname, body) {
  let response;
  try {
    response = await fetch(`${DEVICE_LOGIN_API_BASE_URL}${pathname}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error(`could not reach ${DEVICE_LOGIN_API_BASE_URL}`);
  }

  let parsed;
  try {
    parsed = await response.json();
  } catch {
    throw new Error(`device login API returned non-JSON response (${response.status})`);
  }

  if (!response.ok) {
    throw new Error(`device login API returned HTTP ${response.status}`);
  }

  return parsed;
}

function validateDeviceStartResponse(value) {
  if (!value || typeof value !== "object") {
    throw new Error("device start response was malformed");
  }
  const start = value;
  if (
    typeof start.deviceCode !== "string" ||
    typeof start.userCode !== "string" ||
    typeof start.verificationUri !== "string" ||
    typeof start.verificationUriComplete !== "string" ||
    !isNonNegativeNumber(start.interval) ||
    !isPositiveNumber(start.expiresIn)
  ) {
    throw new Error("device start response was malformed");
  }
  return start;
}

function validateDeviceTokenResponse(value) {
  if (!value || typeof value !== "object") {
    throw new Error("device token response was malformed");
  }
  const token = value;
  if (token.status === "pending" || token.status === "slow_down") {
    if (token.interval !== undefined && !isNonNegativeNumber(token.interval)) {
      throw new Error("device token response was malformed");
    }
    return token;
  }
  if (token.status === "expired") return token;
  if (token.status === "approved") {
    if (typeof token.apiKey !== "string" || !API_KEY_SHAPE.test(token.apiKey)) {
      throw new Error("approved device token response was malformed");
    }
    return token;
  }
  throw new Error("device token response was malformed");
}

async function pollDeviceApproval(start) {
  const deadline = Date.now() + start.expiresIn * 1000;
  let interval = start.interval;

  for (;;) {
    if (Date.now() > deadline) {
      throw new Error("device login timed out before approval");
    }

    const token = validateDeviceTokenResponse(
      await postDeviceJson("/auth/device/token", { deviceCode: start.deviceCode })
    );

    if (token.status === "approved") return token;
    if (token.status === "expired") {
      throw new Error("device code expired before approval");
    }

    if (token.status === "slow_down") {
      interval = token.interval ?? interval + 5;
    } else {
      interval = token.interval ?? interval;
    }

    await sleep(Math.max(0, interval) * 1000);
  }
}

function openBrowserBestEffort(url) {
  const trustedUrl = parseTrustedDeviceLoginUrl(url);
  if (!trustedUrl) {
    console.log("Could not open a browser automatically. Use the URL above to continue.");
    return;
  }

  if (process.platform === "win32") {
    console.log("Automatic browser opening is not available on Windows. Use the URL above to continue.");
    return;
  }

  const command = process.platform === "darwin"
    ? "open"
    : "xdg-open";
  try {
    execFileSync(command, [trustedUrl.toString()], { stdio: "ignore" });
    console.log("Opened your browser.");
  } catch {
    console.log("Could not open a browser automatically. Use the URL above to continue.");
  }
}

function parseTrustedDeviceLoginUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "getfrenchie.dev") {
      return null;
    }
    if (parsed.pathname !== "/cli/login") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isPositiveNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isNonNegativeNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Command: setup ───────────────────────────────────────────────────────────

function cmdSetup() {
  console.log(`
Frenchie MCP setup
==================

Recommended first install (stdio — local agents, auto-detects markers in cwd):
  npx @lab94/frenchie install
  npx @lab94/frenchie login

Fallback if you already have a key:
  npx @lab94/frenchie install --api-key fr_...

Per-agent (project-scoped — pass --global for $HOME paths):
  Claude Code      → ${tierALoc("claude")}
  Cursor           → ${tierALoc("cursor")}
  Codex            → ${tierALoc("codex")}
  Antigravity      → ${tierALoc("antigravity")} (requires --global)
  Windsurf         → ${tierALoc("windsurf")} (requires --global)
  VS Code Copilot  → ${tierALoc("vscode")}
  Gemini CLI       → ${tierALoc("gemini")}
  Zed              → ${tierALoc("zed")} (requires --global)
  Claude Desktop   → ${tierALoc("claude-desktop")} (requires --global)

First-time global install (writes under $HOME):
  npx @lab94/frenchie install --agent <name> --global --api-key fr_...

Upgrade every previously-installed global config to the current pinned version:
  npx @lab94/frenchie install --global

For hosted agents that can't run npm binaries (Lovable, Manus, Claude.ai, ChatGPT.com, Le Chat):
  connect to https://mcp.getfrenchie.dev over HTTP with the Authorization: Bearer fr_... header.

Frenchie Method text workflows do not require an API key.
`);
}

function tierALoc(key) {
  const agent = AGENTS_TIER_A[key];
  if (!agent) return "—";
  const t = agent.mcp?.project || agent.mcp?.global;
  if (!t) return "—";
  return t.path.replace(HOME, "~");
}

// ─── Command: list ────────────────────────────────────────────────────────────

function cmdList() {
  const skills = getSkills();
  if (skills.length === 0) {
    console.log("No skills found.");
    return;
  }
  console.log(`\n@lab94/frenchie — ${skills.length} skill(s) available\n`);
  for (const skill of skills) {
    const desc = getSkillDescription(skill);
    const short = desc.split(".")[0].substring(0, 80);
    console.log(`  ${skill.padEnd(20)} ${short}`);
  }
  console.log();
}

// ─── Command: update ──────────────────────────────────────────────────────────

function cmdUpdate() {
  const installed = AUTO_DETECT_ORDER.filter((key) => AGENTS_TIER_A[key].detect());
  if (installed.length === 0) {
    console.log("No tested-agent markers detected. Install first:");
    console.log("  npx @lab94/frenchie install --agent <name> --api-key fr_...");
    return;
  }
  console.log(`\nUpdating Frenchie skills for ${installed.length} agent(s)...\n`);
  for (const key of installed) {
    const agent = AGENTS_TIER_A[key];
    console.log(`  [${agent.name}]`);
    if (agent.installSkill) agent.installSkill(false);
    console.log();
  }
  console.log("Skill files refreshed. MCP config was NOT modified — your existing API key is reused automatically when you rerun:");
  console.log("  npx @lab94/frenchie install            # update project-scoped MCP configs");
  console.log("  npx @lab94/frenchie install --global   # update every $HOME MCP config that already has frenchie");
}

// ─── Command: mcp (run bundled stdio server) ──────────────────────────────────

const MCP_SUBCOMMAND_HELP = `
@lab94/frenchie mcp — bundled stdio MCP server

Usage:
  npx @lab94/frenchie mcp              Start the stdio MCP server (used by MCP clients)
  npx @lab94/frenchie mcp --help       Print this help and exit
  npx @lab94/frenchie mcp --version    Print the package version and exit
  npx @lab94/frenchie mcp --selftest   Boot the server, run initialize + tools/list, exit 0 on success

Environment:
  FRENCHIE_API_KEY     API key (fr_...) used when tool callers don't supply their own
  FRENCHIE_API_URL     Override the worker API URL (defaults to https://api.getfrenchie.dev)
  FRENCHIE_OUTPUT_DIR  Where to write .frenchie/<name>/result.md (defaults to cwd)

Full guide: https://getfrenchie.dev/docs
Troubleshooting: https://getfrenchie.dev/docs/troubleshooting
`.trim();

function cmdMcp() {
  const mcpArgs = rawFlags;
  if (mcpArgs.includes("--help") || mcpArgs.includes("-h")) {
    console.log(MCP_SUBCOMMAND_HELP);
    return;
  }
  if (mcpArgs.includes("--version") || mcpArgs.includes("-v")) {
    console.log(require("../package.json").version);
    return;
  }
  if (mcpArgs.includes("--selftest")) {
    runSelftest();
    return;
  }
  // The bundled entry runs main() at module scope, so requiring it starts the server.
  require("../dist/mcp.cjs");
}

function runSelftest() {
  const { spawn } = require("child_process");
  const bundlePath = path.join(__dirname, "..", "dist", "mcp.cjs");
  if (!fs.existsSync(bundlePath)) {
    console.error(`FAIL: bundle not found at ${bundlePath}. Run "pnpm build" in packages/skill.`);
    process.exit(1);
  }

  const child = spawn(process.execPath, [bundlePath], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, FRENCHIE_API_KEY: process.env.FRENCHIE_API_KEY ?? "fr_selftest" }
  });

  let stdoutBuf = "";
  let stderrBuf = "";
  const pending = new Map();
  let nextId = 1;

  const timer = setTimeout(() => {
    stderrBuf && console.error(stderrBuf);
    console.error("FAIL: self-test timed out after 10s");
    child.kill("SIGKILL");
    process.exit(1);
  }, 10_000);

  child.stderr.on("data", (chunk) => {
    stderrBuf += chunk.toString();
  });

  child.stdout.on("data", (chunk) => {
    stdoutBuf += chunk.toString();
    for (;;) {
      const newlineIdx = stdoutBuf.indexOf("\n");
      if (newlineIdx === -1) break;
      const line = stdoutBuf.slice(0, newlineIdx).trim();
      stdoutBuf = stdoutBuf.slice(newlineIdx + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      const resolver = pending.get(msg.id);
      if (resolver) {
        pending.delete(msg.id);
        resolver(msg);
      }
    }
  });

  function send(method, params) {
    const id = nextId++;
    const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params });
    child.stdin.write(payload + "\n");
    return new Promise((resolve) => pending.set(id, resolve));
  }

  (async () => {
    try {
      const initResp = await send("initialize", {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "frenchie-selftest", version: "0.0.0" }
      });
      if (initResp.error) throw new Error(`initialize failed: ${JSON.stringify(initResp.error)}`);

      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

      const listResp = await send("tools/list", {});
      if (listResp.error) throw new Error(`tools/list failed: ${JSON.stringify(listResp.error)}`);
      const tools = listResp.result?.tools ?? [];
      const names = tools.map((t) => t.name).sort();
      // Selftest boots the server in stdio mode, which exposes only the three
      // core tools. upload_file / fetch_result_file are HTTP-only.
      const expected = ["extract_to_markdown", "generate_image", "get_job_result", "ocr_to_markdown", "transcribe_to_markdown"];
      for (const name of expected) {
        if (!names.includes(name)) throw new Error(`missing tool: ${name}. Got: ${names.join(", ")}`);
      }

      clearTimeout(timer);
      child.kill();
      console.log(`PASS: ${names.length} tools registered (${names.join(", ")})`);
      process.exit(0);
    } catch (err) {
      clearTimeout(timer);
      stderrBuf && console.error(stderrBuf);
      console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
      child.kill("SIGKILL");
      process.exit(1);
    }
  })();
}

// ─── Command: help ────────────────────────────────────────────────────────────

function cmdHelp() {
  console.log(`
@lab94/frenchie — Frenchie skills + stdio MCP server for AI agents

Usage:
  npx @lab94/frenchie <command> [options]

Install modes (project ↔ global are independent — flag picks scope, cwd doesn't):
  install                    Project mode — auto-detect markers in cwd, write project paths
                             (.mcp.json, .cursor/mcp.json, .codex/config.toml, etc.)
  install --global           Upgrade-mode — scan every $HOME MCP config, rewrite the pinned
                             package spec on entries that already have frenchie. Does NOT
                             surprise-install. cwd is irrelevant.
  install --agent <name>     Install for a specific agent (project paths by default)
  install --agent <name> --global
                             First-time global install for that agent (writes under $HOME)
  install --all              Install/refresh every Tier A agent at the project scope
  install --all --global     Install/refresh every Tier A agent at the global scope

Other flags:
  install --api-key fr_...   Seed the MCP config with an API key. On re-runs the installer
                             reuses the key from your existing MCP config, so this flag is
                             only required on the first install.
  install --init-method      Create .frenchie/method.config.json and .frenchie/.gitignore
  install --method-artifact-language auto|en|th
                             Set Method artifact language when initializing config
  install --no-init-method   Skip Frenchie Method config initialization
  install --non-interactive  Never prompt; Method config is created only with --init-method
  install --dry-run          Preview what would be installed

Other commands:
  login                      Authorize Frenchie Kit tools and write FRENCHIE_API_KEY into MCP config
  list                       List bundled skills
  setup                      Show MCP setup instructions + target paths per agent
  update                     Re-copy skill files for every detected agent (doesn't touch MCP config)
  mcp                        Run the bundled stdio MCP server (used by MCP clients, not humans)

Agents (Tier A — auto-install):
  ${Object.keys(AGENTS_TIER_A).join(", ")}

Agents (Tier B — copy-paste only):
  ${Object.keys(TIER_B).join(", ")}

Examples:
  # First install in a project (auto-detects Claude Code / Cursor / Codex / VS Code / Gemini)
  npx @lab94/frenchie install --api-key fr_...
  npx @lab94/frenchie login --agent codex
  npx @lab94/frenchie install --init-method --non-interactive
  npx @lab94/frenchie install --agent codex --api-key fr_...

  # First install for a desktop / user-level agent
  npx @lab94/frenchie install --agent antigravity --global --api-key fr_...
  npx @lab94/frenchie install --agent claude-desktop --global --api-key fr_...

  # Upgrade every previously-installed global config to the current pinned version
  npx @lab94/frenchie install --global

  # Preview without writing
  npx @lab94/frenchie install --all --dry-run
`);
}

// ─── Node version guard ───────────────────────────────────────────────────────

// npx only warns on an `engines` mismatch, and agents spawn us with whatever
// Node is first on their PATH, so check it ourselves. The minimum comes from
// `engines.node` in package.json so the two never drift apart.
const NODE_VERSION_HELP_URL = "https://getfrenchie.dev/docs/troubleshooting#node-too-old";
// Commands that write skills or MCP config refuse to run on an older Node.
const NODE_VERSION_STRICT_COMMANDS = new Set(["install", "login", "update"]);

function minimumNodeMajor() {
  const range = (require("../package.json").engines || {}).node || "";
  const match = /(\d+)/.exec(range);
  return match ? Number(match[1]) : null;
}

function checkNodeVersion() {
  const minimum = minimumNodeMajor();
  const found = process.versions.node;
  const major = Number.parseInt(found, 10);
  if (minimum === null || !Number.isFinite(major) || major >= minimum) return;

  if (NODE_VERSION_STRICT_COMMANDS.has(command)) {
    console.error(`! Frenchie needs Node.js ${minimum} or newer. This is Node.js ${found}.`);
    console.error(`  Check your version with \`node -v\`, install Node.js ${minimum}+ from https://nodejs.org`);
    console.error(`  (with nvm: \`nvm install ${minimum} && nvm use ${minimum}\`), then run this command again.`);
    console.error(`  More help: ${NODE_VERSION_HELP_URL}`);
    process.exit(1);
  }

  if (command === "mcp") {
    // stdout carries MCP JSON-RPC, so warn on stderr only and keep serving:
    // a setup that works today should not break in the middle of a session.
    console.error(
      `! Frenchie needs Node.js ${minimum} or newer, but this MCP server is running on Node.js ${found}. ` +
      `Upgrade Node.js, then re-run \`npx @lab94/frenchie@latest install\` so your MCP config uses it. ${NODE_VERSION_HELP_URL}`
    );
  }
}

// ─── Router ───────────────────────────────────────────────────────────────────

(async () => {
  checkNodeVersion();
  switch (command) {
    case "list":
      cmdList();
      break;
    case "install":
      await cmdInstall();
      break;
    case "login":
      await cmdLogin();
      break;
    case "setup":
      cmdSetup();
      break;
    case "update":
      cmdUpdate();
      break;
    case "mcp":
      cmdMcp();
      break;
    case "help":
    case "--help":
    case "-h":
      cmdHelp();
      break;
    default:
      if (!command) cmdHelp();
      else {
        console.error(`Unknown command: "${command}"`);
        cmdHelp();
        process.exit(1);
      }
  }
})();
