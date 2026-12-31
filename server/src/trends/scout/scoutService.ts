import { env } from '../../config/env.js';
import { mapRows } from '../../db/mappers.js';
import { query, queryOne, withTransaction } from '../../db/pool.js';
import { childLogger } from '../../lib/logger.js';
import { ACTORS } from './actors.js';
import { defaultApifyClient, type ApifyRun } from './apifyClient.js';
import { CountrySchema } from './normalizers/common.js';
import { audioGrowth, budgetDecision, compareRisingAudio, round4, type BudgetDecision } from './scoring.js';
import type { ScoutBackend } from './ScoutBackend.js';
import type { ScoutAudio, ScoutKind } from './types.js';

const log = childLogger('scout');

/** Serializes budget checks so two scans can't both take the last of the monthly budget. */
const BUDGET_LOCK = 727_275;
/** Kinds with an end-to-end scan so far (trending Reels and keyword search arrive in phase S2). */
export const SCAN_KINDS = ['trending_audio'] as const satisfies readonly ScoutKind[];
export type ScanKind = (typeof SCAN_KINDS)[number];

export interface ScoutRun {
  id: string;
  kind: ScoutKind;
  actorId: string;
  input: Record<string, unknown>;
  apifyRunId: string | null;
  status: 'running' | 'succeeded' | 'failed' | 'skipped_budget';
  itemsTotal: number;
  itemsValid: number;
  costUsd: number;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
}

export interface RisingAudio {
  audioId: string;
  title: string;
  artist: string | null;
  country: string;
  reelCount: number | null;
  previousReelCount: number | null;
  growth: number | null;
  growthPct: number | null;
  isNew: boolean;
  trendingFlag: boolean | null;
  exampleUrls: string[];
  observedAt: string;
}

export interface ScanSummary {
  kind: ScanKind;
  skipped?: 'disabled';
  runs: Array<{ runId: string; country?: string; status: ScoutRun['status']; itemsValid: number; itemsInvalid: number; costUsd: number; error?: string }>;
}

let backend: ScoutBackend | null = null;

function getBackend(): ScoutBackend {
  return (backend ??= defaultApifyClient());
}

/** Read at call time so the flag can be flipped without a restart in tests. */
export function scoutConfigured(): boolean {
  return env.SCOUT_ENABLED && Boolean(env.APIFY_TOKEN);
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

/** Money spent this calendar month (UTC), plus what running runs have reserved. */
async function committedThisMonth(client?: Parameters<typeof query>[2]): Promise<number> {
  const row = await queryOne<{ committed: string }>(
    `SELECT COALESCE(SUM(CASE WHEN status = 'running' THEN reserved_usd ELSE cost_usd END), 0) AS committed
     FROM scout_runs WHERE started_at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`,
    [],
    client
  );
  return num(row?.committed);
}

/** A worker that died mid-run leaves a 'running' row; charge it its full reservation and close it. */
async function closeAbandonedRuns() {
  await query(
    `UPDATE scout_runs SET status = 'failed', cost_usd = reserved_usd, reserved_usd = 0, finished_at = now(),
       error = 'Abandoned: the worker stopped before the run finished (charged at its cap)'
     WHERE status = 'running' AND started_at < now() - make_interval(secs => $1)`,
    [env.SCOUT_RUN_TIMEOUT_SEC * 2 + 300]
  );
}

/** Budget check and run row in one locked transaction: either a 'running' row with a reservation, or a 'skipped_budget' row. */
async function reserveRun(kind: ScoutKind, actorId: string, input: Record<string, unknown>): Promise<{ runId: string; decision: BudgetDecision }> {
  return withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [BUDGET_LOCK]);
    const decision = budgetDecision(await committedThisMonth(client), env.SCOUT_MAX_USD_PER_RUN, env.SCOUT_MONTHLY_BUDGET_USD);
    const row = await queryOne<{ id: string }>(
      decision.allowed
        ? `INSERT INTO scout_runs (kind, actor_id, input, status, reserved_usd) VALUES ($1, $2, $3, 'running', $4) RETURNING id`
        : `INSERT INTO scout_runs (kind, actor_id, input, status, error, finished_at) VALUES ($1, $2, $3, 'skipped_budget', $4, now()) RETURNING id`,
      [kind, actorId, JSON.stringify(input), decision.allowed ? env.SCOUT_MAX_USD_PER_RUN : decision.reason],
      client
    );
    return { runId: row!.id, decision };
  });
}

