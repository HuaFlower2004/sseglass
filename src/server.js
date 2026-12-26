import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

export function encodeEvent(e) {
  const fields = [];
  if (e.id != null) fields.push('id: ' + e.id);
  if (e.event) fields.push('event: ' + e.event);
  if (fields.some((f) => /[\r\n\0]/.test(f))) throw Error('Invalid event field.');
  for (const line of e.wire.split(/\r\n|[\r\n]/)) fields.push('data: ' + line);
  return fields.join('\n') + '\n\n';
}
// The mock server never forwards requests. It binds to loopback, rejects browser
// cross-origin requests and ignores client bodies. Use only non-sensitive captures.
export async function serve(
  capture,
  { port = 48480, speed = 1, cut = 0, stallAt = 0, stallMs = 0, failFirst = 0 } = {},
) {
  for (const [k, v, max] of [
    ['port', port, 65535],
    ['cut', cut, capture.events.length],
    ['stallAt', stallAt, capture.events.length],
    ['stallMs', stallMs, 60000],
    ['failFirst', failFirst, 100],
  ]) {
    if (!Number.isSafeInteger(v) || v < 0 || v > max) throw Error('Invalid ' + k);
  }
  if (!Number.isFinite(speed) || speed < 0.01 || speed > 1000)
    throw Error('Speed must be 0.01–1000.');
  if (!!stallAt !== !!stallMs) throw Error('Use both --stall-at and --stall-ms.');
  const plan = capture.events.map((e) => ({ at: e.at, frame: encodeEvent(e) }));
  let failures = failFirst,
    active = 0;
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address()?.port;
    req.resume();
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    ) {
      res.writeHead(403).end();
      return;
    }
    if (
      !['GET', 'POST'].includes(req.method) ||
      !['/stream', '/v1/chat/completions', '/v1/responses', '/v1/messages'].includes(req.url)
    ) {
      res.writeHead(404).end();
      return;
    }
    if (active >= 8) {
      res.writeHead(503).end();
      return;
    }
    if (failures > 0) {
      failures--;
      res.writeHead(429, { 'Retry-After': '1', 'Content-Type': 'application/json' });
      res.end('{"error":{"message":"SSEGlass synthetic rate limit"}}');
      return;
    }
    active++;
    const controller = new AbortController();
    const signal = controller.signal;
    res.once('close', () => controller.abort());
    try {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
      });
      res.flushHeaders();
      let previous = 0;
      for (let i = 0; i < plan.length && !signal.aborted; i++) {
        const { at, frame } = plan[i];
        const ms =
          Math.min(60000, Math.max(0, ((at ?? previous) - previous) / speed)) +
          (i + 1 === stallAt ? stallMs : 0);
        if (ms > 0) await delay(ms, undefined, { signal });
        previous = at ?? previous;
        if (!res.write(frame)) await once(res, 'drain', { signal });
        if (i + 1 === cut) break;
      }
      res.end();
    } catch {
      res.destroy();
    } finally {
      active--;
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok));
  return {
    port: server.address().port,
    get active() {
      return active;
    },
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}
