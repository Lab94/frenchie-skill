import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

export type MethodLanguage = "auto" | "en" | "th";
export type MethodDirectSkillStrictness = "strict" | "warn-and-continue" | "off";
export type MethodOrchestratorStrictness = "strict" | "warn-and-continue";
export type MethodCrossModelReview = "off" | "recommended" | "strict";

export type FrenchieMethodConfig = {
  schemaVersion: 1;
  artifactRoot: string;
  knowledgeRoot: string;
  templates: {
    root: string;
    fallbackToBuiltIn: boolean;
  };
  worktree: {
    enabled: boolean;
    root: string;
    pathPattern: string;
    branchPrefix: string;
  };
  release: {
    enabled: boolean;
    requireApproval: true;
  };
  review: {
    crossModel: MethodCrossModelReview;
  };
  strictness: {
    orchestrator: MethodOrchestratorStrictness;
    directSkills: MethodDirectSkillStrictness;
  };
  language: {
    conversation: MethodLanguage;
    artifacts: MethodLanguage;
  };
  commands: {
    preferPrefixedAliases: boolean;
  };
  skillTriggers: Record<string, string[]>;
};

export type PartialMethodConfig = Partial<{
  schemaVersion: unknown;
  artifactRoot: unknown;
  knowledgeRoot: unknown;
  templates: Partial<{ root: unknown; fallbackToBuiltIn: unknown }>;
  worktree: Partial<{ enabled: unknown; root: unknown; pathPattern: unknown; branchPrefix: unknown }>;
  release: Partial<{ enabled: unknown; requireApproval: unknown }>;
  review: Partial<{ crossModel: unknown }>;
  strictness: Partial<{ orchestrator: unknown; directSkills: unknown }>;
  language: Partial<{ conversation: unknown; artifacts: unknown }>;
  commands: Partial<{ preferPrefixedAliases: unknown }>;
  skillTriggers: unknown;
}>;

export type MethodConfigValidationResult =
  | { ok: true; config: FrenchieMethodConfig; errors: [] }
  | { ok: false; config: FrenchieMethodConfig; errors: string[] };

export type MethodConfigResolution = {
  exists: boolean;
  path: string;
  config: FrenchieMethodConfig;
  errors: string[];
};

export type MethodConfigInitResult = {
  configCreated: boolean;
  gitignoreCreated: boolean;
  configPath: string;
  gitignorePath: string;
  config: FrenchieMethodConfig;
};

export const METHOD_CONFIG_RELATIVE_PATH = ".frenchie/method.config.json";

export const FRENCHIE_METHOD_GITIGNORE = "cache/\ntmp/\nasync/\n*.log\n*.local.json\n";

export const DEFAULT_METHOD_SKILL_TRIGGERS: Record<string, string[]> = {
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
};

export const DEFAULT_METHOD_CONFIG = {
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
} satisfies FrenchieMethodConfig;

