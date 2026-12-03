import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ApiClient, ApiError } from "../src/mcp/api-client";
import {
  isTrustedDrivePickerUrl,
  openUrlInBrowser,
  readApiErrorDetails
} from "../src/mcp/drive-access";
import { registerTools, type ToolOptions } from "../src/mcp/tools";

const FILE_ID = "1MRTyDwfdf-H25ppkC7WNFVCoAsJXI2d6";
const SOURCE_URL = `https://drive.google.com/file/d/${FILE_ID}/view?usp=drive_link`;
const DASHBOARD_URL = `https://getfrenchie.dev/dashboard/integrations/google-drive?fileId=${FILE_ID}`;
const NOT_PICKED_MESSAGE =
  "This Drive file has not been authorized. Open the Drive Picker link and select it first.";

/** The body the worker really sends: its global filter nests the details under `message`. */
function notPickedError(): ApiError {
  return new ApiError(
    JSON.stringify({ message: NOT_PICKED_MESSAGE }),
    400,
    {
      statusCode: 400,
      path: "/jobs/ocr",
      timestamp: "2026-12-03T07:55:03.023Z",
      message: {
        message: NOT_PICKED_MESSAGE,
        code: "DRIVE_FILE_NOT_PICKED",
        dashboardUrl: DASHBOARD_URL,
        fileId: FILE_ID
      }
    }
  );
}

const DONE_RESPONSE = {
  jobId: "job_drive",
  status: "done" as const,
  creditsUsed: 1,
  resultExpiresAt: "2026-12-03T09:00:00.000Z",
  result: { kind: "markdown" as const, markdown: "# Invoice\n\nTotal: 42" }
};

interface Harness {
  call: (args: Record<string, unknown>) => Promise<{ isError?: boolean; content?: Array<{ text?: string }> }>;
  createCalls: number;
  authorizationChecks: string[];
  openedUrls: string[];
}

async function withHarness(
  overrides: {
    transportMode: "stdio" | "http";
    /** Authorization check results, in order; the last one repeats. */
    authorizations?: boolean[];
    openResult?: boolean;
    createErrors?: ApiError[];
    smartWaitTimeoutMs?: number;
  },
  run: (h: Harness) => Promise<void>
): Promise<void> {
  const outputDir = await mkdtemp(join(tmpdir(), "frenchie-drive-access-"));
  const callbacks = new Map<string, (args: unknown) => Promise<unknown>>();
  const server = {
    registerTool(name: string, _config: unknown, callback: (args: unknown) => Promise<unknown>) {
      callbacks.set(name, callback);
    }
  };
  const authorizations = overrides.authorizations ?? [false];
  const createErrors = [...(overrides.createErrors ?? [notPickedError()])];
  const harness: Harness = {
    call: async (args) => (await callbacks.get("ocr_to_markdown")!(args)) as never,
    createCalls: 0,
    authorizationChecks: [],
    openedUrls: []
  };

  const options: ToolOptions = {
    defaultApiKey: "fr_test",
    defaultLanguage: undefined,
    smartWaitIntervalMs: 1,
    smartWaitTimeoutMs: overrides.smartWaitTimeoutMs ?? 200,
    outputDir,
    transportMode: overrides.transportMode,
    openDrivePicker: async (url: string) => {
      harness.openedUrls.push(url);
      return overrides.openResult ?? true;
    },
    apiClient: {
      createOcrJob: async () => {
        harness.createCalls += 1;
        const error = createErrors.shift();
        if (error) throw error;
        return DONE_RESPONSE;
      },
      getDriveAuthorization: async (_apiKey: string, fileId: string) => {
        harness.authorizationChecks.push(fileId);
        const index = Math.min(harness.authorizationChecks.length - 1, authorizations.length - 1);
        return { fileId, authorized: authorizations[index]! };
      },
      storeResultFile: async () => ({ objectKey: "results/x" })
    } as never
  };

  registerTools(server as never, options);
  try {
    await run(harness);
  } finally {
    await rm(outputDir, { recursive: true, force: true });
  }
}

const textOf = (result: { content?: Array<{ text?: string }> }): string =>
  (result.content ?? []).map((c) => c.text ?? "").join("\n");

// ── Error details ──────────────────────────────────────────────────────────

test("readApiErrorDetails reads the worker's nested error body", () => {
  assert.deepEqual(readApiErrorDetails(notPickedError().payload), {
    code: "DRIVE_FILE_NOT_PICKED",
    message: NOT_PICKED_MESSAGE,
    fileId: FILE_ID,
    dashboardUrl: DASHBOARD_URL
  });
});

