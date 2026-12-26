// A dependency-free, read-only MCP server. No HTTP listener and no environment
// substitution in tool parameters. Stdout is reserved for newline-delimited JSON-RPC.
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { tools } from './tools.mjs';

const { name, version, description } = JSON.parse(
  readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'),
);
const protocols = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const maxBytes = 2 * 1024 * 1024;
const resources = [
  {
    uri: 'opendevkit://' + name + '/studio',
    name: name + ' offline interface',
    mimeType: 'text/html',
    file: 'docs/index.html',
  },
  {
    uri: 'opendevkit://' + name + '/guide',
    name: name + ' usage guide',
    mimeType: 'text/markdown',
    file: 'README.md',
  },
];
const methods = tools.map(({ run, hint, ...tool }) => ({
  ...tool,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
}));
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function check(schema, value) {
  if (schema.enum && !schema.enum.includes(value)) return false;
  switch (schema.type) {
    case 'object':
      return (
        object(value) &&
        (schema.required ?? []).every((k) => Object.hasOwn(value, k)) &&
        Object.keys(value).every((k) =>
          schema.properties && Object.hasOwn(schema.properties, k)
            ? check(schema.properties[k], value[k])
            : schema.additionalProperties !== false,
        )
      );
    case 'array':
      return (
        Array.isArray(value) &&
        value.length >= (schema.minItems ?? 0) &&
        value.length <= (schema.maxItems ?? 5000) &&
        value.every((v) => check(schema.items, v))
      );
    case 'string':
      return (
        typeof value === 'string' &&
        value.length >= (schema.minLength ?? 0) &&
        value.length <= (schema.maxLength ?? 1000000)
      );
    case 'integer':
      return (
        Number.isSafeInteger(value) &&
        value >= (schema.minimum ?? 0) &&
        value <= (schema.maximum ?? 1e9)
      );
    case 'number':
      return (
        Number.isFinite(value) && value >= (schema.minimum ?? 0) && value <= (schema.maximum ?? 1e9)
      );
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    default:
      return schema.anyOf?.some((s) => check(s, value)) ?? false;
  }
}
function bounded(value) {
  const queue = [[value, 0]];
  let nodes = 0;
  while (queue.length) {
    const [v, d] = queue.pop();
    if (d > 60 || ++nodes > 100000) return false;
    if (v !== null && typeof v === 'object')
      for (const item of Object.values(v)) queue.push([item, d + 1]);
  }
  return true;
}
let initialized = false;
const success = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const message = (text) => ({ content: [{ type: 'text', text }], isError: true });
async function handle(req) {
  if (!object(req) || req.jsonrpc !== '2.0' || typeof req.method !== 'string')
    return fail(null, -32600, 'Invalid Request');
  if (!Object.hasOwn(req, 'id')) return;
  const { id, method, params = {} } = req;
  if (typeof id !== 'string' && !Number.isSafeInteger(id))
    return fail(null, -32600, 'Invalid request ID');
  if (!object(params)) return fail(id, -32602, 'Invalid params');
  if (method === 'ping') return success(id, {});
  if (method === 'initialize') {
    initialized = true;
    return success(id, {
      protocolVersion: protocols.includes(params.protocolVersion)
        ? params.protocolVersion
        : protocols[0],
      capabilities: {
        tools: { listChanged: false },
        resources: { listChanged: false, subscribe: false },
      },
      serverInfo: { name, version, description },
    });
  }
  if (!initialized) return fail(id, -32002, 'Initialize the server first.');
  if (method === 'resources/list')
    return success(id, { resources: resources.map(({ file, ...item }) => item) });
  if (method === 'resources/templates/list') return success(id, { resourceTemplates: [] });
  if (method === 'resources/read') {
    const entry = resources.find((r) => r.uri === params.uri);
    if (!entry) return fail(id, -32002, 'Unknown resource');
    const text = readFileSync(new URL('../' + entry.file, import.meta.url), 'utf8');
    return success(id, { contents: [{ uri: entry.uri, mimeType: entry.mimeType, text }] });
  }
  if (method === 'tools/list') return success(id, { tools: methods });
  if (method !== 'tools/call') return fail(id, -32601, 'Method not found');
  const tool = tools.find((t) => t.name === params.name);
  if (!tool) return fail(id, -32602, 'Unknown tool');
  const input = params.arguments === undefined ? {} : params.arguments;
  if (!bounded(input) || !check(tool.inputSchema, input))
    return success(
      id,
      message(
        'Invalid inputs for ' + tool.name + '. Check required fields, types and size limits.',
      ),
    );
  try {
    const result = await tool.run(input);
    const text = JSON.stringify(result);
    if (Buffer.byteLength(text) > 196608)
      return success(
        id,
        message('Output is too large. Reduce the selection or run the bundled CLI.'),
      );
    return success(id, {
      content: [{ type: 'text', text }],
      structuredContent: result,
      isError: false,
    });
  } catch {
    // Never echo request data, local paths, provider messages or stack traces.
    return success(
      id,
      message(tool.hint ?? 'Could not analyze this input. Check the example and input format.'),
    );
  }
}
async function write(reply) {
  if (reply && !process.stdout.write(JSON.stringify(reply) + '\n'))
    await once(process.stdout, 'drain');
}
async function serve() {
  let size = 0,
    chunks = [];
  for await (const bytes of process.stdin) {
    let from = 0;
    while (from < bytes.length) {
      const newline = bytes.indexOf(10, from);
      const end = newline < 0 ? bytes.length : newline;
      size += end - from;
      if (size <= maxBytes) chunks.push(bytes.subarray(from, end));
      if (newline < 0) break;
      if (size > maxBytes) await write(fail(null, -32600, 'Message exceeds 2 MiB.'));
      else if (size) {
        try {
          const body = new TextDecoder('utf-8', { fatal: true }).decode(
            Buffer.concat(chunks, size),
          );
          if (body.trim()) await write(await handle(JSON.parse(body)));
        } catch {
          await write(fail(null, -32700, 'Malformed message'));
        }
      }
      chunks = [];
      size = 0;
      from = end + 1;
    }
  }
}
serve().catch(() => {
  process.exitCode = 1;
});
