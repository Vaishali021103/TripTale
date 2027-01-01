import type { ApifyRun, ApifyRunResult, RunOptions } from './apifyClient.js';

/**
 * Where scout data comes from. Apify today; Monid (same actors behind one wallet) or a licensed
 * provider could implement this later without touching the scan logic.
 */
export interface ScoutBackend {
  run(actorId: string, input: unknown, opts: RunOptions, onStarted?: (run: ApifyRun) => Promise<void> | void): Promise<ApifyRunResult>;
}
