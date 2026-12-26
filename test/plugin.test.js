import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const { name, version } = read('package.json');
const root = resolve('plugins', name);
const product = read('agent/product.json');
const cases = read('test/mcp-inputs.json');
const target = (...paths) => join(root, ...paths);
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'odk plugin test '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function rpc(messages, t) {
  const cwd = workspace(t);
  const input =
    messages.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join('\n') + '\n';
  const result = spawnSync(process.execPath, [target('agent', 'server.mjs')], {
    input,
    cwd,
    encoding: 'utf8',
    timeout: 20000,
    windowsHide: true,
    env: { ...process.env, QUOTACHIME_HOME: join(cwd, 'quota') },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return result.stdout
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x));
}
const call = (method, id, params = {}) => ({ jsonrpc: '2.0', method, id, params });
const init = call('initialize', 1, {
  protocolVersion: '2025-06-18',
  clientInfo: { name: 'test', version: '1' },
  capabilities: {},
});

test('Codex and Claude Code marketplace entries install one self-contained artifact', () => {
  const codex = read('.agents/plugins/marketplace.json'),
    claude = read('.claude-plugin/marketplace.json');
  assert.equal(codex.name, 'odk-' + name);
  assert.equal(codex.name, claude.name);
  assert.equal(codex.plugins.length, 1);
  assert.equal(claude.plugins.length, 1);
  assert.equal(resolve(codex.plugins[0].source.path), root);
  assert.equal(resolve(claude.plugins[0].source), root);
  for (const manifest of [
    'plugin.json',
    '.codex-plugin/plugin.json',
    '.claude-plugin/plugin.json',
  ]) {
    const meta = read(target(manifest));
    assert.equal(meta.name, name);
    assert.equal(meta.version, version);
  }
  assert.ok(existsSync(target('assets', 'icon.png')));
  assert.ok(existsSync(target('skills', product.skill, 'SKILL.md')));
  assert.ok(!existsSync(target('.git')));
  const m = read(target('mcp.json')).mcpServers[name + '-tools'];
  assert.equal(m.command, 'node');
  assert.equal(m.cwd, './');
  assert.equal(resolve(root, m.args[0]), target('agent', 'server.mjs'));
  const claudeMcp = read(target('.claude-plugin', 'plugin.json')).mcpServers[name + '-tools'];
  assert.equal(claudeMcp.args[0], '${CLAUDE_PLUGIN_ROOT}/agent/server.mjs');
  execFileSync(process.execPath, ['scripts/sync-plugin.mjs', '--check']);
});
test('host handshake, resources and tool inventory', (t) => {
  const answer = rpc(
    [
      init,
      call('notifications/initialized'),
      call('ping', 2),
      call('tools/list', 3),
      call('resources/list', 4),
      call('resources/read', 5, { uri: 'opendevkit://' + name + '/guide' }),
      call('resources/read', 6, { uri: 'file:///outside' }),
    ],
    t,
  );
  assert.equal(answer.length, 6);
  assert.equal(answer[0].result.protocolVersion, '2025-06-18');
  assert.deepEqual(answer[0].result.serverInfo.name, name);
  const tools = answer[2].result.tools;
  assert.deepEqual(tools.map((x) => x.name).sort(), cases.map((row) => row[0]).sort());
  assert.ok(
    tools.every((x) => x.annotations.readOnlyHint && x.inputSchema.additionalProperties === false),
  );
  assert.equal(answer[3].result.resources.length, 2);
  assert.ok(answer[4].result.contents[0].text.includes(product.title));
  assert.ok(answer[5].error);
});
test('all shipped MCP operations run from an arbitrary directory', (t) => {
  const fixture = workspace(t);
  if (name === 'git-sidecheck') {
    const git = (...args) => execFileSync('git', ['-C', fixture, ...args], { windowsHide: true });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Example');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'core.hooksPath', join(fixture, 'disabled'));
    git('config', 'commit.gpgsign', 'false');
    git('config', 'core.autocrlf', 'false');
    writeFileSync(join(fixture, 'file.txt'), 'first\n');
    git('add', 'file.txt');
    git('commit', '-qm', 'root');
    writeFileSync(join(fixture, 'file.txt'), 'second\n');
    git('add', 'file.txt');
  }
  const requests = cases.map(([tool, args], i) =>
    call('tools/call', i + 2, {
      name: tool,
      arguments: args.repository === '$FIXTURE' ? { ...args, repository: fixture } : args,
    }),
  );
  const replies = rpc([init, ...requests], t).slice(1);
  assert.equal(replies.length, requests.length);
  for (const [i, [tool, , key, value]] of cases.entries()) {
    const r = replies[i].result;
    assert.equal(r.isError, false, tool);
    assert.deepEqual(r.structuredContent, JSON.parse(r.content[0].text));
    assert.equal(r.structuredContent[key], value, tool);
  }
  const cli = spawnSync(process.execPath, [target('cli.js'), '--demo'], {
    cwd: fixture,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  });
  assert.equal(cli.status, 0, cli.stderr);
});
test('malformed data, oversized lines and unexpected arguments are handled without echoing input', (t) => {
  const replies = rpc(
    [
      '{private-text',
      init,
      call('tools/call', 2, { name: cases[0][0], arguments: { unexpected: 'private-text' } }),
      call('tools/call', 3, { name: 'unknown' }),
      'x'.repeat(2097153),
      call('ping', 4),
    ],
    t,
  );
  assert.equal(replies[0].error.code, -32700);
  assert.equal(replies[2].result.isError, true);
  assert.equal(replies[3].error.code, -32602);
  assert.equal(replies[4].error.code, -32600);
  assert.deepEqual(replies.at(-1).result, {});
  assert.ok(!JSON.stringify(replies).includes('private-text'));
});
