# SSEGlass · 大模型流式响应调试器

按事件回放 LLM 输出，检查断流、事件缺失和工具参数拼接失败。支持本地浏览器、命令行和可携带的 HTML 回放。工具调用只展示，不执行。

**[中文演示](https://huaflower2004.github.io/sseglass/?lang=zh)** · [下载](https://github.com/HuaFlower2004/sseglass/releases/latest) · [English](README.md) · [中文调试器](docs/index.html?lang=zh) · [断流样例](examples/interrupted.jsonl)

**[安装 Codex](https://huaflower2004.github.io/sseglass/?lang=zh&install=codex)** · **[安装 Claude Code](https://huaflower2004.github.io/sseglass/?lang=zh&install=claude)** · [Plugin ZIP](https://github.com/HuaFlower2004/sseglass/releases/download/v0.3.1/sseglass-plugin-0.3.1.zip) · [隐私](PRIVACY.md) · [视频与可复现实例](https://huaflower2004.github.io/sseglass/walkthrough/)

![流式响应调试界面](docs/tour.gif)

### 添加到编程助手

每个仓库单独提供一个自建市场。需要支持插件命令的客户端、Git 和 Node.js 20+。安装前请核对来源。**仅运行所用客户端对应的两条命令。** 安装会让客户端按需启动本机只读 MCP 服务，无需额外运行 npm install。

#### Codex CLI

```sh
codex plugin marketplace add https://github.com/HuaFlower2004/sseglass.git
codex plugin add sseglass@odk-sseglass
```

#### Claude Code

```sh
claude plugin marketplace add https://github.com/HuaFlower2004/sseglass.git
claude plugin install sseglass@odk-sseglass
```

打开新会话试试以下请求。

```text
Codex   $sseglass:inspect-stream 找出流式响应中第一个异常事件，检查工具参数是否完整。
Claude  /sseglass:inspect-stream 找出流式响应中第一个异常事件，检查工具参数是否完整。
```

检查已脱敏的响应流或对比两份录制。流中的工具调用只作为数据分析。 可用工具为 `inspect_stream` · `compare_streams`。

[安装、离线使用与卸载说明](PLUGIN.md) · [界面与插件更新](CHANGELOG.md)

按 `Ctrl+K` 或 `⌘K` 搜索操作。新增拖放、事件类型筛选、键盘逐帧导航和工具参数着色。 可切换深浅主题。已安装的助手可能将工具参数与结果传给自身服务，请先移除敏感数据。

## 在本机复现限流与断流

```sh
node cli.js serve examples/branches.jsonl --port 48480 --speed 2 --fail-first 1 --stall-at 4 --stall-ms 1500 --cut-after 6
```

使用本地测试客户端向 `http://127.0.0.1:48480/stream` 发起 GET 或 POST 请求。也可用 `/v1/responses`、`/v1/chat/completions` 或 `/v1/messages`。协议由录制内容决定，URL 不会转换协议。第一次请求返回模拟 429，下一次在事件 4 前暂停 1.5 秒，并在发出事件 6 后结束响应体。这模拟提前结束，不会重置 TCP 连接。

服务仅监听回环地址，不转发请求，忽略输入正文，拒绝浏览器跨域请求。但本机其他程序仍然可以读取录制文件。仅用于非敏感测试样例，按 Ctrl+C 停止。

## 对比两份录制

在网页固定基准，再打开另一份录制，检查文本、事件顺序、延迟和工具参数的变化。可以筛选事件类型，跳转到最长停顿和下一个异常。

```sh
node cli.js examples/interrupted.jsonl --baseline examples/branches.jsonl --same-tools --max-first-ms 500 --max-gap-ms 900 --strict --json
```

此示例返回 2。设置延迟阈值后，缺少时间戳也会导致检查失败。文本按输出通道顺序比较，工具参数解析为对象后比较，忽略键排列顺序。默认诊断不导出回答、工具名和参数。

字节解析使用持续的 UTF-8 解码器，可以处理被切开的多字节字符。建立一次索引后，最多保留 17 份回放快照，随机跳转时最多重新处理一个快照区间内的事件。

**开发者入口**　[TypeScript 用例](scripts/api-example.mts) · [版本说明](CHANGELOG.md)。在源码目录运行 `npm test` 验证核心功能。运行 `npm ci --ignore-scripts` 安装锁定的开发工具，再用 `npm run test:types` 和 `npm run test:browser` 检查类型与离线交互。后者需要 Chrome。

[界面截图](docs/inspector.png)

## 先体验一次断流

双击 `docs/index.html`，选择“示例 · 中途断流”。点击问题行可查看对应事件。上传本地文件或粘贴原始响应后，可拖动进度条观察参数如何拼接。网页不发送网络请求。

在项目根目录用 Node.js 20 或以上版本运行。

```sh
node cli.js --demo
node cli.js examples/messages.sse --json
node cli.js examples/interrupted.jsonl --strict
node cli.js examples/branches.jsonl --html replay.html --include-content
```

使用 `--strict` 时发现异常返回 2，输入错误返回 1，正常分析返回 0。默认 JSON 诊断报告省略回答、工具名和参数。**原始录制、完整 JSON 和 HTML 回放保留输入内容**，分享前请检查。

## 管道录制

把输出原始 SSE 的程序通过管道接到 `node cli.js capture`，每个事件会写成一行 JSON。以下是 PowerShell 7 下的文件示范。

```powershell
Get-Content -Raw examples/chat.sse | node cli.js capture | Set-Content -Encoding utf8 capture.jsonl
node cli.js capture.jsonl --json --strict
```

要观测实时延迟，请接入实际响应流。回放文件只能测到程序读取文件的速度。首段文本时间从录制进程开始计时，不能当作服务端推理延迟。

## 支持范围

- 接受多行 SSE、注释、BOM、不同换行符、逐行 JSON 对象或 `{"at_ms": 230, "data": {...}}`。每次分析一个响应，最多 8 MB、20,000 个事件。
- 按 Chat Completions 的候选索引和工具索引、Responses 的输出索引、Claude 的内容块重组文本与工具参数。可定位错误事件、缺失结束标记、提前停止、序号跳跃和快照冲突。
- 普通 SSE 缺少时间戳时，时间栏显示空缺。播放时会压缩长等待，超过 500 个事件时跳帧显示，分析仍覆盖所有事件。
- 主要面向常见文本和函数调用。不能完整校验多媒体、混合响应、所有服务商扩展或工具业务语义。JSON 语法通过不代表参数符合工具约束。

协议参考 [SSE 标准](https://html.spec.whatwg.org/multipage/server-sent-events.html)、[OpenAI 流式响应](https://developers.openai.com/api/docs/guides/streaming-responses)、[Claude 流式响应](https://platform.claude.com/docs/en/build-with-claude/streaming)。

运行 `npm test` 验证命令行和解析器，`npm run build` 生成离线网页。[贡献说明](CONTRIBUTING.md) · [MIT 许可证](LICENSE)