test("readApiErrorDetails still reads a flat error body", () => {
  assert.deepEqual(
    readApiErrorDetails({ code: "DRIVE_NOT_CONNECTED", message: "Drive is not connected." }),
    { code: "DRIVE_NOT_CONNECTED", message: "Drive is not connected.", fileId: undefined, dashboardUrl: undefined }
  );
  assert.deepEqual(readApiErrorDetails(undefined), {});
});

// ── stdio: open the Picker and wait in the same call ───────────────────────

test("stdio opens the Drive Picker link and finishes the job once the user picks the file", async () => {
  await withHarness({ transportMode: "stdio", authorizations: [false, false, true] }, async (h) => {
    const result = await h.call({ source_url: SOURCE_URL });

    assert.notEqual(result.isError, true, textOf(result));
    assert.deepEqual(h.openedUrls, [DASHBOARD_URL]);
    assert.deepEqual(h.authorizationChecks, [FILE_ID, FILE_ID, FILE_ID]);
    assert.equal(h.createCalls, 2);
    // stdio saves the Markdown next to the caller instead of returning it inline.
    assert.match(textOf(result), /Saved to \.frenchie\/.+\/result\.md/);
  });
});

test("stdio returns the link at once when the browser cannot be opened", async () => {
  await withHarness({ transportMode: "stdio", openResult: false }, async (h) => {
    const result = await h.call({ source_url: SOURCE_URL });

    assert.equal(result.isError, true);
    assert.deepEqual(h.authorizationChecks, []);
    assert.equal(h.createCalls, 1);
    const text = textOf(result);
    assert.match(text, /DRIVE_FILE_NOT_PICKED/);
    assert.ok(text.includes(DASHBOARD_URL));
    assert.match(text, /wait_for_drive_access: true/);
    assert.doesNotMatch(text, /\{"message"/);
  });
});

test("stdio gives up after the wait budget and says the link was opened", async () => {
  await withHarness({ transportMode: "stdio", authorizations: [false], smartWaitTimeoutMs: 20 }, async (h) => {
    const result = await h.call({ source_url: SOURCE_URL });

    assert.equal(result.isError, true);
    assert.equal(h.createCalls, 1);
    assert.ok(h.authorizationChecks.length >= 1);
    const text = textOf(result);
    assert.match(text, /opened/i);
    assert.ok(text.includes(DASHBOARD_URL));
    assert.match(text, /wait_for_drive_access: true/);
  });
});

test("stdio with wait_for_drive_access waits without opening the browser again", async () => {
  await withHarness({ transportMode: "stdio", authorizations: [false, true] }, async (h) => {
    const result = await h.call({ source_url: SOURCE_URL, wait_for_drive_access: true });

    assert.notEqual(result.isError, true, textOf(result));
    assert.deepEqual(h.openedUrls, []);
    assert.equal(h.createCalls, 2);
  });
});

// ── HTTP: return the link, wait only when asked ────────────────────────────

test("HTTP returns the Picker link at once and tells the agent how to wait", async () => {
  await withHarness({ transportMode: "http" }, async (h) => {
    const result = await h.call({ source_url: SOURCE_URL });

    assert.equal(result.isError, true);
    assert.deepEqual(h.openedUrls, []);
    assert.deepEqual(h.authorizationChecks, []);
    const text = textOf(result);
    assert.match(text, /DRIVE_FILE_NOT_PICKED/);
    assert.ok(text.includes(DASHBOARD_URL));
    assert.match(text, /wait_for_drive_access: true/);
  });
});

test("HTTP with wait_for_drive_access waits for the pick, then runs the job", async () => {
  await withHarness({ transportMode: "http", authorizations: [false, true] }, async (h) => {
    const result = await h.call({ source_url: SOURCE_URL, wait_for_drive_access: true });

    assert.notEqual(result.isError, true, textOf(result));
    assert.deepEqual(h.openedUrls, []);
    assert.deepEqual(h.authorizationChecks, [FILE_ID, FILE_ID]);
    assert.equal(h.createCalls, 2);
  });
});

test("Other Drive errors are returned without waiting", async () => {
  const notConnected = new ApiError("Drive is not connected", 400, {
    statusCode: 400,
    message: { message: "Drive is not connected for this account.", code: "DRIVE_NOT_CONNECTED" }
  });
  await withHarness({ transportMode: "stdio", createErrors: [notConnected] }, async (h) => {
    const result = await h.call({ source_url: SOURCE_URL });

    assert.equal(result.isError, true);
    assert.deepEqual(h.openedUrls, []);
    assert.deepEqual(h.authorizationChecks, []);
    assert.match(textOf(result), /DRIVE_NOT_CONNECTED: Drive is not connected for this account\./);
  });
});

// ── Which links may be opened ──────────────────────────────────────────────

test("isTrustedDrivePickerUrl only allows Frenchie's own Drive Picker page", () => {
  const prodApi = "https://api.getfrenchie.dev";
  assert.equal(isTrustedDrivePickerUrl(DASHBOARD_URL, prodApi), true);
  assert.equal(
    isTrustedDrivePickerUrl(`https://www.getfrenchie.dev/dashboard/integrations/google-drive?fileId=${FILE_ID}`, prodApi),
    true
  );
  assert.equal(isTrustedDrivePickerUrl(`http://getfrenchie.dev/dashboard/integrations/google-drive`, prodApi), false);
  assert.equal(isTrustedDrivePickerUrl(`https://getfrenchie.dev.evil.test/dashboard/integrations/google-drive`, prodApi), false);
  assert.equal(isTrustedDrivePickerUrl(`https://getfrenchie.dev/dashboard/api-keys`, prodApi), false);
  assert.equal(isTrustedDrivePickerUrl(`https://user:pw@getfrenchie.dev/dashboard/integrations/google-drive`, prodApi), false);
  assert.equal(isTrustedDrivePickerUrl("not a url", prodApi), false);
});

test("isTrustedDrivePickerUrl allows a localhost dashboard only when the API is local too", () => {
  const localDashboard = `http://localhost:3000/dashboard/integrations/google-drive?fileId=${FILE_ID}`;
  assert.equal(isTrustedDrivePickerUrl(localDashboard, "http://localhost:4010"), true);
  assert.equal(isTrustedDrivePickerUrl(localDashboard, "http://127.0.0.1:4010"), true);
  assert.equal(isTrustedDrivePickerUrl(localDashboard, "https://api.getfrenchie.dev"), false);
});

// ── Opening the browser ────────────────────────────────────────────────────

function fakeSpawn(behaviour: { exitCode?: number; error?: Error }) {
  const calls: Array<{ command: string; args: string[]; options: Record<string, unknown> }> = [];
  const spawnFn = (command: string, args: string[], options: Record<string, unknown>) => {
    calls.push({ command, args, options });
    const child = new EventEmitter() as EventEmitter & { unref: () => void };
    child.unref = () => {};
    setImmediate(() => {
      if (behaviour.error) child.emit("error", behaviour.error);
      else child.emit("exit", behaviour.exitCode ?? 0);
    });
    return child;
  };
  return { calls, spawnFn: spawnFn as never };
}

test("openUrlInBrowser uses `open` on macOS with stdout kept off the MCP channel", async () => {
  const { calls, spawnFn } = fakeSpawn({ exitCode: 0 });

  const opened = await openUrlInBrowser(DASHBOARD_URL, { platform: "darwin", spawnFn });

  assert.equal(opened, true);
  assert.equal(calls[0]?.command, "open");
  assert.deepEqual(calls[0]?.args, [DASHBOARD_URL]);
  assert.equal(calls[0]?.options.stdio, "ignore");
});

test("openUrlInBrowser reports failure when the opener is missing or fails", async () => {
  const missing = fakeSpawn({ error: Object.assign(new Error("spawn xdg-open ENOENT"), { code: "ENOENT" }) });
  assert.equal(await openUrlInBrowser(DASHBOARD_URL, { platform: "linux", spawnFn: missing.spawnFn }), false);
  assert.equal(missing.calls[0]?.command, "xdg-open");

  const failing = fakeSpawn({ exitCode: 3 });
  assert.equal(await openUrlInBrowser(DASHBOARD_URL, { platform: "linux", spawnFn: failing.spawnFn }), false);
});

test("openUrlInBrowser does not try on Windows", async () => {
  const { calls, spawnFn } = fakeSpawn({ exitCode: 0 });

  assert.equal(await openUrlInBrowser(DASHBOARD_URL, { platform: "win32", spawnFn }), false);
  assert.equal(calls.length, 0);
});

// ── API client ─────────────────────────────────────────────────────────────

test("ApiClient.getDriveAuthorization asks the worker about one file", async () => {
  const requests: Array<{ url: string; method?: string }> = [];
  const client = new ApiClient({
    apiUrl: "https://api.example.test/",
    fetchFn: (async (url: string | URL | Request, init?: RequestInit) => {
      requests.push({ url: String(url), method: init?.method });
      return new Response(JSON.stringify({ fileId: "a/b", authorized: true }), { status: 200 });
    }) as typeof fetch
  });

  const result = await client.getDriveAuthorization("fr_test", "a/b");

  assert.deepEqual(result, { fileId: "a/b", authorized: true });
  assert.deepEqual(requests, [
    { url: "https://api.example.test/integrations/google-drive/authorizations/a%2Fb", method: "GET" }
  ]);
});