async function saveAudioSnapshots(runId: string, audio: ScoutAudio[]) {
  for (const a of audio) {
    await query(
      `INSERT INTO scout_audio_snapshots (audio_id, title, artist, country, reel_count, trending_flag, example_shortcodes, run_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (run_id, audio_id, country) DO NOTHING`,
      [a.audioId, a.title, a.artist, a.country, a.reelCount, a.trendingFlag, a.exampleShortcodes, runId]
    );
  }
}

/** Cost Apify reported, or the per-run cap when it reported none (never under-count spend). */
function costOf(run: ApifyRun | null | undefined, started: boolean): number {
  if (run?.usageTotalUsd !== null && run?.usageTotalUsd !== undefined) return round4(run.usageTotalUsd);
  return started ? env.SCOUT_MAX_USD_PER_RUN : 0;
}

async function scanTrendingAudioCountry(country: string): Promise<ScanSummary['runs'][number]> {
  const spec = ACTORS.trending_audio;
  const actorId = spec.actorId();
  const maxItems = env.SCOUT_MAX_ITEMS_PER_RUN;
  const input = spec.buildInput({ country }, maxItems);
  const { runId, decision } = await reserveRun(spec.key, actorId, input);
  if (!decision.allowed) {
    log.warn({ kind: spec.key, country, spentUsd: decision.spentUsd, budgetUsd: env.SCOUT_MONTHLY_BUDGET_USD }, 'Scout run skipped: monthly budget');
    return { runId, country, status: 'skipped_budget', itemsValid: 0, itemsInvalid: 0, costUsd: 0, error: decision.reason };
  }

  let started: ApifyRun | null = null;
  try {
    const { run, items } = await getBackend().run(
      actorId,
      input,
      { maxItems, maxTotalChargeUsd: env.SCOUT_MAX_USD_PER_RUN, timeoutSec: env.SCOUT_RUN_TIMEOUT_SEC },
      async (r) => {
        started = r;
        await query('UPDATE scout_runs SET apify_run_id = $2 WHERE id = $1', [runId, r.id]);
      }
    );
    const { valid, invalid } = spec.normalize(items, { country });
    await saveAudioSnapshots(runId, valid);
    const costUsd = costOf(run, true);
    await query(
      `UPDATE scout_runs SET status = 'succeeded', items_total = $2, items_valid = $3, cost_usd = $4, reserved_usd = 0, finished_at = now() WHERE id = $1`,
      [runId, items.length, valid.length, costUsd]
    );
    if (items.length > 0 && valid.length / items.length < 0.5) {
      log.warn({ actorId, country, items: items.length, valid: valid.length }, 'Scout actor returned mostly unusable items; its output format may have changed');
    }
    log.info({ kind: spec.key, country, items: items.length, valid: valid.length, costUsd }, 'Scout run finished');
    return { runId, country, status: 'succeeded', itemsValid: valid.length, itemsInvalid: invalid, costUsd };
  } catch (err) {
    const failedRun = (err as { run?: ApifyRun }).run ?? started;
    const costUsd = costOf(failedRun, Boolean(started));
    const message = (err as Error).message.slice(0, 500);
    await query(
      `UPDATE scout_runs SET status = 'failed', cost_usd = $2, reserved_usd = 0, finished_at = now(), error = $3 WHERE id = $1`,
      [runId, costUsd, message]
    );
    log.warn({ kind: spec.key, country, err: message }, 'Scout run failed');
    return { runId, country, status: 'failed', itemsValid: 0, itemsInvalid: 0, costUsd, error: message };
  }
}

