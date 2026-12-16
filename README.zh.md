# dsh-dr-panda-mcp

[English](./README.md) · **中文**

在 DeepSeek Harness 里只读排查线上故障：接入 [DrPanda MCP](https://github.com/linyu19872008/dr-panda-mcp) 后，Agent 可按 `environment` / `target` 联合日志、数据、缓存、队列与配置定位根因，覆盖 MySQL、MongoDB、Elasticsearch、Redis、GitLab、RabbitMQ、Kafka、CLS、Nacos、Jenkins 等 10 类已登记系统；生产凭证不下发给模型。

本插件负责把 DrPanda MCP 接入 DSH（设置页、连接测试、热重连、`drpanda_mcp_doctor`），**不内嵌 DrPanda 服务**。

```text
DeepSeek Harness
  └─ dsh-dr-panda-mcp（本插件）
       ├─ 插件页 / 设置 → DrPanda MCP   (URL + Token 表单)
       ├─ drpanda_mcp_doctor
       └─ @deepseek-ai/dsh-mcp-client
            └─ dr-panda-mcp（需另行部署/已有）
                 └─ 已登记的生产系统（只读）
```

## 第一步：准备 DrPanda MCP 服务

已有运行中的 DrPanda MCP？记下它的 **MCP URL** 和 **Bearer Token**，直接跳到第二步。

还没有服务？按 [DrPanda MCP 快速开始](https://github.com/linyu19872008/dr-panda-mcp/blob/main/README.zh-CN.md#快速开始) 部署并启动：

```bash
# 方式一：从 PyPI 安装（在专用目录运行，默认使用 ./data）
uv tool install dr-panda-mcp
dr-panda-mcp

# 方式二：从源码运行
git clone https://github.com/linyu19872008/dr-panda-mcp.git
cd dr-panda-mcp
uv sync
uv run dr-panda-mcp
```

1. 打开 `http://127.0.0.1:8111/`，完成首次安装向导：设置管理员密码、选择配置库、测试连接、完成安装并**保存完成页显示的 MCP Token**。
2. 之后也可以登录 DrPanda，在 **我的 → MCP 访问** 创建 Bearer Token（完整值只显示一次；网页登录 Session 不能代替 MCP Token）。
3. 在 DrPanda 控制台**登记排查目标并测试连接**（新建目标必须先测试成功才能保存）；按需安装各组件 extra。

DrPanda 不在本机或 DSH 跑在另一台机器/容器时：使用 DSH 宿主可访问的 MCP 地址，不要照抄 `127.0.0.1`；远程/生产部署建议 HTTPS 反向代理，不要将管理台暴露到公网。完整部署说明见 [DrPanda 中文 README](https://github.com/linyu19872008/dr-panda-mcp/blob/main/README.zh-CN.md)。

## 第二步：安装并配置本插件

从插件市场安装，或执行：

```bash
dsh plugin --profile web add github:linyu19872008/dsh-dr-panda-mcp
```

重启 DSH，打开 **插件 → dsh-dr-panda-mcp**（或 **设置 → DrPanda MCP**）：

1. 填写 **MCP URL**（本机默认 `http://127.0.0.1:8111/mcp`；远程换成 DSH 可访问的地址）
2. 粘贴 **Bearer Token**（来自 DrPanda 安装完成页，或「我的 → MCP 访问」）
3. 点 **保存**，再点 **测试连接**
4. 调用 `mcp__drpanda__systems_status`（失败时先调 `drpanda_mcp_doctor`）

Token 写入 DSH credentials 键 `DR_PANDA_MCP_TOKEN`（不会进 patch）；URL 同步到 `DR_PANDA_MCP_URL`，变更走官方 bridge 热重连。

## 装好后怎么用

- **先看可用环境与目标**：在对话中调用 `mcp__drpanda__systems_status`，确认已登记的环境、目标和可用工具。
- **直接让 Agent 排查**：例如“用 DrPanda 查一下 `<environment>` 的 `<target>` 最近报错，结合日志、数据库和缓存定位根因”。
- **按组件取数**：`mysql_query`、`cls_search`、`kafka_lag`、`redis_*`、`nacos_*`、`jenkins_*` 等 39 个只读工具（10 类组件 + `systems_status`）。
- **排查失败**：调用 `drpanda_mcp_doctor`，按它给出的状态与下一步处理。

| 工具/能力 | 用途 |
| --- | --- |
| `mcp__drpanda__systems_status` | 环境 / 目标 / 能力发现 |
| `mcp__drpanda__mysql_*` / `mongo_*` / `es_*` / `redis_*` | 数据库、搜索与缓存只读查询 |
| `mcp__drpanda__cls_*` / `gitlab_*` | 日志与代码只读查询 |
| `mcp__drpanda__kafka_*` / `rabbit_*` | 消息队列与堆积检查 |
| `mcp__drpanda__nacos_*` / `jenkins_*` | 配置与 CI 信息 |
| `drpanda_mcp_doctor` | 检查配置、探针、已注册工具并给出下一步 |

## 排障

| 现象 | 处理 |
| --- | --- |
| 刚重启/首次调用找不到 `mcp__drpanda__*` 工具 | DrPanda 暂不可达时 bridge 会进入后台重连（初始连接失败后默认约 0.5s 起退避）。调 `drpanda_mcp_doctor` 看是“直连探针可达但工具未注册”还是配置错误；等待重连后重试。若持续缺失，检查 DrPanda 是否已启动、URL 是否从 DSH 宿主可达。 |
| `401 unauthorized` | 在 DrPanda **我的 → MCP 访问** 重新生成 Token，更新到插件页并保存。 |
| `503 not_installed` | DrPanda 还没完成首次安装向导，先打开控制台完成安装。 |
| `unreachable` | 检查 DrPanda 进程、端口/防火墙、跨机地址与 HTTPS 配置。 |
| 直连探针正常但工具数为 0 | 可能仍在重连；看 `drpanda_mcp_doctor` 提示和 DSH 宿主日志中的 `mcp-client(drpanda)`。工具注册表读取失败时 doctor 会明确报错，不再误报 none。 |

## 高级 / CI（环境变量）

无 UI 场景可用；UI 已存值优先于环境变量：

| 变量 | 默认 | 含义 |
| --- | --- | --- |
| `DR_PANDA_MCP_URL` | `http://127.0.0.1:8111/mcp` | MCP 端点 |
| `DR_PANDA_MCP_TOKEN` | _(空)_ | Bearer Token |
| `DR_PANDA_MCP_SERVER` | `drpanda` | 工具命名空间 |

在插件页清除已存 Token 后，才会重新回退到环境变量。

## 开发

```bash
npm test
npm run check
```

## 许可

MIT
