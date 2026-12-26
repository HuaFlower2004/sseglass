export type Block = { event: string; id?: string; data: string };
export type Frame = {
  number: number;
  line: number;
  at: number | null;
  kind: string;
  body: unknown;
  event: string;
  id?: string;
  wire: string;
  invalidSource?: string;
  bytes: number;
};
export type Issue = { code: string; line: number; number: number };
export type Capture = { events: Frame[]; warnings: Issue[]; bytes: number };
type Header = {
  format: string;
  count: number;
  bytes: number;
  status: 'complete' | 'check' | 'error' | 'replaying';
  issues: Issue[];
  firstTextEvent: number | null;
  firstTextMs: number | null;
  firstToolMs: number | null;
  largestGapMs: number | null;
  elapsedMs: number | null;
  terminal: boolean;
  characters: number;
};
type Part = { key: string; index: number; part: number };
export type Result = Header & {
  outputs: (Part & { text: string })[];
  calls: (Part & {
    name: string;
    raw: string;
    line: number;
    number: number;
    valid: boolean;
    arguments?: Record<string, unknown>;
    id?: string;
  })[];
};
export type Summary = Header & {
  channels: number;
  tools: { index: number; part: number; valid: boolean; bytes: number }[];
};
export type Comparison = {
  before: Summary;
  after: Summary;
  textEqual: boolean;
  firstDivergence: number | null;
  toolChanges: { index: number; kind: string }[];
  firstTextDeltaMs: number | null;
  largestGapDeltaMs: number | null;
  newIssues: string[];
};
export type Entry = Block & { line: number; incomplete?: boolean };
export const examples: Record<string, string>;
export const limits: { bytes: number; events: number };
export function eventBlock(lines: string[]): Block | null;
export function parseCapture(data: string): Capture;
export function streamDecoder(options?: { maxBytes?: number; maxEvents?: number }): {
  push(chunk: Uint8Array, final?: boolean): Entry[];
  finish(): Entry[];
  readonly bytes: number;
};
export function reconstruct(capture: Capture, count?: number): Result;
export function createReplay(capture: Capture): {
  read(index?: number): Result;
  readonly stats: { passes: number; stride: number; checkpoints: number };
};
export function summary(result: Result): Summary;
export function timeline(capture: Capture): {
  firstEventMs: number | null;
  validGaps: number;
  p50Ms: number | null;
  p95Ms: number | null;
  largest: { number: number; ms: number } | null;
};
export function compareStreams(a: Capture, b: Capture): Comparison;
export function evaluateLimits(
  result: Result,
  options?: { first?: number; gap?: number; sameTools?: boolean; strict?: boolean },
  comparison?: Comparison,
): string[];
