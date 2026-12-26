# SSEGlass for Codex and Claude Code

Replay LLM event streams, reconstruct fragmented tool calls and catch truncated responses in a local inspector.

The plugin provides a skill, local MCP tools and a bundled CLI. Node.js 20 or newer must be available on PATH. There is no package installation step, no background hook and no account sign-in at startup.

Try asking “Find the first broken event in this stream and explain the evidence.” in an enabled session. For Claude Code, use `/sseglass:inspect-stream`. In Codex, select the plugin skill from the skills menu.

Run `node cli.js --demo` inside this folder to see a synthetic result.

[Source and full documentation](https://github.com/HuaFlower2004/sseglass) · [Offline studio](docs/index.html) · [Privacy](PRIVACY.md)

```text
/plugin install sseglass --marketplace HuaFlower2004/sseglass
```
