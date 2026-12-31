import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Minimal Apify REST client (https://docs.apify.com/api/v2):
 *   POST /v2/acts/{username~actor}/runs?maxItems=&maxTotalChargeUsd=   start a run with a JSON input
 *   GET  /v2/actor-runs/{runId}?waitForFinish=60                       poll until it finishes
 *   GET  /v2/datasets/{datasetId}/items?clean=true&format=json&limit=  read results
 *   POST /v2/actor-runs/{runId}/abort                                  stop a run that took too long
 * The token goes in the Authorization header only; it is never logged or put in a URL.
 */

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface ApifyRun {
  id: string;
  status: string;
  defaultDatasetId: string | null;
  /** What Apify charged for the run so far, in USD (pay-per-result actors report it here). */
  usageTotalUsd: number | null;
}

export interface ApifyRunResult {
  run: ApifyRun;
  items: unknown[];
}

export interface RunOptions {
  maxItems: number;
  maxTotalChargeUsd: number;
  timeoutSec: number;
}

export interface ApifyClientOptions {
  token: string;
  baseUrl?: string;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Retries for 429/5xx/network errors on each request. */
  retries?: number;
  /** Seconds Apify holds each poll open (waitForFinish, max 60). */
  pollWaitSec?: number;
}

const TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT', 'TIMED_OUT']);

export class ApifyError extends AppError {
  constructor(message: string, statusCode = 502, code = 'APIFY_ERROR') {
    super(message, statusCode, code);
    Object.setPrototypeOf(this, ApifyError.prototype);
  }
}

/** "user/actor" (Store notation) → "user~actor" (API path notation). */
export function actorPath(actorId: string): string {
  const id = actorId.trim();
  if (!/^[A-Za-z0-9_.-]+([/~][A-Za-z0-9_.-]+)?$/.test(id)) throw new ApifyError(`Invalid Apify actor ID "${id}"`, 500, 'APIFY_BAD_ACTOR');
  return id.replace('/', '~');
}

function toRun(data: unknown): ApifyRun {
  const d = (data ?? {}) as Record<string, unknown>;
  if (typeof d.id !== 'string' || typeof d.status !== 'string') throw new ApifyError('Unexpected run object from Apify');
  const usage = typeof d.usageTotalUsd === 'number' ? d.usageTotalUsd : null;
  return { id: d.id, status: d.status, defaultDatasetId: typeof d.defaultDatasetId === 'string' ? d.defaultDatasetId : null, usageTotalUsd: usage };
}

export function createApifyClient(opts: ApifyClientOptions) {
  const base = (opts.baseUrl ?? 'https://api.apify.com').replace(/\/$/, '');
  const doFetch: FetchLike = opts.fetch ?? ((u, i) => fetch(u, i));
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const retries = opts.retries ?? 3;
  const pollWaitSec = Math.min(60, Math.max(0, opts.pollWaitSec ?? 60));

  async function request(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
    if (!opts.token) throw new ApifyError('APIFY_TOKEN is not set', 503, 'SCOUT_NOT_CONFIGURED');
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) await sleep(Math.min(30_000, 1000 * 2 ** (attempt - 1)));
      let res: Response;
      try {
        res = await doFetch(`${base}${path}`, {
          method,
          headers: { Authorization: `Bearer ${opts.token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      } catch (err) {
        lastErr = new ApifyError(`Apify request failed: ${(err as Error).message}`);
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        lastErr = new ApifyError(`Apify returned ${res.status}`);
        continue;
      }
      const json = (await res.json().catch(() => null)) as { data?: unknown; error?: { message?: string } } | unknown[] | null;
      if (!res.ok) {
        const msg = (json && !Array.isArray(json) && json.error?.message) || `Apify returned ${res.status}`;
        throw new ApifyError(msg, 502, res.status === 401 || res.status === 403 ? 'APIFY_UNAUTHORIZED' : 'APIFY_ERROR');
      }
      return json;
    }
    throw lastErr ?? new ApifyError('Apify request failed');
  }

  const client = {
    async startRun(actorId: string, input: unknown, o: Pick<RunOptions, 'maxItems' | 'maxTotalChargeUsd'>): Promise<ApifyRun> {
      const q = new URLSearchParams({ maxItems: String(o.maxItems), maxTotalChargeUsd: String(o.maxTotalChargeUsd) });
      const body = (await request('POST', `/v2/acts/${actorPath(actorId)}/runs?${q}`, input)) as { data?: unknown };
      return toRun(body?.data);
    },

    async getRun(runId: string): Promise<ApifyRun> {
      const body = (await request('GET', `/v2/actor-runs/${encodeURIComponent(runId)}?waitForFinish=${pollWaitSec}`)) as { data?: unknown };
      return toRun(body?.data);
    },

    async abortRun(runId: string): Promise<void> {
      await request('POST', `/v2/actor-runs/${encodeURIComponent(runId)}/abort`).catch(() => undefined);
    },

    async datasetItems(datasetId: string, limit: number): Promise<unknown[]> {
      const q = new URLSearchParams({ clean: 'true', format: 'json', limit: String(limit) });
      const body = await request('GET', `/v2/datasets/${encodeURIComponent(datasetId)}/items?${q}`);
      if (!Array.isArray(body)) throw new ApifyError('Apify dataset did not return a list');
      return body;
    },

    /**
     * Starts a run, waits for it (aborting past the timeout) and reads its dataset.
     * `onStarted` lets the caller record the Apify run ID before polling.
     */
    async run(actorId: string, input: unknown, o: RunOptions, onStarted?: (run: ApifyRun) => Promise<void> | void): Promise<ApifyRunResult> {
      let run = await client.startRun(actorId, input, o);
      await onStarted?.(run);
      const deadline = now() + o.timeoutSec * 1000;
      while (!TERMINAL.has(run.status)) {
        if (now() >= deadline) {
          await client.abortRun(run.id);
          const err = new ApifyError(`Apify run ${run.id} did not finish within ${o.timeoutSec}s and was aborted`, 504, 'APIFY_TIMEOUT');
          (err as ApifyError & { run?: ApifyRun }).run = run;
          throw err;
        }
        // waitForFinish makes this a long poll; the sleep only matters if Apify returns early
        if (pollWaitSec === 0) await sleep(5000);
        run = await client.getRun(run.id);
      }
      if (run.status !== 'SUCCEEDED') {
        const err = new ApifyError(`Apify run ${run.id} ended with status ${run.status}`);
        (err as ApifyError & { run?: ApifyRun }).run = run;
        throw err;
      }
      const items = run.defaultDatasetId ? await client.datasetItems(run.defaultDatasetId, o.maxItems) : [];
      return { run, items };
    },
  };
  return client;
}

export type ApifyClient = ReturnType<typeof createApifyClient>;

/** The client used by the app, configured from env. */
export function defaultApifyClient(): ApifyClient {
  return createApifyClient({ token: env.APIFY_TOKEN, baseUrl: env.APIFY_BASE_URL });
}
