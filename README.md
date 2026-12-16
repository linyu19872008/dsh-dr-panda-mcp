# dsh-dr-panda-mcp

**English** · [中文](./README.zh.md)

Read-only production incident troubleshooting inside DeepSeek Harness: connect [DrPanda MCP](https://github.com/linyu19872008/dr-panda-mcp) and let the agent correlate logs, data, caches, queues, and configuration by `environment` / `target` across 10 registered system types — MySQL, MongoDB, Elasticsearch, Redis, GitLab, RabbitMQ, Kafka, CLS, Nacos, and Jenkins. Credentials never reach the model.

This plugin connects DSH to DrPanda MCP (settings page, connection test, hot reconnect, `drpanda_mcp_doctor`). It does **not** bundle the DrPanda service.

```text
DeepSeek Harness
  └─ dsh-dr-panda-mcp (this plugin)
       ├─ plugin page / Settings → DrPanda MCP   (URL + Token form)
       ├─ drpanda_mcp_doctor
       └─ @deepseek-ai/dsh-mcp-client
            └─ dr-panda-mcp (deploy separately or reuse existing)
                 └─ registered production systems (read-only)
```

## Step 1: Prepare the DrPanda MCP service

Already running DrPanda MCP? Copy its **MCP URL** and **Bearer Token**, then skip to step 2.

No service yet? Follow the [DrPanda MCP quick start](https://github.com/linyu19872008/dr-panda-mcp/blob/main/README.md#quick-start):

```bash
# Option 1: install from PyPI (run in a dedicated directory; uses ./data)
uv tool install dr-panda-mcp
dr-panda-mcp

# Option 2: run from source
git clone https://github.com/linyu19872008/dr-panda-mcp.git
cd dr-panda-mcp
uv sync
uv run dr-panda-mcp
```

1. Open `http://127.0.0.1:8111/` and finish the first-run setup wizard: set the admin password, choose a config database, test the connection, complete setup, and **save the MCP Token shown on the completion page**.
2. Later you can also sign in to DrPanda and create a Bearer Token under **My account → MCP access** (the full value is shown once; a web login session cannot replace the MCP token).
3. Register troubleshooting targets in the DrPanda console and test each connection (a new target must pass its connection test before saving); install optional component extras as needed.

If DrPanda runs on another host/container or DSH runs elsewhere: use an MCP address reachable from the DSH host, do not blindly copy `127.0.0.1`; use an HTTPS reverse proxy for remote/production deployments and do not expose the admin console publicly. See the [DrPanda README](https://github.com/linyu19872008/dr-panda-mcp/blob/main/README.md) for full deployment docs.

## Step 2: Install and configure this plugin

Install from the plugin marketplace, or run:

```bash
dsh plugin --profile web add github:linyu19872008/dsh-dr-panda-mcp
```

Restart DSH, then open **Plugins → dsh-dr-panda-mcp** (or **Settings → DrPanda MCP**):

1. Enter the **MCP URL** (default `http://127.0.0.1:8111/mcp`; for a remote service use an address reachable from DSH)
2. Paste the **Bearer Token** (from DrPanda's setup completion page or **My account → MCP access**)
3. Click **Save**, then **Test connection**
4. Call `mcp__drpanda__systems_status` (use `drpanda_mcp_doctor` first if something fails)

The token is stored as DSH credential `DR_PANDA_MCP_TOKEN` (not in the patch file). The URL is synced to `DR_PANDA_MCP_URL` so changes hot-reconnect through the official MCP client.

## How to use it after installation

- **See available environments and targets**: call `mcp__drpanda__systems_status` in a chat.
- **Ask the agent to investigate**: for example, "Use DrPanda to check recent errors on `<target>` in `<environment>` and correlate logs, database, and cache to find the root cause."
- **Use component tools directly**: `mysql_query`, `cls_search`, `kafka_lag`, `redis_*`, `nacos_*`, `jenkins_*`, and the other read-only tools (39 tools across 10 component types plus `systems_status`).
- **When something fails**: call `drpanda_mcp_doctor` and follow its state-specific next steps.

| Tool / capability | Purpose |
| --- | --- |
| `mcp__drpanda__systems_status` | Environment / target / capability discovery |
| `mcp__drpanda__mysql_*` / `mongo_*` / `es_*` / `redis_*` | Read-only datastore, search, and cache queries |
| `mcp__drpanda__cls_*` / `gitlab_*` | Read-only logs and code |
| `mcp__drpanda__kafka_*` / `rabbit_*` | Queue and backlog inspection |
| `mcp__drpanda__nacos_*` / `jenkins_*` | Config and CI information |
| `drpanda_mcp_doctor` | Check settings, probes, registered tools, and next steps |

## Troubleshooting

| Symptom | Action |
| --- | --- |
| `mcp__drpanda__*` tools are missing right after restart / on first call | If DrPanda is temporarily unreachable, the bridge reconnects in the background (starting around 0.5s with backoff). Run `drpanda_mcp_doctor` to distinguish "direct probe reachable but no tools registered" from a config error, wait for reconnect, then retry. If tools stay absent, verify DrPanda is running and the URL is reachable from the DSH host. |
| `401 unauthorized` | Regenerate the token under DrPanda **My account → MCP access**, update it on the plugin page, and save. |
| `503 not_installed` | Complete DrPanda's first-run setup wizard first. |
| `unreachable` | Check the DrPanda process, port/firewall, remote address, and HTTPS configuration. |
| Direct probe OK but tool count is 0 | The bridge may still be reconnecting; read `drpanda_mcp_doctor` guidance and DSH host logs for `mcp-client(drpanda)`. Registry read failures are now reported explicitly instead of a false "none". |

## Advanced / CI (environment variables)

For UI-less setups; values saved in the UI take precedence over the environment:

| Variable | Default | Meaning |
| --- | --- | --- |
| `DR_PANDA_MCP_URL` | `http://127.0.0.1:8111/mcp` | MCP endpoint |
| `DR_PANDA_MCP_TOKEN` | _(empty)_ | Bearer token |
| `DR_PANDA_MCP_SERVER` | `drpanda` | Tool namespace |

Clear the stored token on the plugin page to fall back to the environment variable.

## Development

```bash
npm test
npm run check
```

## License

MIT
