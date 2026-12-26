# SSEGlass

**Debug an LLM stream one event at a time.** Reconstruct text and fragmented tool arguments, inspect a dropped response and export a minimal diagnostic summary. Tools never execute.

**[Live demo](https://huaflower2004.github.io/sseglass/)** · [Download](https://github.com/HuaFlower2004/sseglass/releases/latest) · [简体中文](README.zh-CN.md) · [Local inspector](docs/index.html) · [Interrupted capture](examples/interrupted.jsonl)

**[Install for Codex](https://huaflower2004.github.io/sseglass/?lang=en&install=codex)** · **[Install for Claude Code](https://huaflower2004.github.io/sseglass/?lang=en&install=claude)** · [Plugin ZIP](https://github.com/HuaFlower2004/sseglass/releases/download/v0.3.1/sseglass-plugin-0.3.1.zip) · [Privacy](PRIVACY.md) · [Walkthrough and reproducible cases](https://huaflower2004.github.io/sseglass/walkthrough/)

![A recorded Responses stream reconstructed in SSEGlass](docs/tour.gif)

### Use with a coding assistant

This repository is an independent marketplace for one plugin. Use a plugin-enabled client with Git and Node.js 20+ on PATH. Review the source, then run only the two commands for your client. The host may start the bundled read-only MCP process. No extra npm install is needed.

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

Start a new chat and try the matching command.

```text
Codex   $sseglass:inspect-stream Find the first broken event in this stream and explain the evidence.
Claude  /sseglass:inspect-stream Find the first broken event in this stream and explain the evidence.
```

Inspect a redacted event stream or compare two captures. The plugin never executes the tool calls it sees. Available tools include `inspect_stream` · `compare_streams`.

[Setup, offline install and removal](PLUGIN.md) · [Release notes](CHANGELOG.md)

Press `Ctrl+K` or `⌘K` for quick actions. Drop a file onto the page. Filter event categories, move with the arrow keys and inspect syntax-highlighted tool arguments. Light and dark themes are available. The host may send tool arguments and replies to its service. Remove sensitive data first.

## Reproduce a client failure locally

```sh
node cli.js serve examples/branches.jsonl --port 48480 --speed 2 --fail-first 1 --stall-at 4 --stall-ms 1500 --cut-after 6
```

Send GET or POST requests to `http://127.0.0.1:48480/stream` from a local test client. Aliases include `/v1/responses`, `/v1/chat/completions` and `/v1/messages`. The server always returns the capture's protocol. It never changes the payload to fit the URL. The first request receives a synthetic 429, the next response stalls before event 4 and ends after event 6. The response body ends early without a TCP reset.

Only serve non-sensitive fixtures. The mock ignores incoming bodies, rejects foreign browser origins and listens on loopback. Other local programs can still read the fixture. It is not an authenticated production endpoint. Stop with Ctrl+C.

## Compare two captures

Pin the current stream in the inspector, then open a second one. Compare output text, event type order, timing and tool arguments. Filter the timeline by event type or jump to the next issue.

```sh
node cli.js examples/interrupted.jsonl --baseline examples/branches.jsonl --same-tools --max-first-ms 500 --max-gap-ms 900 --strict --json
```

This example exits 2. An explicit latency check also fails if timestamps are unavailable. Equality compares reconstructed channels in order and decoded argument objects without key-order sensitivity. Provider-specific trace IDs are excluded. JSON diagnostics omit names, arguments and response text.

Byte framing uses a streaming UTF-8 decoder across chunk boundaries. The replay index retains at most 17 checkpoints. Once the initial pass is complete, each random seek replays at most one checkpoint interval before constructing the visible frame.

**For integrators** — [Typed API example](scripts/api-example.mts) · [Release notes](CHANGELOG.md). Core tests use `npm test`. In a source checkout, run `npm ci --ignore-scripts` to install pinned development tools. Run `npm run test:types` and `npm run test:browser` to check the public types and offline UI. Browser tests require Chrome.

[Still image](docs/inspector.png)

## Try a broken stream

Open `docs/index.html` in a modern browser. Select **Demo · Interrupted**. Click an issue to inspect the associated event. Load your own SSE or JSONL file to step through the partial response. The standalone inspector makes no network requests.

From a checkout with Node.js 20+, run these commands.

```sh
node cli.js --demo
node cli.js examples/messages.sse --json
node cli.js examples/interrupted.jsonl --strict
node cli.js examples/branches.jsonl --html replay.html --include-content
```

`--strict` returns 2 when an issue is found. Bad input returns 1. Normal analysis returns 0. By default, summaries omit the response text, tool names and arguments. **Captures, full JSON output and HTML replays contain original data.** Review before sharing.

## Capture from a pipe

Pipe a program emitting raw SSE on stdout through `node cli.js capture`. The recorder writes one JSON row per event. This example uses a saved fixture in a POSIX shell.

```sh
node cli.js capture < examples/chat.sse > capture.jsonl
node cli.js capture.jsonl --json --strict
```

In PowerShell 7, try `Get-Content -Raw examples/chat.sse | node cli.js capture | Set-Content -Encoding utf8 capture.jsonl`. To measure live timing, pipe an actual streaming source into the recorder. A file replay only measures how quickly the recorder read the file.

## How it works

- Parse SSE data fields, multiline payloads, comments, BOM and LF, CRLF or CR separators. Also accept a JSON object per line or `{"at_ms": 230, "data": {...}}`. One response per capture, up to 8 MB and 20,000 events.
- Group Chat Completions by choice and call index. Match Responses output indices and text parts. Reassemble Claude content blocks and partial JSON. Surface malformed events, missing terminals, early stops, sequence gaps and mismatched snapshots.
- First text time is measured from recorder start when timestamps are available. Gaps report the spacing between recorded events. Playback bounds long pauses and skips visual steps above 500 events. Diagnostics still scan every event.
- This is a best-effort inspector of common text and function-call streams. It does not validate every provider event type, tool schema, multimedia block, or interleaved response. Syntactically valid tool JSON may still be semantically wrong.

Protocol references include the [SSE standard](https://html.spec.whatwg.org/multipage/server-sent-events.html), [OpenAI streaming guide](https://developers.openai.com/api/docs/guides/streaming-responses) and [Claude streaming guide](https://platform.claude.com/docs/en/build-with-claude/streaming).

Run `npm test` and `npm run build` to verify the CLI and regenerate the browser inspector. [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
