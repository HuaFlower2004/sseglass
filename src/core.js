// Parse one event stream per capture. Never execute tool payloads or render HTML.
const encoder = new TextEncoder();
const byteCount = (text) => encoder.encode(text).length;
const record = (v) => v && typeof v === 'object' && !Array.isArray(v);
const idx = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : 0);
export const limits = { bytes: 8000000, events: 20000 };

export function eventBlock(lines) {
  let event = '',
    id,
    fields = [];
  for (const raw of lines) {
    if (raw.startsWith(':')) continue;
    const pos = raw.indexOf(':');
    const field = pos === -1 ? raw : raw.slice(0, pos);
    const value = pos === -1 ? '' : raw.slice(pos + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    if (field === 'data') fields.push(value);
    if (field === 'id' && !value.includes('\0')) id = value;
  }
  if (!fields.length) return null;
  return { event, id, data: fields.join('\n') };
}

export function parseCapture(raw) {
  if (typeof raw !== 'string' || byteCount(raw) > limits.bytes)
    throw Error('Capture limit is 8 MB.');
  const lines = raw.replace(/^\uFEFF/, '').split(/\r\n|[\r\n]/);
  const events = [],
    warnings = [];
  const add = (value, line) => {
    if (events.length >= limits.events) throw Error('Capture limit is 20,000 events.');
    const data = value.data;
    let body = data;
    if (typeof data === 'string' && data !== '[DONE]') {
      try {
        body = JSON.parse(data);
      } catch {
        body = null;
      }
    }
    const at = Number.isFinite(value.at_ms) && value.at_ms >= 0 ? value.at_ms : null;
    const kind =
      body === '[DONE]'
        ? '[DONE]'
        : typeof body?.type === 'string'
          ? body.type
          : (typeof value.event === 'string' && value.event) ||
            (Array.isArray(body?.choices)
              ? 'chat.completion.chunk'
              : body?.error
                ? 'error'
                : 'message');
    const number = events.length + 1;
    if (!record(body) && body !== '[DONE]') warnings.push({ code: 'invalid-json', line, number });
    if (at !== null && events.at(-1)?.at != null && events.at(-1).at > at)
      warnings.push({ code: 'time-order', line, number });
    if (value.incomplete) warnings.push({ code: 'unterminated-block', line, number });
    events.push({
      number,
      line,
      at,
      kind,
      body,
      event: typeof value.event === 'string' ? value.event : '',
      id: typeof value.id === 'string' ? value.id : undefined,
      wire: typeof data === 'string' ? data : JSON.stringify(data),
      invalidSource: body === null && typeof data === 'string' ? data : undefined,
      bytes: byteCount(typeof data === 'string' ? data : JSON.stringify(data)),
    });
  };
  if (lines.some((l) => /^(data|event|id|retry):/.test(l))) {
    const decode = streamDecoder();
    for (const entry of decode.push(encoder.encode(raw), true)) add(entry, entry.line);
  } else {
    lines.forEach((line, i) => {
      if (!line.trim()) return;
      let val;
      try {
        val = JSON.parse(line);
      } catch {
        val = line.trim();
      }
      const wrapper =
        record(val) &&
        Object.hasOwn(val, 'data') &&
        (Object.hasOwn(val, 'at_ms') || Object.hasOwn(val, 'event'));
      add(wrapper ? val : { data: val }, i + 1);
    });
  }
  if (!events.length) throw Error('No data events. Paste raw SSE or one JSON event per line.');
  return { events, warnings, bytes: byteCount(raw) };
}

function ordered(map) {
  return [...map.values()].sort((a, b) => a.index - b.index || a.part - b.part);
}
// Byte-oriented incremental decoder shared by capture and file import.
// A CR terminates a line immediately. A later LF is consumed as its partner.
export function streamDecoder({ maxBytes = limits.bytes, maxEvents = limits.events } = {}) {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let tail = '',
    line = 1,
    first = 1,
    block = [],
    lastCR = false,
    count = 0,
    bytes = 0,
    ended = false;
  function push(chunk, final = false) {
    if (ended) throw Error('Stream is already closed.');
    if (!(chunk instanceof Uint8Array)) throw Error('Expected Uint8Array.');
    bytes += chunk.byteLength;
    if (bytes > maxBytes) throw Error('Stream exceeds the byte limit.');
    const output = [];
    function dispatch(incomplete) {
      const entry = eventBlock(block);
      block = [];
      if (!entry) return;
      if (++count > maxEvents) throw Error('Too many events.');
      output.push({ ...entry, line: first, ...(incomplete ? { incomplete: true } : {}) });
    }
    function take(value) {
      if (value === '') dispatch(false);
      else {
        if (!block.length) first = line;
        block.push(value);
      }
      line++;
    }
    let value;
    try {
      value = decoder.decode(chunk, { stream: !final });
    } catch {
      throw Error('Invalid UTF-8 stream.');
    }
    let start = 0;
    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (lastCR) {
        lastCR = false;
        if (ch === '\n') {
          start = i + 1;
          continue;
        }
      }
      if (ch === '\r' || ch === '\n') {
        take(tail + value.slice(start, i));
        tail = '';
        start = i + 1;
        lastCR = ch === '\r';
      }
    }
    tail += value.slice(start);
    if (final) {
      if (tail) take(tail);
      if (block.length) dispatch(true);
      ended = true;
    }
    return output;
  }
  return {
    push,
    finish: () => push(new Uint8Array(), true),
    get bytes() {
      return bytes;
    },
  };
}

