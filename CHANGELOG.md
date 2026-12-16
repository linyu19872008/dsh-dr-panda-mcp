# Changelog

## 0.3.0

- Fixed doctor `plugin version: unknown` by reading the package's own `package.json` with the correct root path.
- Fixed doctor false "no tools" report: use DSH `tools.getAll()` with legacy `tools.list()` fallback; surface registry errors instead of swallowing them.
- Doctor now separates direct health/initialize probes from bridge tool registration, explains startup reconnect windows, and emits state-specific next steps only.
- Plugin settings page now includes DrPanda MCP setup guidance, token/URL hints, docs link, and post-save usage steps.
- Marketplace and README copy now lead with troubleshooting outcomes, explain the 2-step setup, and link to DrPanda installation/configuration.
- Tuned bridge reconnect backoff (500ms initial, 5s max) to shorten tool-availability gaps.
- Expanded tests to cover the current DSH tools service contract and doctor report states.

## 0.2.0

- Plugin detail page + Settings → DrPanda MCP form for MCP URL and Bearer Token.
- Token stored as DSH credential `DR_PANDA_MCP_TOKEN`; URL synced to `DR_PANDA_MCP_URL` for official `expandTemplates` hot-reconnect.
- Test connection button (healthz + MCP initialize).
- Bridge patch uses credentials + `expandTemplates`; env vars remain CI/fallback.
- README primary path is the UI; export instructions moved to Advanced.

## 0.1.0

- Initial carrier bundle: mounts `@deepseek-ai/dsh-mcp-client` over Streamable HTTP.
- Host tool `drpanda_mcp_doctor` probes env, `/healthz`, and MCP `initialize`.
- Env knobs: `DR_PANDA_MCP_URL`, `DR_PANDA_MCP_TOKEN`, `DR_PANDA_MCP_SERVER`.
