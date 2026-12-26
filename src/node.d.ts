import type { Frame, Capture } from './index.js';
export function serve(
  capture: Capture,
  options?: {
    port?: number;
    speed?: number;
    cut?: number;
    stallAt?: number;
    stallMs?: number;
    failFirst?: number;
  },
): Promise<{ port: number; readonly active: number; close(): Promise<void> }>;
export function encodeEvent(event: Frame): string;
