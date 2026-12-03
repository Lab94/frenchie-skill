import { spawn as nodeSpawn } from "node:child_process";

export const DRIVE_FILE_NOT_PICKED = "DRIVE_FILE_NOT_PICKED";

const DRIVE_PICKER_PATH = "/dashboard/integrations/google-drive";
const FRENCHIE_DASHBOARD_HOSTS = new Set(["getfrenchie.dev", "www.getfrenchie.dev"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** If the opener is still running after this long, it has handed off to a browser. */
const OPEN_SETTLE_MS = 3000;

export interface ApiErrorDetails {
  code?: string;
  message?: string;
  fileId?: string;
  dashboardUrl?: string;
}

/**
 * Reads the error details out of a worker error body. The worker's global
 * exception filter nests them under `message`
 * (`{ statusCode, path, message: { message, code, ... } }`); a flat body is
 * read as-is.
 */
export function readApiErrorDetails(payload: unknown): ApiErrorDetails {
  if (!payload || typeof payload !== "object") {
    return {};
  }

  const outer = payload as Record<string, unknown>;
  const inner =
    outer.message && typeof outer.message === "object"
      ? (outer.message as Record<string, unknown>)
      : outer;

  return {
    code: nonEmptyString(inner.code),
    message: nonEmptyString(inner.message),
    fileId: nonEmptyString(inner.fileId),
    dashboardUrl: nonEmptyString(inner.dashboardUrl)
  };
}

/**
 * The only links the stdio server will open in the user's browser: Frenchie's
 * own Drive Picker page over HTTPS, or a localhost dashboard while the API
 * itself is local (development). Anything else stays a link in the tool
 * result for the user to judge.
 */
export function isTrustedDrivePickerUrl(url: string, apiUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.username || parsed.password || parsed.pathname !== DRIVE_PICKER_PATH) {
    return false;
  }

  if (parsed.protocol === "https:" && FRENCHIE_DASHBOARD_HOSTS.has(parsed.hostname)) {
    return parsed.port === "";
  }

  const isWebProtocol = parsed.protocol === "http:" || parsed.protocol === "https:";
  return isWebProtocol && LOOPBACK_HOSTS.has(parsed.hostname) && isLoopbackUrl(apiUrl);
}

interface ChildLike {
  once(event: "error", listener: (error: Error) => void): unknown;
  once(event: "exit", listener: (code: number | null) => void): unknown;
  unref?: () => void;
}

export interface OpenUrlDeps {
  platform?: NodeJS.Platform;
  spawnFn?: (command: string, args: string[], options: { stdio: "ignore"; detached: boolean }) => ChildLike;
}

/**
 * Opens a URL in the default browser. Returns false when it could not.
 *
 * stdio is ignored on purpose: in stdio mode this process's stdout is the MCP
 * channel, so the opener must never write to it. Windows is skipped, like the
 * installer's browser login, because `cmd /c start` would parse the URL again.
 */
export function openUrlInBrowser(url: string, deps: OpenUrlDeps = {}): Promise<boolean> {
  const platform = deps.platform ?? process.platform;
  if (platform === "win32") {
    return Promise.resolve(false);
  }

  const spawnFn = deps.spawnFn ?? (nodeSpawn as unknown as NonNullable<OpenUrlDeps["spawnFn"]>);
  const command = platform === "darwin" ? "open" : "xdg-open";

  return new Promise((resolve) => {
    let settled = false;
    // Still running after OPEN_SETTLE_MS: the opener has handed off to a browser.
    const timer = setTimeout(() => finish(true), OPEN_SETTLE_MS);
    timer.unref?.();

    function finish(opened: boolean): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(opened);
    }

    let child: ChildLike;
    try {
      child = spawnFn(command, [url], { stdio: "ignore", detached: true });
    } catch {
      finish(false);
      return;
    }

    child.once("error", () => finish(false));
    child.once("exit", (code) => finish(code === 0));
    child.unref?.();
  });
}

/** Opens a Drive Picker link from a worker error, but only a trusted one. */
export function createDrivePickerOpener(
  apiUrl: string,
  deps: OpenUrlDeps = {}
): (url: string) => Promise<boolean> {
  return async (url) => (isTrustedDrivePickerUrl(url, apiUrl) ? openUrlInBrowser(url, deps) : false);
}

function isLoopbackUrl(url: string): boolean {
  try {
    return LOOPBACK_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
