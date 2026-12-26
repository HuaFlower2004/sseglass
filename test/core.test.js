import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseCapture, reconstruct, summary, eventBlock, examples } from '../src/core.js';
const replay = (s) => reconstruct(parseCapture(s));
const jsonl = (items) => items.map((m) => JSON.stringify(m)).join('\n');
const cli = (args, input) =>
  spawnSync(process.execPath, ['cli.js', ...args], { input, encoding: 'utf8' });
test('SSE framing respects BOM, comments, multiline data, CRLF and CR', () => {
  const source =
    '\uFEFF: keepalive\r\nevent: message_start\r\ndata: {"type":\r\ndata: "message_start"}\r\n\r\ndata: {"type":"message_stop"}\r\r';
  const parsed = parseCapture(source);
  assert.equal(parsed.events.length, 2);
  assert.equal(parsed.events[0].line, 1);
  assert.equal(reconstruct(parsed).status, 'complete');
  assert.deepEqual(eventBlock(['id: k', 'event: x', 'data:  hello', 'data: z']), {
    event: 'x',
    id: 'k',
    data: ' hello\nz',
  });
});
test('Responses text and function argument fragments agree with done snapshot', () => {
  const capture = parseCapture(examples['branches.jsonl']);
  const result = reconstruct(capture);
  assert.equal(result.status, 'complete');
  assert.equal(result.firstTextMs, 230);
  assert.equal(result.largestGapMs, 315);
  assert.deepEqual(result.calls[0].arguments, { base: 'main', head: 'feat/cli' });
  assert.equal(reconstruct(capture, 6).calls[0].valid, false);
  assert.equal(reconstruct(capture, 6).issues.length, 0);
  assert.equal(reconstruct(capture, 1).outputs.length, 0);
});
test('Claude Messages partial JSON, plain text and timing absence', () => {
  const result = replay(examples['messages.sse']);
  assert.equal(result.calls[0].arguments.file, 'index.ts');
  assert.equal(result.outputs[0].text, 'Reading the file.');
  assert.equal(result.firstTextMs, null);
  assert.equal(result.status, 'complete');
});
test('interleaved parallel calls and choices use separate buffers', () => {
  const call = (index, name, args) => ({ index, function: { name, arguments: args } });
  const parts = [
    {
      choices: [
        { index: 0, delta: { tool_calls: [call(1, 'b', '{"b":'), call(0, 'a', '{"a":')] } },
        { index: 1, delta: { content: '中文' } },
      ],
    },
    {
      choices: [
        {
          index: 0,
          delta: { tool_calls: [call(0, null, '1}'), call(1, null, '2}')] },
          finish_reason: 'tool_calls',
        },
      ],
    },
  ];
  const result = replay(jsonl(parts) + '\n[DONE]');
  assert.equal(result.outputs[0].index, 1);
  assert.equal(result.characters, 2);
  assert.deepEqual(
    result.calls.map((c) => c.arguments),
    [{ a: 1 }, { b: 2 }],
  );
  assert.equal(result.status, 'complete');
});
test('distinguish broken tools, missing terminal, partial SSE frames and server errors', () => {
  const broken = replay(examples['interrupted.jsonl']);
  assert.deepEqual(
    broken.issues.map((i) => i.code),
    ['invalid-tool-json', 'missing-terminal'],
  );
  assert.ok(replay('data: [DONE]\n').issues.some((i) => i.code === 'unterminated-block'));
  assert.equal(replay('data: {"type":"error"}\n\n').status, 'error');
  assert.ok(replay('data: malformed\n\n').issues.some((i) => i.code === 'invalid-json'));
});
test('sequence and timing anomalies point at source lines', () => {
  const items = [
    { at_ms: 50, data: { type: 'response.created', sequence_number: 1 } },
    { at_ms: 30, data: { type: 'response.completed', sequence_number: 3 } },
  ];
  const r = replay(jsonl(items));
  assert.deepEqual(
    r.issues.map((i) => i.line),
    [2, 2],
  );
  assert.deepEqual(
    r.issues.map((i) => i.code),
    ['time-order', 'sequence-gap'],
  );
});
test('JSON summary excludes raw content and tool names', () => {
  const r = summary(replay(examples['branches.jsonl']));
  assert.doesNotMatch(JSON.stringify(r), /compare_branches|feat\/cli|run the tests/);
  assert.equal(r.tools[0].valid, true);
});
test('CLI capture round trip and strict status', () => {
  const result = cli(['capture'], examples['chat.sse']);
  assert.equal(result.status, 0);
  assert.equal(replay(result.stdout).outputs[0].text, 'Status: ready.');
  assert.equal(cli(['-', '--strict'], examples['interrupted.jsonl']).status, 2);
  assert.equal(cli(['-', '--strict'], examples['chat.sse']).status, 0);
  assert.equal(cli(['-', '--html', 'ignored.html'], examples['chat.sse']).status, 1);
});
test('explicit HTML export cannot close its data element', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'sseglass-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'replay.html');
  const source = examples['chat.sse'].replace('ready.', '</script><img src=x>');
  assert.equal(cli(['-', '--html', path, '--include-content'], source).status, 0);
  const html = readFileSync(path, 'utf8');
  assert.ok(!html.includes('</script><img src=x>'));
  assert.match(html, /id="capture"/);
});
