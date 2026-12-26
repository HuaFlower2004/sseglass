# SSEGlass release notes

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
