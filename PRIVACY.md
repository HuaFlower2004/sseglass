# SSEGlass data handling

The plugin runs a local Node.js process using standard input and output. The server has no HTTP listener, startup hook, scheduled job, analytics or remote model client. The installed client can start the server when the plugin is enabled. Starting it does not process any user files.

Tools parse supplied streams in memory. Diagnostic summaries omit raw text, names and argument values. Timing and size metadata may remain sensitive. Full HTML replays include the response data. The optional CLI mock server serves supplied events to local clients only when started separately.

Your assistant may send tool arguments and results to its own service. Keep sensitive content on your device by using the standalone CLI with local files when necessary. The static demo runs in your browser. GitHub may log requests for hosted pages and downloads. The plugin sets no global preferences.

Uninstall through the host to remove the plugin. Removing the plugin leaves files you exported, optional local profiles and CLI checkpoints in place. For questions, open an issue with synthetic data at [the project repository](https://github.com/HuaFlower2004/sseglass/issues).