export function normalizeMethodConfig(input: PartialMethodConfig = {}): FrenchieMethodConfig {
  const raw = isRecord(input) ? input : {};
  const templates = isRecord(raw.templates) ? raw.templates : {};
  const worktree = isRecord(raw.worktree) ? raw.worktree : {};
  const release = isRecord(raw.release) ? raw.release : {};
  const review = isRecord(raw.review) ? raw.review : {};
  const strictness = isRecord(raw.strictness) ? raw.strictness : {};
  const language = isRecord(raw.language) ? raw.language : {};
  const commands = isRecord(raw.commands) ? raw.commands : {};
  return {
    schemaVersion: 1,
    artifactRoot: stringOr(raw.artifactRoot, DEFAULT_METHOD_CONFIG.artifactRoot),
    knowledgeRoot: stringOr(raw.knowledgeRoot, DEFAULT_METHOD_CONFIG.knowledgeRoot),
    templates: {
      root: stringOr(templates.root, DEFAULT_METHOD_CONFIG.templates.root),
      fallbackToBuiltIn: booleanOr(
        templates.fallbackToBuiltIn,
        DEFAULT_METHOD_CONFIG.templates.fallbackToBuiltIn
      )
    },
    worktree: {
      enabled: booleanOr(worktree.enabled, DEFAULT_METHOD_CONFIG.worktree.enabled),
      root: stringOr(worktree.root, DEFAULT_METHOD_CONFIG.worktree.root),
      pathPattern: stringOr(worktree.pathPattern, DEFAULT_METHOD_CONFIG.worktree.pathPattern),
      branchPrefix: stringOr(worktree.branchPrefix, DEFAULT_METHOD_CONFIG.worktree.branchPrefix)
    },
    release: {
      enabled: booleanOr(release.enabled, DEFAULT_METHOD_CONFIG.release.enabled),
      requireApproval: true
    },
    review: {
      crossModel: enumOr(
        review.crossModel,
        ["off", "recommended", "strict"],
        DEFAULT_METHOD_CONFIG.review.crossModel
      )
    },
    strictness: {
      orchestrator: enumOr(
        strictness.orchestrator,
        ["strict", "warn-and-continue"],
        DEFAULT_METHOD_CONFIG.strictness.orchestrator
      ),
      directSkills: enumOr(
        strictness.directSkills,
        ["strict", "warn-and-continue", "off"],
        DEFAULT_METHOD_CONFIG.strictness.directSkills
      )
    },
    language: {
      conversation: enumOr(language.conversation, ["auto", "en", "th"], DEFAULT_METHOD_CONFIG.language.conversation),
      artifacts: enumOr(language.artifacts, ["auto", "en", "th"], DEFAULT_METHOD_CONFIG.language.artifacts)
    },
    commands: {
      preferPrefixedAliases: booleanOr(
        commands.preferPrefixedAliases,
        DEFAULT_METHOD_CONFIG.commands.preferPrefixedAliases
      )
    },
    skillTriggers: normalizeSkillTriggers(raw.skillTriggers, DEFAULT_METHOD_SKILL_TRIGGERS)
  };
}

export function validateMethodConfig(input: PartialMethodConfig = {}): MethodConfigValidationResult {
  const errors: string[] = [];
  const raw = isRecord(input) ? input : {};
  if (!isRecord(input)) {
    errors.push("config root must be an object");
  }

  const templates = validateObjectShape(errors, raw.templates, "templates");
  const worktree = validateObjectShape(errors, raw.worktree, "worktree");
  const release = validateObjectShape(errors, raw.release, "release");
  const review = validateObjectShape(errors, raw.review, "review");
  const strictness = validateObjectShape(errors, raw.strictness, "strictness");
  const language = validateObjectShape(errors, raw.language, "language");
  const commands = validateObjectShape(errors, raw.commands, "commands");

  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 1) {
    errors.push("schemaVersion must be 1");
  }
  validateString(errors, raw.artifactRoot, "artifactRoot");
  validateString(errors, raw.knowledgeRoot, "knowledgeRoot");
  validateString(errors, templates?.root, "templates.root");
  validateBoolean(errors, templates?.fallbackToBuiltIn, "templates.fallbackToBuiltIn");
  validateBoolean(errors, worktree?.enabled, "worktree.enabled");
  validateString(errors, worktree?.root, "worktree.root");
  validateString(errors, worktree?.pathPattern, "worktree.pathPattern");
  validateString(errors, worktree?.branchPrefix, "worktree.branchPrefix");
  validateBoolean(errors, release?.enabled, "release.enabled");
  if (release?.requireApproval !== undefined && release.requireApproval !== true) {
    errors.push("release.requireApproval must be true");
  }
  validateEnum(errors, review?.crossModel, "review.crossModel", ["off", "recommended", "strict"]);
  validateEnum(errors, strictness?.orchestrator, "strictness.orchestrator", ["strict", "warn-and-continue"]);
  validateEnum(errors, strictness?.directSkills, "strictness.directSkills", ["strict", "warn-and-continue", "off"]);
  validateEnum(errors, language?.conversation, "language.conversation", ["auto", "en", "th"]);
  validateEnum(errors, language?.artifacts, "language.artifacts", ["auto", "en", "th"]);
  validateBoolean(errors, commands?.preferPrefixedAliases, "commands.preferPrefixedAliases");
  validateSkillTriggers(errors, raw.skillTriggers);

  const config = normalizeMethodConfig(raw);
  return errors.length === 0
    ? { ok: true, config, errors: [] }
    : { ok: false, config, errors };
}

