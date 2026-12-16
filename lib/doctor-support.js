/**
 * Shared helpers for doctor / tests (kept importable without spinning routes).
 */
export { healthzUrlFrom, probeConnection, probeHealthz, probeMcpInitialize } from "./probe.js";

/**
 * Read the MCP tools registered for one server namespace.
 *
 * Current DSH exposes `tools.getAll()`; older releases exposed `tools.list()`.
 * Never turn a failed registry query into an empty list: callers need to tell
 * "no tools registered yet" apart from "could not read the registry".
 *
 * @param {object | undefined} tools
 * @param {string} serverName
 * @returns {{ names: string[], error: string | null }}
 */
export function readBridgeTools(tools, serverName) {
  const prefix = `mcp__${serverName}__`;
  const names = [];
  try {
    let list;
    if (typeof tools?.getAll === "function") {
      list = tools.getAll();
    } else if (typeof tools?.list === "function") {
      list = tools.list();
    } else {
      return {
        names: [],
        error: "tools service exposes neither getAll() nor list()",
      };
    }
    if (!Array.isArray(list)) {
      return { names: [], error: "tool registry returned a non-array result" };
    }
    for (const item of list) {
      const name = typeof item === "string" ? item : item?.name;
      if (typeof name === "string" && name.startsWith(prefix)) names.push(name);
    }
  } catch (error) {
    return {
      names: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
  return { names: names.sort(), error: null };
}

/**
 * @param {object | undefined} tools
 * @param {string} serverName
 * @returns {string[]}
 */
export function listBridgeToolsPlaceholder(tools, serverName) {
  return readBridgeTools(tools, serverName).names;
}