function stateForReplay() {
  return {
    channels: new Map(),
    tools: new Map(),
    formats: new Set(),
    blocks: new Set(),
    closedBlocks: new Set(),
    issues: [],
    stop: false,
    error: false,
    chatDone: false,
    chatFinish: false,
    first: null,
    lastSeq: null,
    firstLatency: null,
    maxGap: null,
    lastTime: null,
    firstToolMs: null,
    head: 0,
  };
}
function snapshot(state) {
  return {
    ...state,
    issues: state.issues.slice(),
    formats: new Set(state.formats),
    blocks: new Set(state.blocks),
    closedBlocks: new Set(state.closedBlocks),
    tools: new Map(state.tools),
    channels: new Map(state.channels),
  };
}
export function createReplay(capture) {
  const n = capture.events.length,
    stride = Math.max(128, Math.ceil(n / 16));
  let cursor = stateForReplay(),
    passes = 0;
  const checkpoints = new Map([[0, snapshot(cursor)]]);
  function read(index = n) {
    if (!Number.isInteger(index) || index < 0 || index > n) throw Error('Invalid event index.');
    const bucket = Math.floor(index / stride) * stride;
    if (index < cursor.head || (cursor.head < bucket && checkpoints.has(bucket))) {
      let start = bucket;
      while (!checkpoints.has(start)) start -= stride;
      cursor = snapshot(checkpoints.get(start));
    }
    while (cursor.head < index) {
      const end = Math.min(index, (Math.floor(cursor.head / stride) + 1) * stride);
      passes += end - cursor.head;
      advance(capture, cursor, end);
      if (end % stride === 0 && !checkpoints.has(end)) checkpoints.set(end, snapshot(cursor));
    }
    return projectFrame(capture, cursor);
  }
  return {
    read,
    get stats() {
      return { passes, stride, checkpoints: checkpoints.size };
    },
  };
}

export function reconstruct(capture, count = capture.events.length) {
  if (!Number.isInteger(count) || count < 0 || count > capture.events.length)
    throw Error('Invalid event index.');
  const state = stateForReplay();
  advance(capture, state, count);
  return projectFrame(capture, state);
}

