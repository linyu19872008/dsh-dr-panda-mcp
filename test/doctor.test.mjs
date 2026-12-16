import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";

import {
  buildDoctorReport,
  buildReport,
  healthzUrlFrom,
  listBridgeTools,
  readBridgeTools,
  readSelfVersion,
  resolveConfig,
} from "../lib/index.js";
import { probeHealthz, probeMcpInitialize } from "../lib/probe.js";
import {
  DEFAULT_URL,
  normalizeSettings,
  resolveUrl,
  settingsPath,
  writeSettings,
} from "../lib/settings.js";

const originalHome = process.env.DSH_HOME;
const temps = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
  if (originalHome === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = originalHome;
  delete process.env.DR_PANDA_MCP_URL;
  delete process.env.DR_PANDA_MCP_TOKEN;
  delete process.env.DR_PANDA_MCP_SERVER;
});

function tempHome() {
  const dir = mkdtempSync(join(tmpdir(), "dpm-"));
  temps.push(dir);
  process.env.DSH_HOME = dir;
  return dir;
}

describe("normalizeSettings", () => {
  it("clamps invalid values", () => {
    const { settings, notes } = normalizeSettings({
      mcpUrl: "not-a-url",
      serverName: "bad name",
      toolCallTimeoutMs: 1,
    });
    assert.equal(settings.mcpUrl, DEFAULT_URL);
    assert.equal(settings.serverName, "drpanda");
    assert.equal(settings.toolCallTimeoutMs, 120000);
    assert.ok(notes.length >= 2);
  });
});

describe("resolveUrl", () => {
  it("prefers settings over env", () => {
    process.env.DR_PANDA_MCP_URL = "http://env.example/mcp";
    const got = resolveUrl({
      version: 1,
      mcpUrl: "http://settings.example/mcp",
      serverName: "drpanda",
      toolCallTimeoutMs: 120000,
    });
    assert.equal(got.url, "http://settings.example/mcp");
    assert.equal(got.source, "settings");
  });

  it("falls back to env then default", () => {
    assert.equal(resolveUrl(null).source, "default");
    process.env.DR_PANDA_MCP_URL = "http://env.example/mcp";
    assert.equal(resolveUrl(null).url, "http://env.example/mcp");
  });
});

describe("settings persistence", () => {
  it("round-trips through DSH_HOME", () => {
    const home = tempHome();
    const written = writeSettings({
      mcpUrl: "http://127.0.0.1:9000/mcp",
      serverName: "drpanda",
      toolCallTimeoutMs: 90000,
    });
    assert.equal(written.settings.mcpUrl, "http://127.0.0.1:9000/mcp");
    assert.equal(settingsPath(home), join(home, "dsh-dr-panda-mcp.settings.json"));
    const cfg = resolveConfig();
    assert.equal(cfg.url, "http://127.0.0.1:9000/mcp");
  });
});

describe("resolveConfig", () => {
  it("defaults url and serverName when env is empty", () => {
    tempHome();
    const cfg = resolveConfig();
    assert.equal(cfg.url, "http://127.0.0.1:8111/mcp");
    assert.equal(cfg.serverName, "drpanda");
  });
});

describe("healthzUrlFrom", () => {
  it("rewrites /mcp to /healthz", () => {
    assert.equal(healthzUrlFrom("http://127.0.0.1:8111/mcp"), "http://127.0.0.1:8111/healthz");
  });
});

describe("listBridgeTools", () => {
  it("uses the current DSH tools.getAll() API", () => {
    const tools = {
      getAll() {
        return [{ name: "mcp__drpanda__systems_status" }, { name: "mcp__other__x" }];
      },
    };
    assert.deepEqual(listBridgeTools(tools, "drpanda"), ["mcp__drpanda__systems_status"]);
    assert.deepEqual(readBridgeTools(tools, "drpanda"), {
      names: ["mcp__drpanda__systems_status"],
      error: null,
    });
  });

  it("keeps legacy tools.list() fallback", () => {
    const tools = {
      list() {
        return [{ name: "mcp__drpanda__systems_status" }];
      },
    };
    assert.deepEqual(listBridgeTools(tools, "drpanda"), ["mcp__drpanda__systems_status"]);
  });

  it("does not turn a registry failure into an empty result", () => {
    const tools = {
      getAll() {
        throw new Error("tool registry unavailable");
      },
    };
    assert.deepEqual(readBridgeTools(tools, "drpanda"), {
      names: [],
      error: "tool registry unavailable",
    });
    const missing = readBridgeTools({}, "drpanda");
    assert.equal(missing.error, "tools service exposes neither getAll() nor list()");
  });
});

describe("self version", () => {
  it("reads the real package.json version", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    assert.deepEqual(readSelfVersion(), { version: pkg.version, error: null });
  });
});

