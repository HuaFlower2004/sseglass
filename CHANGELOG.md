# SSEGlass release notes

## 0.3.1

Run `node scripts/walkthrough.mjs` in a checkout to replay five local MCP calls and three unsupported-operation checks on synthetic data. [Watch and inspect the examples](https://huaflower2004.github.io/sseglass/walkthrough/). This release adds clearer installation fallback guidance, support and software terms links, and local data retention details. The server exposes the same tools as 0.3.0.

新增可离线复现的 MCP 示例、操作边界检查和带字幕的视频，补齐支持入口、使用许可、数据保留说明与独立技能安装指引。

## 0.3.0

Install the plugin from this repository in Codex or Claude Code. The package includes a dedicated skill, 2 read-only local MCP tools and a CLI fallback. [Installation guide](PLUGIN.md)

Drop a file onto the page. Filter event categories, move with the arrow keys and inspect syntax-highlighted tool arguments. Switch color schemes, search commands with Ctrl+K or ⌘K, and copy the installation steps from the interface.

### 中文更新

新增双客户端独立插件市场、只读 MCP 工具、安装面板、深浅主题和快捷操作。新增拖放、事件类型筛选、键盘逐帧导航和工具参数着色。

## 0.2.0

Compare captures, jump to the longest gap, validate tool-call drift and reproduce failures with a local streaming fixture server.

Streaming UTF-8 framing handles arbitrary chunk boundaries. Playback uses bounded checkpoints. Added local rate-limit, stall and truncation scenarios plus explicit latency and tool drift gates. Captures remain data and no tool call is executed.

### Simulate an interrupted stream

```sh
node cli.js serve examples/branches.jsonl --cut-after 6
```

Use synthetic or sanitized fixtures. The mock serves the selected response on loopback to local clients. HTML replays and full-content JSON may include sensitive model output.

The Node.js 20+ CLI and browser app have no runtime packages. Type declarations and an [executable TypeScript example](scripts/api-example.mts) cover the public surface. CI runs unit and integration tests on Windows and Linux and checks the generated page in headless Chrome.

### 中文更新

新增回放索引、字节流解码、双流基准对比、本机限流与断流模拟，以及首段延迟和工具参数变化检查。

[中文文档](README.zh-CN.md) · [English](README.md)