function advance(capture, state, count) {
  const { channels, tools, formats, issues, blocks, closedBlocks } = state;
  let {
    stop,
    error,
    chatDone,
    chatFinish,
    first,
    lastSeq,
    firstLatency,
    maxGap,
    lastTime,
    firstToolMs,
  } = state;
  function flag(e, code) {
    issues.push({ code, number: e.number, line: e.line });
  }
  for (let index = state.head; index < count; index++) {
    const e = capture.events[index];
    const m = e.body,
      t = e.kind;
    if (e.at !== null) {
      if (lastTime !== null) maxGap = Math.max(maxGap ?? 0, e.at - lastTime);
      lastTime = e.at;
    }
    if (stop && m !== '[DONE]' && t !== 'ping') flag(e, 'event-after-stop');
    if (m === '[DONE]' && chatDone) flag(e, 'duplicate-terminal');
    if (m === '[DONE]') {
      chatDone = true;
      stop = true;
      continue;
    }
    if (!record(m)) continue;
    if (Number.isSafeInteger(m.sequence_number)) {
      if (lastSeq !== null && m.sequence_number !== lastSeq + 1) flag(e, 'sequence-gap');
      lastSeq = m.sequence_number;
    }
    if (m.error || t === 'error' || t === 'response.failed' || t === 'response.incomplete') {
      error = true;
      flag(e, t === 'response.incomplete' ? 'incomplete-response' : 'provider-error');
      continue;
    }
    function textPart(format, index, part, value, whole = false) {
      if (typeof value !== 'string' || !value) return;
      if (!first) {
        first = e.number;
        firstLatency = e.at;
      }
      const key = format + '-' + index + '-' + part;
      const item = { ...(channels.get(key) ?? { key, index, part, text: '' }) };
      if (whole && item.text && item.text !== value) flag(e, 'text-mismatch');
      item.text = whole ? value : item.text + value;
      channels.set(key, item);
      if (channels.size > 512) throw Error('Too many response channels.');
    }
    function tool(format, index, part, name, chunk, whole = false, id) {
      const key = format + '-' + index + '-' + part;
      if (!tools.size) firstToolMs = e.at;
      const item = tools.has(key)
        ? { ...tools.get(key) }
        : {
            key,
            index,
            part,
            name: '',
            raw: '',
            number: e.number,
            line: e.line,
          };
      if (typeof id === 'string' && id) {
        if (item.id && item.id !== id) flag(e, 'tool-id-changed');
        item.id = id;
      }
      if (typeof name === 'string' && name) item.name = name;
      if (typeof chunk === 'string') {
        if (whole && item.raw && item.raw !== chunk) flag(e, 'arguments-mismatch');
        item.raw = whole ? chunk : item.raw + chunk;
      }
      tools.set(key, item);
      if (tools.size > 512) throw Error('Too many tool calls.');
    }
    if (Array.isArray(m.choices)) {
      formats.add('Chat Completions');
      m.choices.forEach((choice, j) => {
        const i = idx(choice?.index ?? j);
        const d = choice?.delta ?? choice?.message ?? {};
        textPart('chat', i, 0, d.content);
        if (Array.isArray(d.tool_calls))
          d.tool_calls.forEach((call, k) => {
            tool(
              'chat',
              i,
              idx(call?.index ?? k),
              call?.function?.name,
              call?.function?.arguments,
              false,
              call?.id,
            );
          });
        if (d.function_call) tool('legacy', i, 0, d.function_call.name, d.function_call.arguments);
        if (choice?.finish_reason) {
          chatFinish = true;
          if (['length', 'content_filter'].includes(choice.finish_reason)) flag(e, 'early-stop');
        }
      });
    } else if (t.startsWith('response.')) {
      formats.add('Responses');
      const n = idx(m.output_index),
        p = idx(m.content_index);
      if (t === 'response.output_text.delta') textPart('response', n, p, m.delta);
      if (t === 'response.output_text.done') textPart('response', n, p, m.text, true);
      if (t === 'response.function_call_arguments.delta')
        tool('response', n, 0, m.name, m.delta, false, m.item_id);
      if (t === 'response.function_call_arguments.done')
        tool('response', n, 0, m.name, m.arguments, true, m.item_id);
      const consume = (item, i) => {
        if (item?.type === 'function_call')
          tool('response', i, 0, item.name, item.arguments, true, item.id);
        if (item?.type === 'message' && Array.isArray(item.content))
          item.content.forEach((c, j) => {
            if (c?.type === 'output_text') textPart('response', i, j, c.text, true);
          });
      };
      if (['response.output_item.added', 'response.output_item.done'].includes(t))
        consume(m.item, n);
      if (t === 'response.completed') {
        if (Array.isArray(m.response?.output)) m.response.output.forEach(consume);
        stop = true;
      }
    } else if (/^(message_|content_block_)/.test(t)) {
      formats.add('Claude Messages');
      const n = idx(m.index),
        block = m.content_block;
      if (t === 'content_block_start') {
        if (blocks.has(n) || closedBlocks.has(n)) flag(e, 'duplicate-block');
        blocks.add(n);
        if (block?.type === 'text') textPart('claude', n, 0, block.text);
        if (['tool_use', 'server_tool_use'].includes(block?.type)) {
          const initial =
            block.input && Object.keys(block.input).length ? JSON.stringify(block.input) : '';
          tool('claude', n, 0, block.name, initial, false, block.id);
        }
      }
      if (t === 'content_block_stop') {
        if (!blocks.delete(n)) flag(e, 'orphan-stop');
        closedBlocks.add(n);
      }
      if (t === 'content_block_delta') {
        if (!blocks.has(n)) flag(e, closedBlocks.has(n) ? 'delta-after-stop' : 'orphan-delta');
        if (m.delta?.type === 'text_delta') textPart('claude', n, 0, m.delta.text);
        if (m.delta?.type === 'input_json_delta') tool('claude', n, 0, null, m.delta.partial_json);
      }
      if (t === 'message_delta' && m.delta?.stop_reason === 'max_tokens') flag(e, 'early-stop');
      if (t === 'message_stop') stop = true;
    }
  }
  Object.assign(state, {
    head: count,
    stop,
    error,
    chatDone,
    chatFinish,
    first,
    lastSeq,
    firstLatency,
    maxGap,
    lastTime,
    firstToolMs,
  });
}

