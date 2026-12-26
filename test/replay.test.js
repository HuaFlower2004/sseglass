import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCapture,
  reconstruct,
  createReplay,
  streamDecoder,
  timeline,
  examples,
  evaluateLimits,
  compareStreams,
} from '../src/core.js';
import { serve } from '../src/server.js';

const sample = parseCapture(examples['branches.jsonl']);
const interrupted = parseCapture(examples['interrupted.jsonl']);
test('decoder is invariant to every UTF-8 and CRLF split, including one byte chunks', () => {
  const raw = Buffer.from(
    '\ufeffevent: a\r\nid: 5\r\ndata: 中文🧑‍💻\r\ndata: second\r\n\r\ndata: tail\r',
  );
  const decode = (chunks) => {
    const parser = streamDecoder();
    return [...chunks.flatMap((buf) => parser.push(buf)), ...parser.finish()];
  };
  const expected = decode([raw]);
  assert.equal(expected[0].data, '中文🧑‍💻\nsecond');
  assert.equal(expected[1].incomplete, true);
  for (let i = 0; i <= raw.length; i++)
    assert.deepEqual(decode([raw.subarray(0, i), raw.subarray(i)]), expected);
  assert.deepEqual(decode(Array.from(raw, (x) => Buffer.from([x]))), expected);
});
test('reject malformed byte streams and bounded inputs', () => {
  const decoder = streamDecoder();
  decoder.push(new Uint8Array([0xe2]));
  assert.throws(() => decoder.finish(), /UTF-8/);
  assert.throws(() => streamDecoder({ maxBytes: 1 }).push(Buffer.from('xx')), /limit/);
  assert.throws(
    () => streamDecoder({ maxEvents: 1 }).push(Buffer.from('data: a\n\ndata: b\n\n')),
    /many/,
  );
});
test('indexed forward and reverse seek has no state bleed', () => {
  const cases = [
    sample,
    interrupted,
    parseCapture(examples['messages.sse']),
    parseCapture(examples['chat.sse']),
  ];
  for (const capture of cases) {
    const replay = createReplay(capture);
    for (let i = 0; i < 100; i++) {
      const n = (i * 7) % (capture.events.length + 1);
      const frame = replay.read(n);
      assert.deepEqual(frame, reconstruct(capture, n));
      if (frame.outputs[0]) frame.outputs[0].text = 'mutate';
      if (frame.calls[0]) frame.calls[0].raw = 'mutate';
    }
  }
});
test('bounded seek work on 20,000 events', () => {
  const text = Array.from({ length: 19999 }, (_, i) =>
    JSON.stringify({
      type: 'response.output_text.delta',
      delta: String(i % 10),
      sequence_number: i,
    }),
  ).join('\n');
  const cap = parseCapture(text + '\n{"type":"response.completed"}');
  const index = createReplay(cap);
  assert.equal(index.read().characters, 19999);
  const requests = [4, 1284, 19999, 133, 0, 17001, 3999, 20000, 6050];
  for (const n of requests) assert.deepEqual(index.read(n), reconstruct(cap, n));
  assert.ok(index.stats.checkpoints <= 17);
  assert.ok(index.stats.passes <= 20000 + requests.length * index.stats.stride);
});
test('latency budgets fail closed for missing measurements', () => {
  assert.equal(timeline(sample).largest.number, 8);
  assert.deepEqual(evaluateLimits(reconstruct(sample), { first: 220, gap: 300 }), [
    'first-text-exceeded',
    'gap-exceeded',
  ]);
  assert.deepEqual(
    evaluateLimits(reconstruct(parseCapture(examples['chat.sse'])), { first: 100 }),
    ['first-text-unknown'],
  );
});
test('comparison distinguishes tool changes without revealing name or arguments', () => {
  const c = compareStreams(sample, interrupted);
  assert.equal(c.toolChanges[0].kind, 'arguments');
  assert.ok(c.newIssues.includes('missing-terminal'));
  assert.doesNotMatch(JSON.stringify(c), /compare_branches|feat\/cli|run the tests/);
  assert.deepEqual(evaluateLimits(reconstruct(interrupted), { sameTools: true }, c), [
    'tool-drift',
  ]);
});
test('reject malformed block lifecycles', () => {
  const s = parseCapture(
    '{"type":"content_block_delta","index":3}\n{"type":"message_stop"}\n{"type":"content_block_stop","index":3}',
  );
  assert.deepEqual(
    reconstruct(s).issues.map((v) => v.code),
    ['orphan-delta', 'event-after-stop', 'orphan-stop'],
  );
});
test('mock server replays capture, returns one 429, refuses browser cross-origin traffic', async () => {
  const server = await serve(sample, { port: 0, speed: 1000, failFirst: 1 });
  const url = 'http://127.0.0.1:' + server.port + '/v1/responses';
  try {
    assert.equal((await fetch(url, { headers: { origin: 'https://example.org' } })).status, 403);
    assert.equal((await fetch(url)).status, 429);
    const res = await fetch(url, { method: 'POST', body: 'ignored' });
    const loaded = parseCapture(await res.text());
    assert.ok(compareStreams(sample, loaded).textEqual);
    assert.deepEqual(compareStreams(sample, loaded).toolChanges, []);
  } finally {
    await server.close();
  }
});
test('local fixture can cut short a stream and delay a chosen event', async () => {
  const server = await serve(sample, { port: 0, speed: 1000, stallAt: 4, stallMs: 45, cut: 6 });
  try {
    const start = performance.now();
    const text = await (await fetch('http://127.0.0.1:' + server.port + '/stream')).text();
    assert.ok(performance.now() - start >= 39);
    const r = reconstruct(parseCapture(text));
    assert.equal(r.count, 6);
    assert.ok(r.issues.some((w) => w.code === 'missing-terminal'));
  } finally {
    await server.close();
  }
});