describe("probes", () => {
  it("probeHealthz reports ok", async () => {
    const result = await probeHealthz("http://example.test/healthz", async () => ({
      ok: true,
      status: 200,
      text: async () => '{"ok":true}',
    }));
    assert.equal(result.ok, true);
  });

  it("probeMcpInitialize maps 401", async () => {
    const result = await probeMcpInitialize("http://example.test/mcp", "bad", "0.2.0", async () => ({
      ok: false,
      status: 401,
      text: async () => "unauthorized",
    }));
    assert.equal(result.state, "unauthorized");
  });
});

describe("buildReport", () => {
  it("includes next steps", async () => {
    tempHome();
    process.env.DR_PANDA_MCP_TOKEN = "tok";
    const report = await buildReport({
      tools: { list: () => [] },
      fetchImpl: async () => {
        throw new Error("offline");
      },
    });
    assert.match(report, /Next steps/);
    assert.match(report, /DR_PANDA_MCP_TOKEN: set/);
  });
});

function fakeFetch({ healthOk = true, mcpStatus = 200 } = {}) {
  return async (url) => {
    if (String(url).endsWith("/healthz")) {
      return {
        ok: healthOk,
        status: healthOk ? 200 : 503,
        text: async () => (healthOk ? '{"ok":true}' : "unavailable"),
      };
    }
    return {
      ok: mcpStatus >= 200 && mcpStatus < 300,
      status: mcpStatus,
      text: async () => (mcpStatus === 401 ? "unauthorized" : "{}"),
    };
  };
}

describe("buildDoctorReport", () => {
  it("reports version, real tool names, and only ready guidance when healthy", async () => {
    tempHome();
    process.env.DR_PANDA_MCP_TOKEN = "tok";
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const report = await buildDoctorReport({
      tools: {
        getAll: () => [
          { name: "mcp__drpanda__systems_status" },
          { name: "mcp__drpanda__mysql_query" },
          { name: "mcp__other__tool" },
        ],
      },
      fetchImpl: fakeFetch(),
    });
    assert.match(report, new RegExp(`plugin version: ${pkg.version.replaceAll(".", "\\.")}`));
    assert.doesNotMatch(report, /plugin version: unknown/);
    assert.match(report, /mcp__drpanda__systems_status/);
    assert.match(report, /mcp__drpanda__mysql_query/);
    assert.match(report, /Bridge ready: 2 tool\(s\) registered/);
    assert.match(report, /Bridge is ready — call mcp__drpanda__systems_status/);
    assert.doesNotMatch(report, /mcp__other__tool/);
    assert.doesNotMatch(report, /none matching/);
    assert.doesNotMatch(report, /Deploy\/start DrPanda MCP/);
    assert.doesNotMatch(report, /My account/);
  });

  it("explains the startup reconnect window when the probe is up but tools are empty", async () => {
    tempHome();
    process.env.DR_PANDA_MCP_TOKEN = "tok";
    const report = await buildDoctorReport({
      tools: { getAll: () => [] },
      fetchImpl: fakeFetch(),
    });
    assert.match(report, /direct probe state: connected/);
    assert.match(report, /0 tools matching mcp__drpanda__\*/);
    assert.match(report, /initial connection failed and the bridge is reconnecting/);
    assert.match(report, /Wait for the background bridge reconnect/);
    assert.doesNotMatch(report, /Deploy\/start DrPanda MCP/);
  });

  it("surfaces tool registry errors instead of claiming zero tools", async () => {
    tempHome();
    process.env.DR_PANDA_MCP_TOKEN = "tok";
    const report = await buildDoctorReport({
      tools: {
        getAll() {
          throw new Error("registry exploded");
        },
      },
      fetchImpl: fakeFetch(),
    });
    assert.match(report, /tool registry error: registry exploded/);
    assert.match(report, /not a zero-tool result/);
    assert.doesNotMatch(report, /0 tools matching/);
    assert.doesNotMatch(report, /Bridge ready/);
  });

  it("gives only auth-specific next steps on 401", async () => {
    tempHome();
    process.env.DR_PANDA_MCP_TOKEN = "bad";
    const report = await buildDoctorReport({
      tools: { getAll: () => [] },
      fetchImpl: fakeFetch({ mcpStatus: 401 }),
    });
    assert.match(report, /direct probe state: unauthorized/);
    assert.match(report, /Regenerate the MCP token/);
    assert.doesNotMatch(report, /Deploy\/start DrPanda MCP/);
  });

  it("guides first-time users to DrPanda setup and plugin configuration when no token exists", async () => {
    tempHome();
    const report = await buildDoctorReport({
      tools: { getAll: () => [] },
      fetchImpl: fakeFetch({ mcpStatus: 401 }),
    });
    assert.match(report, /My account → MCP access/);
    assert.match(report, /Deploy\/start DrPanda MCP/);
    assert.match(report, /settings → DrPanda MCP|plugin's page/);
  });
});