function projectFrame(capture, state) {
  const {
    head: count,
    channels,
    tools,
    formats,
    blocks,
    stop,
    error,
    chatDone,
    chatFinish,
    first,
    firstLatency,
    maxGap,
    lastTime,
    firstToolMs,
  } = state;
  const final = count === capture.events.length;
  const issues = capture.warnings
    .filter((w) => w.number <= count)
    .concat(state.issues.map((v) => ({ ...v })));
  const flag = (e, code) => issues.push({ code, number: e.number, line: e.line });
  const calls = ordered(tools).map((item) => ({ ...item }));

  for (const item of calls) {
    if (item.key.startsWith('claude-') && item.raw === '' && stop) item.raw = '{}';
    try {
      const parsed = JSON.parse(item.raw);
      item.valid = !!record(parsed);
      if (item.valid) item.arguments = parsed;
    } catch {
      item.valid = false;
    }
    if (final && !item.valid) flag(item, 'invalid-tool-json');
    if (final && !item.name) flag(item, 'missing-tool-name');
  }
  if (final && count) {
    const last = capture.events.at(-1);
    if (blocks.size) flag(last, 'unclosed-block');
    if (!formats.size && !error) flag(last, 'unknown-protocol');
    if (formats.size > 1) flag(last, 'mixed-protocols');
    if (formats.has('Chat Completions') && chatDone && !chatFinish)
      flag(last, 'missing-finish-reason');
    if (!stop && !error) flag(last, 'missing-terminal');
  }
  issues.sort((a, b) => a.number - b.number);
  const outputs = ordered(channels).map((item) => ({ ...item }));
  return {
    format: [...formats].join(' + ') || 'Unknown',
    count,
    firstToolMs,
    bytes: capture.bytes,
    status: !final ? 'replaying' : error ? 'error' : issues.length ? 'check' : 'complete',
    issues,
    outputs,
    calls,
    firstTextEvent: first,
    firstTextMs: firstLatency,
    largestGapMs: maxGap,
    elapsedMs: lastTime,
    terminal: stop,
    characters: outputs.reduce((n, o) => n + [...o.text].length, 0),
  };
}
export function summary(result) {
  const { calls, outputs, issues, ...rest } = result;
  return {
    ...rest,
    channels: outputs.length,
    tools: calls.map((c) => ({
      index: c.index,
      part: c.part,
      valid: c.valid,
      bytes: byteCount(c.raw),
    })),
    issues: issues.map(({ number, line, code }) => ({ number, line, code })),
  };
}

const line = (ms, data) => JSON.stringify({ at_ms: ms, data });
const event = (type, extra = {}) => ({ type, ...extra });
const chunks = [
  line(0, event('response.created')),
  line(230, event('response.output_text.delta', { delta: 'I’ll compare ' })),
  line(358, event('response.output_text.delta', { delta: 'the two branches ' })),
  line(475, event('response.output_text.delta', { delta: 'and run the tests.' })),
  line(
    617,
    event('response.output_item.added', {
      output_index: 1,
      item: { type: 'function_call', name: 'compare_branches', id: 'fn_1', arguments: '' },
    }),
  ),
  line(
    724,
    event('response.function_call_arguments.delta', {
      item_id: 'fn_1',
      output_index: 1,
      delta: '{"base":"ma',
    }),
  ),
  line(
    855,
    event('response.function_call_arguments.delta', {
      item_id: 'fn_1',
      output_index: 1,
      delta: 'in","head":"feat/cli"}',
    }),
  ),
  line(
    1170,
    event('response.function_call_arguments.done', {
      item_id: 'fn_1',
      output_index: 1,
      arguments: '{"base":"main","head":"feat/cli"}',
    }),
  ),
  line(1370, event('response.completed')),
];
const stream = (items) =>
  items.map((m) => 'data: ' + (typeof m === 'string' ? m : JSON.stringify(m)) + '\n\n').join('');