export async function resolveMethodConfig(projectRoot: string): Promise<MethodConfigResolution> {
  const configPath = join(projectRoot, METHOD_CONFIG_RELATIVE_PATH);
  if (!existsSync(configPath)) {
    return {
      exists: false,
      path: configPath,
      config: cloneDefaultConfig(),
      errors: []
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(configPath, "utf8"));
  } catch (error) {
    return {
      exists: true,
      path: configPath,
      config: cloneDefaultConfig(),
      errors: [`method.config.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`]
    };
  }

  const result = validateMethodConfig(parsed as PartialMethodConfig);
  return {
    exists: true,
    path: configPath,
    config: result.config,
    errors: result.errors
  };
}

export async function initMethodConfig(
  projectRoot: string,
  options: { config?: PartialMethodConfig; overwrite?: boolean } = {}
): Promise<MethodConfigInitResult> {
  const configPath = join(projectRoot, METHOD_CONFIG_RELATIVE_PATH);
  const gitignorePath = join(projectRoot, ".frenchie", ".gitignore");
  const config = validateMethodConfig(options.config ?? {}).config;

  await mkdir(join(projectRoot, ".frenchie"), { recursive: true });

  const shouldWriteConfig = options.overwrite === true || !existsSync(configPath);
  if (shouldWriteConfig) {
    await writeFile(configPath, JSON.stringify(config, null, 2) + "\n");
  }

  const shouldWriteGitignore = options.overwrite === true || !existsSync(gitignorePath);
  if (shouldWriteGitignore) {
    await writeFile(gitignorePath, FRENCHIE_METHOD_GITIGNORE);
  }

  return {
    configCreated: shouldWriteConfig,
    gitignoreCreated: shouldWriteGitignore,
    configPath,
    gitignorePath,
    config
  };
}

function cloneDefaultConfig(): FrenchieMethodConfig {
  return JSON.parse(JSON.stringify(DEFAULT_METHOD_CONFIG)) as FrenchieMethodConfig;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim().length > 0 ? value : fallback;
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function enumOr<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && allowed.includes(value as T) ? value as T : fallback;
}

function validateString(errors: string[], value: unknown, path: string): void {
  if (value !== undefined && (typeof value !== "string" || value.trim().length === 0)) {
    errors.push(`${path} must be a non-empty string`);
  }
}

function validateBoolean(errors: string[], value: unknown, path: string): void {
  if (value !== undefined && typeof value !== "boolean") {
    errors.push(`${path} must be a boolean`);
  }
}

function validateObjectShape(errors: string[], value: unknown, path: string): Record<string, unknown> | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`);
    return undefined;
  }
  return value;
}

function validateEnum(errors: string[], value: unknown, path: string, allowed: readonly string[]): void {
  if (value !== undefined && (typeof value !== "string" || !allowed.includes(value))) {
    errors.push(`${path} must be one of: ${allowed.join(", ")}`);
  }
}

function validateSkillTriggers(errors: string[], value: unknown): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    errors.push("skillTriggers must be an object whose values are string arrays");
    return;
  }
  for (const [key, triggers] of Object.entries(value)) {
    if (!Array.isArray(triggers) || triggers.some((trigger) => typeof trigger !== "string" || trigger.trim().length === 0)) {
      errors.push(`skillTriggers.${key} must be an array of non-empty strings`);
    }
  }
}

function normalizeSkillTriggers(
  value: unknown,
  fallback: Record<string, string[]> = {}
): Record<string, string[]> {
  const normalized: Record<string, string[]> = cloneSkillTriggers(fallback);
  if (!isRecord(value)) return normalized;
  for (const [key, triggers] of Object.entries(value)) {
    if (!Array.isArray(triggers)) continue;
    const clean = triggers.filter((trigger): trigger is string => typeof trigger === "string" && trigger.trim().length > 0);
    normalized[key] = clean;
  }
  return normalized;
}

function cloneSkillTriggers(value: Record<string, string[]>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(value).map(([key, triggers]) => [key, [...triggers]])
  );
}
