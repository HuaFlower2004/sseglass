import { tool, str, int } from './schema.mjs';
import {
  parseCapture,
  reconstruct,
  summary,
  compareStreams,
  evaluateLimits,
  timeline,
} from '../src/core.js';
const stream = str('A single raw SSE or JSONL model response. Omit HTTP headers.');
export const tools = [
  tool(
    'inspect_stream',
    'Detect missing events, broken tool arguments and timing gaps. Returns metrics, never executes tools or returns the original text.',
    {
      stream,
      firstMs: int(0, 86400000, 'Optional first text deadline in milliseconds.'),
      gapMs: int(0, 86400000, 'Optional longest gap in milliseconds.'),
    },
    ['stream'],
    ({ stream, firstMs, gapMs }) => {
      const cap = parseCapture(stream),
        result = reconstruct(cap);
      return {
        ...summary(result),
        timing: timeline(cap),
        gates: evaluateLimits(result, { strict: true, first: firstMs, gap: gapMs }),
      };
    },
  ),
  tool(
    'compare_streams',
    'Compare event order, tool-call changes and measured timings between a baseline and another stream.',
    { baseline: stream, candidate: stream },
    ['baseline', 'candidate'],
    ({ baseline, candidate }) => compareStreams(parseCapture(baseline), parseCapture(candidate)),
  ),
];