export const scoutService = {
  configured: scoutConfigured,

  /** Overrides the data backend (tests, or a future Monid/licensed backend). Pass null to reset. */
  useBackend(b: ScoutBackend | null) {
    backend = b;
  },

  /** Runs one scan. A no-op while the scout is off; one failing country doesn't stop the others. */
  async runScan(kind: ScanKind, params: { countries?: string[] } = {}): Promise<ScanSummary> {
    if (!scoutConfigured()) return { kind, skipped: 'disabled', runs: [] };
    await closeAbandonedRuns();
    const countries = [...new Set((params.countries?.length ? params.countries : env.scoutCountries).map((c) => c.toUpperCase()))].filter(
      (c) => CountrySchema.safeParse(c).success
    );
    const runs: ScanSummary['runs'] = [];
    for (const country of countries) runs.push(await scanTrendingAudioCountry(country));
    return { kind, runs };
  },

  async status() {
    const committed = await committedThisMonth();
    const runs = mapRows<ScoutRun>(
      await query(
        `SELECT id, kind, actor_id, input, apify_run_id, status, items_total, items_valid, cost_usd::float8 AS cost_usd,
           started_at, finished_at, error FROM scout_runs ORDER BY started_at DESC LIMIT 20`
      )
    );
    return {
      enabled: env.SCOUT_ENABLED,
      configured: scoutConfigured(),
      missing: [!env.SCOUT_ENABLED && 'SCOUT_ENABLED', !env.APIFY_TOKEN && 'APIFY_TOKEN'].filter(Boolean),
      budget: {
        monthlyUsd: env.SCOUT_MONTHLY_BUDGET_USD,
        maxPerRunUsd: env.SCOUT_MAX_USD_PER_RUN,
        usedThisMonthUsd: round4(committed),
        remainingUsd: round4(Math.max(0, env.SCOUT_MONTHLY_BUDGET_USD - committed)),
      },
      countries: env.scoutCountries,
      actors: Object.fromEntries(Object.values(ACTORS).map((a) => [a.key, a.actorId()])),
      scanKinds: SCAN_KINDS,
      lastRuns: runs,
    };
  },

  /** Latest snapshot per sound and country, with growth against the snapshot before it. */
  async risingAudio(opts: { country?: string; limit?: number } = {}): Promise<RisingAudio[]> {
    const rows = await query<Record<string, unknown>>(
      `WITH ranked AS (
         SELECT s.*, row_number() OVER (PARTITION BY audio_id, country ORDER BY observed_at DESC, id) AS rn
         FROM scout_audio_snapshots s
         WHERE observed_at > now() - make_interval(days => $1) AND ($2::text IS NULL OR country = $2)
       )
       SELECT l.audio_id, l.title, l.artist, l.country, l.reel_count, l.trending_flag, l.example_shortcodes, l.observed_at,
              p.reel_count AS previous_reel_count, (p.id IS NOT NULL) AS has_previous
       FROM ranked l LEFT JOIN ranked p ON p.audio_id = l.audio_id AND p.country = l.country AND p.rn = 2
       WHERE l.rn = 1`,
      [env.SCOUT_RETENTION_DAYS, opts.country ?? null]
    );
    const list = rows.map((r): RisingAudio => {
      const reelCount = r.reel_count === null ? null : Number(r.reel_count);
      const previous = r.has_previous ? (r.previous_reel_count === null ? null : Number(r.previous_reel_count)) : undefined;
      const g = audioGrowth(reelCount, previous);
      return {
        audioId: String(r.audio_id),
        title: String(r.title),
        artist: (r.artist as string | null) ?? null,
        country: String(r.country),
        reelCount,
        previousReelCount: previous ?? null,
        growth: g.growth,
        growthPct: g.growthPct,
        isNew: g.isNew,
        trendingFlag: (r.trending_flag as boolean | null) ?? null,
        exampleUrls: ((r.example_shortcodes as string[]) ?? []).map((c) => `https://www.instagram.com/reel/${c}/`),
        observedAt: (r.observed_at as Date).toISOString(),
      };
    });
    return list.sort(compareRisingAudio).slice(0, opts.limit ?? 100);
  },
};
