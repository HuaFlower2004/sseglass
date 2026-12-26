#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { serve } from './src/server.js';
import { once } from 'node:events';
import { parseArgs } from 'node:util';
import {
  parseCapture,
  reconstruct,
  summary,
  streamDecoder,
  examples,
  limits,
  compareStreams,
  timeline,
  evaluateLimits,
} from './src/core.js';

const help = `SSEGlass · audit one saved LLM response stream
  sseglass capture < stream.sse > capture.jsonl
  sseglass capture.jsonl --json --strict
  sseglass file.sse --include-content --html replay.html
  sseglass - --json
  sseglass candidate.jsonl --baseline reference.jsonl --same-tools --max-gap-ms 300
  sseglass serve capture.jsonl --port 48480 --speed 2 --cut-after 6
    --fail-first 1   --stall-at 3 --stall-ms 5000
  sseglass --demo

capture reads raw SSE from stdin. Times are milliseconds since the recorder
started. Captures and HTML replays contain full response data. Analysis
omits text, tool names and arguments unless --include-content is explicit.
Exit 0: success, 1: bad input, 2: --strict found an issue.`;

async function capture() {
  const start = performance.now(),
    decode = streamDecoder();
  let count = 0,
    written = 0;
  async function output(items) {
    for (const { line, ...event } of items) {
      const row = JSON.stringify({ at_ms: Math.round(performance.now() - start), ...event }) + '\n';
      written += Buffer.byteLength(row);
      count++;
      if (written > limits.bytes)
        throw Error('Captured JSONL would exceed 8 MB. Use a shorter input.');
      if (!process.stdout.write(row)) await once(process.stdout, 'drain');
    }
  }
  for await (const chunk of process.stdin) await output(decode.push(chunk));
  await output(decode.finish());
  if (!count) throw Error('No SSE data events.');
}

function parse(path) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(
    readFileSync(path === '-' ? 0 : path),
  );
  return { text, capture: parseCapture(text) };
}
async function main() {
  const options = { html: { type: 'string' } };
  for (const key of [
    'baseline',
    'max-first-ms',
    'max-gap-ms',
    'port',
    'speed',
    'cut-after',
    'stall-at',
    'stall-ms',
    'fail-first',
  ])
    options[key] = { type: 'string' };
  for (const key of ['demo', 'json', 'strict', 'include-content', 'help', 'same-tools'])
    options[key] = { type: 'boolean' };
  const { values: v, positionals: args } = parseArgs({ options, allowPositionals: true });
  if (v.help || process.argv.length === 2) return console.log(help);
  if (args.length === 1 && args[0] === 'capture') return capture();
  if (args[0] === 'serve') {
    if (args.length !== 2) throw Error('Provide a single local capture.');
    const server = await serve(parse(args[1]).capture, {
      port: Number(v.port ?? 48480),
      speed: Number(v.speed ?? 1),
      cut: Number(v['cut-after'] ?? 0),
      stallAt: Number(v['stall-at'] ?? 0),
      stallMs: Number(v['stall-ms'] ?? 0),
      failFirst: Number(v['fail-first'] ?? 0),
    });
    console.log('Local fixture · http://127.0.0.1:' + server.port + '/stream · Ctrl+C to stop');
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close());
    return;
  }
  if (v.demo ? args.length : args.length !== 1)
    throw Error('Use --demo or provide one input path.');
  if (v.baseline === '-' && args[0] === '-') throw Error('Use stdin once.');
  const sample = examples['branches.jsonl'];
  const { text: input, capture: loaded } = v.demo
    ? { text: sample, capture: parseCapture(sample) }
    : parse(args[0]);
  const result = reconstruct(loaded);
  const comparison = v.baseline ? compareStreams(parse(v.baseline).capture, loaded) : undefined;
  const gates = evaluateLimits(
    result,
    {
      first: v['max-first-ms'] == null ? null : Number(v['max-first-ms']),
      gap: v['max-gap-ms'] == null ? null : Number(v['max-gap-ms']),
      strict: v.strict,
      sameTools: v['same-tools'],
    },
    comparison,
  );
  Object.assign(result, { gates, timing: timeline(loaded), comparison });
  if (v.html) {
    if (!v['include-content'] || !/\.html?$/i.test(v.html))
      throw Error('A full replay requires --include-content and an HTML path.');
    const raw = JSON.stringify(input)
      .replaceAll('<', '\\u003c')
      .replaceAll('>', '\\u003e')
      .replaceAll('&', '\\u0026');
    const page = readFileSync(new URL('./docs/index.html', import.meta.url), 'utf8');
    writeFileSync(
      v.html,
      page.replace(
        '<!-- capture -->',
        () => '<script type="application/json" id="capture">' + raw + '</script>',
      ),
    );
  }
  if (v.json || v['include-content'])
    console.log(JSON.stringify(v['include-content'] ? result : summary(result), null, 2));
  else {
    console.log(
      `${result.format} · ${result.status} · ${result.count} events · ${result.characters} chars · ${result.calls.length} calls`,
    );
    if (result.firstTextMs != null) console.log('First text: ' + result.firstTextMs + 'ms');
    for (const issue of result.issues)
      console.log(`#${issue.number} (line ${issue.line}) ${issue.code}`);
  }
  if (!v.json && !v['include-content'] && comparison)
    console.log(
      'Comparison · first differing event: ' +
        (comparison.firstDivergence ?? 'none') +
        ' · tool changes: ' +
        comparison.toolChanges.length,
    );
  if (gates.length) {
    process.exitCode = 2;
    if (!v.json && !v['include-content']) console.error('Failed: ' + gates.join(', '));
  }
}
main().catch((e) => {
  console.error('sseglass:', e.message);
  process.exitCode = 1;
});
