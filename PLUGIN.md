# SSEGlass plugin

[Codex setup](https://huaflower2004.github.io/sseglass/?install=codex) · [Claude Code setup](https://huaflower2004.github.io/sseglass/?install=claude) · [中文安装说明](https://huaflower2004.github.io/sseglass/?lang=zh&install=codex) · [Privacy](PRIVACY.md)

The GitHub repository is its own marketplace. Adding it registers the source for this plugin. It does not install other tools in the collection. This is a self-hosted community distribution. Listings in the vendors' public directories require separate submission and review.

## Prerequisites

- Install Git, Node.js 20 or newer and a plugin-enabled client. Check `node --version` and `git --version` in your terminal. Use `codex plugin --help` or `claude plugin --help` to confirm that your client provides the commands below. Older clients may need an update.
- Use a trusted workspace and review the [server](agent/server.mjs), [tool implementations](agent/tools.mjs) and [skill](skills/inspect-stream/SKILL.md). No lifecycle hooks, scheduled jobs or token helpers are installed.
- A local Node process serves `inspect_stream` · `compare_streams`. It runs over standard input and output. It also exposes a static HTML workspace and a short guide as read-only resources. The app has no runtime packages. No source compilation is needed.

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

Recent Claude Code versions also support the single command below in a chat.

```text
/plugin install sseglass --marketplace HuaFlower2004/sseglass
```

## Verify or update

Open a new session after installation. Check the command picker for `sseglass:inspect-stream`. Try asking “Find the first broken event in this stream and explain the evidence.” The installer recognizes the skill and the server named `sseglass-tools`. The MCP process bounds incoming messages to 2 MiB and individual tool results to 192 KiB. Use the local CLI on larger inputs.

```sh
codex plugin list --marketplace odk-sseglass
claude plugin details sseglass@odk-sseglass
```

To refresh an existing source, use `codex plugin marketplace upgrade odk-sseglass` or `claude plugin marketplace update odk-sseglass`. For Claude Code, run `claude plugin update sseglass@odk-sseglass` and start a new session. Verify the installed version before use.

## Install from a downloaded marketplace

Download [sseglass-plugin-0.3.1.zip](https://github.com/HuaFlower2004/sseglass/releases/download/v0.3.1/sseglass-plugin-0.3.1.zip). Verify the release SHA-256 manifest and unzip it. Keep the two hidden marketplace directories and the complete plugins directory intact. From the folder containing the extracted directory, use either command pair below.

```sh
codex plugin marketplace add ./sseglass-plugin
codex plugin add sseglass@odk-sseglass
```

```sh
claude plugin marketplace add ./sseglass-plugin
claude plugin install sseglass@odk-sseglass
```

The extracted directory must remain available for local marketplace updates. Do not register both the Git and extracted versions with the same client at once. For a temporary Claude Code launch you can point `--plugin-dir` at `./sseglass-plugin/plugins/sseglass`.

## Remove the plugin

```sh
codex plugin remove sseglass@odk-sseglass
codex plugin marketplace remove odk-sseglass
```

```sh
claude plugin uninstall sseglass@odk-sseglass
claude plugin marketplace remove odk-sseglass
```

Removing an installation leaves files you exported on disk. The host's trust prompts and organization policies still apply. If a server is unavailable, first verify Node is on the host's PATH and restart the client. Avoid sharing credentials, logs containing prompts or account data in an issue.

## Build and audit

Edit `src/`, `skills/` and `agent/` in the repository root. Run `npm run build` followed by `npm run plugin:check` and `npm test`. `plugins/sseglass` is a generated, allowlisted copy. Never edit it directly. Use `claude plugin validate plugins/sseglass --strict --profile directory` for the directory checks exposed by Claude Code. A successful local check does not confer directory approval.

[OpenAI plugin packaging](https://developers.openai.com/plugins/build/plugins) · [Claude Code marketplaces](https://code.claude.com/docs/en/plugins/create-marketplace) · [MCP tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)

## 中文速查

安装前确认已安装 Git、Node.js 20 以上版本及支持插件命令的客户端。上方每组命令只需选择所用客户端执行。在线方式从当前 GitHub 仓库添加独立市场。离线方式解压插件包后，在包含 `sseglass-plugin` 文件夹的目录运行本地安装命令，保留隐藏目录。重新打开会话即可选择 `sseglass:inspect-stream`。只使用一种市场来源。安装后客户端可启动本机只读服务，组织策略与工作区信任检查仍生效。

检查已脱敏的响应流或对比两份录制。流中的工具调用只作为数据分析。 这是开发者维护的独立市场，官方公共目录需平台另行审核。