export const examples = {
  'branches.jsonl': chunks.join('\n') + '\n',
  'interrupted.jsonl': chunks.slice(0, 6).join('\n') + '\n',
  'messages.sse': stream([
    event('message_start'),
    event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    event('content_block_delta', {
      index: 0,
      delta: { type: 'text_delta', text: 'Reading the file.' },
    }),
    event('content_block_stop', { index: 0 }),
    event('content_block_start', {
      index: 1,
      content_block: { type: 'tool_use', id: 't1', name: 'read_file', input: {} },
    }),
    event('content_block_delta', {
      index: 1,
      delta: { type: 'input_json_delta', partial_json: '{"file":' },
    }),
    event('content_block_delta', {
      index: 1,
      delta: { type: 'input_json_delta', partial_json: '"index.ts"}' },
    }),
    event('content_block_stop', { index: 1 }),
    event('message_stop'),
  ]),
  'chat.sse': stream([
    { choices: [{ index: 0, delta: { content: 'Status: ' } }] },
    { choices: [{ index: 0, delta: { content: 'ready.' }, finish_reason: 'stop' }] },
    '[DONE]',
  ]),
};

// The returned comparison contains structural diagnostics only. It does not emit
// text, argument values, tool names or provider identifiers.
function equivalent(a, b, depth = 0) {
  if (a === b) return true;
  if (
    depth > 128 ||
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && equivalent(a[k], b[k], depth + 1))
  );
}
export function timeline(capture) {
  const gaps = [];
  const steps = capture.events;
  let firstByte = steps[0]?.at,
    largest = null;
  for (let i = 1; i < steps.length; i++) {
    const a = steps[i - 1].at,
      b = steps[i].at;
    if (a === null || b === null || b < a) continue;
    const gap = { ms: b - a, number: i + 1 };
    gaps.push(gap.ms);
    if (!largest || largest.ms < gap.ms) largest = gap;
  }
  gaps.sort((a, b) => a - b);
  const q = (f) => gaps[Math.ceil(gaps.length * f) - 1] ?? null;
  return {
    firstEventMs: firstByte ?? null,
    validGaps: gaps.length,
    p50Ms: q(0.5),
    p95Ms: q(0.95),
    largest,
  };
}
export function compareStreams(base, next) {
  const a = reconstruct(base),
    b = reconstruct(next);
  const diff = (x, y) => (x === null || y === null ? null : y - x);
  const issues = new Set(a.issues.map((x) => x.code));
  const changes = [];
  const n = Math.max(a.calls.length, b.calls.length);
  for (let i = 0; i < n; i++) {
    const l = a.calls[i],
      r = b.calls[i];
    if (!l || !r) {
      changes.push({ index: i, kind: l ? 'removed' : 'added' });
      continue;
    }
    if (l.name !== r.name) changes.push({ index: i, kind: 'name' });
    if (
      l.valid !== r.valid ||
      !equivalent(l.valid ? l.arguments : l.raw, r.valid ? r.arguments : r.raw)
    )
      changes.push({ index: i, kind: 'arguments' });
  }
  const beforeText = a.outputs.map((x) => x.text),
    afterText = b.outputs.map((x) => x.text);
  let firstDivergence = null;
  for (let i = 0; i < Math.max(base.events.length, next.events.length); i++) {
    if (base.events[i]?.kind !== next.events[i]?.kind) {
      firstDivergence = i + 1;
      break;
    }
  }
  return {
    before: summary(a),
    after: summary(b),
    textEqual: equivalent(beforeText, afterText),
    firstDivergence,
    toolChanges: changes,
    firstTextDeltaMs: diff(a.firstTextMs, b.firstTextMs),
    largestGapDeltaMs: diff(a.largestGapMs, b.largestGapMs),
    newIssues: [...new Set(b.issues.map((x) => x.code).filter((c) => !issues.has(c)))],
  };
}

export function evaluateLimits(result, options = {}, comparison) {
  const failed = [];
  const latency = (limit, value, label) => {
    if (limit == null) return;
    if (!Number.isFinite(limit) || limit < 0)
      throw Error('Time limit must be a nonnegative number.');
    if (value == null) failed.push(label + '-unknown');
    else if (value > limit) failed.push(label + '-exceeded');
  };
  latency(options.first, result.firstTextMs, 'first-text');
  latency(options.gap, result.largestGapMs, 'gap');
  if (options.strict && result.issues.length) failed.push('protocol');
  if (options.sameTools) {
    if (!comparison) throw Error('Use --same-tools with --baseline.');
    if (comparison.toolChanges.length) failed.push('tool-drift');
  }
  return failed;
}
