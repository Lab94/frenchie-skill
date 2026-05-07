import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import type { AddressInfo } from "node:net";

const packageDirectory = resolve(import.meta.dirname, "..");
const cliPath = join(packageDirectory, "bin", "install.cjs");

type CliResult = {
  status: number | null;
  stdout: string;
  stderr: string;
};

type DeviceServerResponse =
  | { status: "pending"; interval?: number }
  | { status: "slow_down"; interval?: number }
  | { status: "expired" }
  | { status: "approved"; apiKey?: string; keyPrefix?: string };

type DeviceServerState = {
  startBodies: unknown[];
  tokenBodies: unknown[];
};

async function runCli(args: string[], options: { cwd: string; env?: NodeJS.ProcessEnv }): Promise<CliResult> {
  const child = spawn("node", [cliPath, ...args], {
    cwd: options.cwd,
    env: options.env,
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  const status = await new Promise<number | null>((resolveStatus) => {
    child.on("close", (code) => resolveStatus(code));
  });

  return { status, stdout, stderr };
}

async function withDeviceServer<T>(
  tokenResponses: DeviceServerResponse[],
  fn: (baseUrl: string, state: DeviceServerState) => Promise<T>
): Promise<T> {
  const state: DeviceServerState = { startBodies: [], tokenBodies: [] };
  let tokenIndex = 0;
  const server = createServer(async (req, res) => {
    try {
      if (req.method === "POST" && req.url === "/auth/device/start") {
        state.startBodies.push(await readJsonBody(req));
        writeJson(res, 200, {
          deviceCode: "dev_test_code",
          userCode: "ABCD-EFGH",
          verificationUri: "https://getfrenchie.dev/device",
          verificationUriComplete: "https://getfrenchie.dev/device?user_code=ABCD-EFGH",
          expiresIn: 60,
          interval: 0
        });
        return;
      }
      if (req.method === "POST" && req.url === "/auth/device/token") {
        state.tokenBodies.push(await readJsonBody(req));
        const response = tokenResponses[Math.min(tokenIndex, tokenResponses.length - 1)];
        tokenIndex += 1;
        writeJson(res, 200, response);
        return;
      }
      writeJson(res, 404, { error: "not found" });
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${address.port}`, state);
  } finally {
    await new Promise<void>((resolveClose, rejectClose) => {
      server.close((error) => (error ? rejectClose(error) : resolveClose()));
    });
  }
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolveBody, rejectBody) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk.toString();
    });
    req.on("end", () => {
      try {
        resolveBody(raw ? JSON.parse(raw) : {});
      } catch (error) {
        rejectBody(error);
      }
    });
    req.on("error", rejectBody);
  });
}

function writeJson(res: ServerResponse, statusCode: number, body: unknown) {
  res.writeHead(statusCode, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

test("login approved writes MCP config and never prints the full API key", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-login-approved-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-login-approved-home-"));
  const apiKey = "fr_LOGIN_SECRET_1234567890abcd";
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  await withDeviceServer([{ status: "approved", apiKey, keyPrefix: "fr_live" }], async (baseUrl, state) => {
    const result = await runCli(["login", "--agent", "codex", "--non-interactive"], {
      cwd: projectDirectory,
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_BASE_URL: baseUrl, FRENCHIE_API_KEY: "" }
    });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.deepEqual(state.startBodies, [{ installTarget: "codex" }]);
    assert.deepEqual(state.tokenBodies, [{ deviceCode: "dev_test_code" }]);
    assert.match(result.stdout, /https:\/\/getfrenchie\.dev\/device\?user_code=ABCD-EFGH/);
    assert.match(result.stdout, /ABCD-EFGH/);
    assert.match(result.stdout + result.stderr, /fr_…abcd/);
    assert.doesNotMatch(result.stdout + result.stderr, new RegExp(apiKey));

    const toml = readFileSync(join(projectDirectory, ".codex", "config.toml"), "utf8");
    assert.match(toml, /\[mcp_servers\.frenchie\]/);
    assert.match(toml, new RegExp(`FRENCHIE_API_KEY = "${apiKey}"`));
  });
});

test("login polls through pending before approved", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-login-pending-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-login-pending-home-"));
  const apiKey = "fr_PENDING_THEN_APPROVED_abcd";
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  await withDeviceServer(
    [
      { status: "pending", interval: 0 },
      { status: "approved", apiKey }
    ],
    async (baseUrl, state) => {
      const result = await runCli(["login", "--agent", "codex", "--non-interactive"], {
        cwd: projectDirectory,
        env: { ...process.env, HOME: fakeHome, FRENCHIE_API_BASE_URL: baseUrl, FRENCHIE_API_KEY: "" }
      });

      assert.equal(result.status, 0, result.stderr || result.stdout);
      assert.equal(state.tokenBodies.length, 2);
      assert.match(result.stdout + result.stderr, /approved|connected|logged in/i);
      assert.match(readFileSync(join(projectDirectory, ".codex", "config.toml"), "utf8"), /fr_PENDING_THEN_APPROVED_abcd/);
    }
  );
});

test("login exits on expired device code without writing an API key", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-login-expired-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-login-expired-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  await withDeviceServer([{ status: "expired" }], async (baseUrl) => {
    const result = await runCli(["login", "--agent", "codex", "--non-interactive"], {
      cwd: projectDirectory,
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_BASE_URL: baseUrl, FRENCHIE_API_KEY: "" }
    });

    assert.equal(result.status, 1);
    assert.match(result.stdout + result.stderr, /expired/i);
    assert.equal(existsSync(join(projectDirectory, ".codex", "config.toml")), false);
  });
});

test("install without an API key still writes MCP config without FRENCHIE_API_KEY", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-install-no-key-config-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-install-no-key-config-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  const result = await runCli(["install", "--agent", "codex", "--non-interactive"], {
    cwd: projectDirectory,
    env: { ...process.env, HOME: fakeHome, FRENCHIE_API_KEY: "" }
  });

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /\.codex\/config\.toml/);
  assert.match(result.stdout + result.stderr, /npx @lab94\/frenchie login/);

  const toml = readFileSync(join(projectDirectory, ".codex", "config.toml"), "utf8");
  assert.match(toml, /\[mcp_servers\.frenchie\]/);
  assert.doesNotMatch(toml, /FRENCHIE_API_KEY/);
});

test("login fails closed when approved response omits a valid API key", async () => {
  const projectDirectory = await mkdtemp(join(tmpdir(), "frenchie-login-malformed-approved-"));
  const fakeHome = await mkdtemp(join(tmpdir(), "frenchie-login-malformed-approved-home-"));
  await writeFile(join(projectDirectory, "AGENTS.md"), "# project\n");

  await withDeviceServer([{ status: "approved", apiKey: "not-a-frenchie-key" }], async (baseUrl) => {
    const result = await runCli(["login", "--agent", "codex", "--non-interactive"], {
      cwd: projectDirectory,
      env: { ...process.env, HOME: fakeHome, FRENCHIE_API_BASE_URL: baseUrl, FRENCHIE_API_KEY: "" }
    });

    assert.equal(result.status, 1);
    assert.match(result.stdout + result.stderr, /malformed|invalid/i);
    assert.equal(existsSync(join(projectDirectory, ".codex", "config.toml")), false);
  });
});
