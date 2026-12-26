# SSEGlass privacy information

HuaFlower2004 maintains this MIT-licensed developer tool. This notice covers the local plugin, its optional standalone CLI and the browser demo. Last updated 26 December 2026.

## What runs on your device

Enabling the plugin lets the host start a local Node.js server over standard input and output. It has no HTTP listener, analytics, automatic startup hook or remote model client. The MCP server does not open personal data files at startup.

Captured events may contain private prompts, responses, tool inputs and identifiers. Local parsing uses the capture to compute structure, counts, issues and timing. Diagnostic summaries omit the raw conversation and argument values. Event timing and sizes can still be sensitive.

## Who can receive the data

The MCP server does not send inputs or results to the maintainer. Your assistant can send tool arguments, results and chat history to its service according to your client and workspace settings. Use the standalone CLI with local files for sensitive material and omit credentials from inputs.

MCP analysis never connects to an upstream model or runs captured calls. The optional CLI replay server serves your supplied events to local clients only when explicitly started.

The hosted pages and downloads use GitHub. GitHub may process network identifiers and request logs under its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The static demo processes example data in the browser. Opening a support issue shares what you post publicly.

## Retention and control

The MCP tools keep no persistent query log. Request data is processed in memory and is released when the process ends. Host conversation history, local client logs and third-party services follow their own retention settings. The browser may store your theme until you clear site data.

A full replay can include original response data. Delete saved captures and exported HTML where you chose to write them, and stop any separately started local replay server.

Disable or uninstall the plugin through the host to remove its tools. Uninstalling does not delete files you saved separately. For privacy questions, use [project support](https://github.com/HuaFlower2004/sseglass/issues) without sharing private details. Reproduce errors with fictional events. Remove HTTP headers, tokens, request IDs, tool values and real conversations.
