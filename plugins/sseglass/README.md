# SSEGlass for Codex and Claude Code

Reconstruct a captured SSE or JSONL model response, check fragmented tool arguments and compare two streams. Diagnostic output identifies invalid tool JSON, missing terminal events and measured timing gaps. Supply timestamps for latency analysis. The inspector reads supplied data and never executes recorded calls or connects to the recorded endpoint.

Paste a synthetic capture without headers. Compare a baseline with a candidate to see whether equal text masks a change in final status. Recorded calls are never run.

The plugin provides a skill, local MCP tools and a bundled CLI. Node.js 20 or newer must be available on PATH. There is no package installation step, no background hook and no account sign-in at startup.

Try asking “Find the first broken event in this stream and explain the evidence.” in an enabled session. For Claude Code, use `/sseglass:inspect-stream`. In Codex, select the plugin skill from the skills menu.

Inspect a [recorded walkthrough](https://huaflower2004.github.io/sseglass/walkthrough/) or open the static demo to try a synthetic example.

The tools work locally. Your host may send arguments and results to its service. Remove sensitive data before sharing inputs. [Support](https://huaflower2004.github.io/sseglass/support/) · [Software terms](https://huaflower2004.github.io/sseglass/terms/)

[Source and full documentation](https://github.com/HuaFlower2004/sseglass) · [Offline studio](docs/index.html) · [Privacy](PRIVACY.md)

```text
/plugin install sseglass --marketplace HuaFlower2004/sseglass
```
