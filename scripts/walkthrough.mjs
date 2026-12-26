// Reproduce this plugin's public examples without a model, API key or account.
import { readFileSync, mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => JSON.parse(readFileSync(resolve(root, file), 'utf8'));
const { name, version } = read('package.json');
const scripts = read('examples/walkthrough.json');
const where = process.argv.indexOf('--plugin');
const folder = where > 0 ? resolve(process.argv[where + 1]) : join(root, 'plugins', name);
assert.equal(read(join(folder, 'plugin.json')).name, name);
const parent = realpathSync(tmpdir());
const sandbox = mkdtempSync(join(parent, name + '-walkthrough-'));
const env = {
  ...process.env,
  QUOTACHIME_HOME: join(sandbox, 'profiles'),
  GIT_TERMINAL_PROMPT: '0',
};
for (const key of Object.keys(env))
  if (
    /^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR|CONFIG_.+|ALTERNATE_OBJECT_DIRECTORIES)$/.test(
      key,
    )
  )
    delete env[key];
env.GIT_CONFIG_NOSYSTEM = '1';
env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';

function run() {
  const rpc = (id, method, params) => ({ jsonrpc: '2.0', id, method, params });
  const steps = [
    rpc(1, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'local-walkthrough', version: '1.0.0' },
    }),
    rpc(undefined, 'notifications/initialized', {}),
    rpc(2, 'tools/list', {}),
    ...scripts.checks.map(({ tool, args }, i) =>
      rpc(10 + i, 'tools/call', {
        name: tool,
        arguments: args.repository === '{{FIXTURE}}' ? { ...args, repository: sandbox } : args,
      }),
    ),
    ...scripts.boundaries.map(({ probe }, i) =>
      rpc(20 + i, 'tools/call', { name: probe, arguments: {} }),
    ),
  ];
  const data = read(join(folder, 'mcp.json')).mcpServers[name + '-tools'];
  assert.equal(data.type, 'stdio');
  assert.equal(data.command, 'node');
  assert.deepEqual(data.args, [
    data.args[0].startsWith('${PLUGIN_ROOT}')
      ? '${PLUGIN_ROOT}/agent/server.mjs'
      : './agent/server.mjs',
  ]);
  const server = resolve(folder, data.args[0].replace('${PLUGIN_ROOT}', '.'));
  const ret = spawnSync(process.execPath, [server], {
    cwd: folder,
    env,
    windowsHide: true,
    timeout: 90000,
    maxBuffer: 4 * 1024 * 1024,
    encoding: 'utf8',
    input: steps.map((v) => JSON.stringify(v) + '\n').join(''),
  });
  assert.equal(ret.status, 0, ret.stderr || String(ret.error));
  const responses = ret.stdout
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  const response = (id) => responses.find((row) => row.id === id);
  assert.equal(responses.length, steps.length - 1);
  assert.equal(response(1).result.serverInfo.version, version);
  const tools = response(2).result.tools;
  assert.deepEqual(
    tools.map((x) => x.name).sort(),
    [...new Set(scripts.checks.map((x) => x.tool))].sort(),
  );
  const outputs = scripts.checks.map(({ check, tool }, i) => {
    const result = response(10 + i).result;
    assert.equal(result.isError, false, tool + ' ' + result.content[0].text.slice(0, 120));
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    const value = result.structuredContent;
    // Assertions compare observable response properties, not a model's wording.

    const issues = value.issues?.map((issue) => issue.code);
    const ok = {
      end: () => value.count === 2 && value.terminal && value.elapsedMs === null,
      missing: () =>
        !value.terminal && value.characters === 2 && issues.includes('missing-terminal'),
      cut: () =>
        !value.tools[0].valid &&
        issues.includes('invalid-tool-json') &&
        issues.includes('missing-terminal'),
      timed: () =>
        value.terminal && value.firstTextMs === 800 && value.gates.includes('first-text-exceeded'),
      pair: () =>
        value.textEqual &&
        value.before.terminal &&
        !value.after.terminal &&
        value.newIssues.includes('missing-terminal'),
    };
    assert.ok(ok[check](), check);
    return value;
  });
  // Unsupported tool probes test server boundaries, not model routing or refusal.
  const unsupported = scripts.boundaries.map(({ probe }, i) => {
    assert.ok(!tools.some((t) => t.name === probe));
    const error = response(20 + i).error;
    assert.equal(error.code, -32602);
    return { probe, code: error.code, message: error.message };
  });
  const details = JSON.stringify({ name, version, outputs, unsupported }, null, 2);
  assert.ok(!details.includes(JSON.stringify(sandbox).slice(1, -1)));
  if (process.argv.includes('--json')) console.log(details);
  else {
    console.log(name, version, '| Offline MCP walkthrough');
    scripts.checks.forEach((entry, i) =>
      console.log('PASS', i + 1, entry.tool, '|', entry.description),
    );
    unsupported.forEach(({ probe, code }) => console.log('UNSUPPORTED', probe, code));
  }
}
let keep = false;
try {
  if (!keep) run();
} finally {
  if (!keep && dirname(realpathSync(sandbox)) === parent)
    rmSync(sandbox, { recursive: true, force: true });
}
