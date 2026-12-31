import { env } from '../../config/env.js';
import { mapRows } from '../../db/mappers.js';
import { query, queryOne, withTransaction } from '../../db/pool.js';
import { childLogger } from '../../lib/logger.js';
import { ACTORS, type ActorSpec } from './actors.js';
import { suggestFormats, type SuggestResult } from './clusterer.js';
import { applyOverride, OVERRIDE_ENV } from './inputOverrides.js';
import { defaultApifyClient, type ApifyRun } from './apifyClient.js';
import { CountrySchema } from './normalizers/common.js';
import { actorHealth, audioGrowth, budgetDecision, type ActorHealth, compareRisingAudio, isTravel, relativeVelocities, round4, velocity, viralRatio, type BudgetDecision } from './scoring.js';
import type { ScoutBackend } from './ScoutBackend.js';
import type { ScanContext, ScoutAudio, ScoutKind, ScoutReel } from './types.js';

const log = childLogger('scout');

/** Serializes budget checks so two scans can't both take the last of the monthly budget. */
const BUDGET_LOCK = 727_275;
export const SCAN_KINDS = ['trending_audio', 'trending_reels', 'reels_search'] as const satisfies readonly ScoutKind[];
export type ScanKind = (typeof SCAN_KINDS)[number];
export const REEL_STATUSES = ['new', 'reviewed', 'converted', 'ignored'] as const;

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

export interface ScoutReelRow {
  id: string;
  shortcode: string;
  permalink: string;
  caption: string | null;
  hashtags: string[];
  creatorUsername: string | null;
  creatorFollowers: number | null;
  plays: number | null;
  likes: number | null;
  comments: number | null;
  durationSec: number | null;
  postedAt: string | null;
  audioId: string | null;
  audioTitle: string | null;
  audioArtist: string | null;
  audioTrending: boolean | null;
  source: ScoutReel['context']['source'];
  country: string | null;
  keyword: string | null;
  viralRatio: number | null;
  velocity: number | null;
  velocityRel: number | null;
  isTravel: boolean;
  isViral: boolean;
  status: (typeof REEL_STATUSES)[number];
  trendId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface ScanRunSummary {
  runId: string;
  country?: string;
  keyword?: string;
  status: ScoutRun['status'];
  itemsValid: number;
  itemsInvalid: number;
  costUsd: number;
  error?: string;
}

export interface ScanSummary {
  kind: ScanKind;
  skipped?: 'disabled';
  runs: ScanRunSummary[];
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
/** BIGINT columns come back as numbers already (pool type parser); keep nulls as nulls. */
const num0 = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/**
 * Data minimization: scouted Reels not seen for SCOUT_RETENTION_DAYS and audio snapshots older than that
 * are deleted. Run rows (no scraped content, needed for the budget) are kept for a year.
 */
export async function sweepScoutData(days = env.SCOUT_RETENTION_DAYS) {
  const reels = await query('DELETE FROM scout_reels WHERE last_seen_at < now() - make_interval(days => $1) RETURNING id', [days]);
  const audio = await query('DELETE FROM scout_audio_snapshots WHERE observed_at < now() - make_interval(days => $1) RETURNING id', [days]);
  const runs = await query("DELETE FROM scout_runs WHERE started_at < now() - interval '365 days' RETURNING id");
  if (reels.length || audio.length || runs.length) log.info({ reels: reels.length, audio: audio.length, runs: runs.length, days }, 'Swept old scout data');
  return { reels: reels.length, audioSnapshots: audio.length, runs: runs.length };
}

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

/** Upserts Reels by shortcode with their scores. A Reel seen again keeps its review status and first-seen date. */
async function saveReels(runId: string, reels: ScoutReel[], now = Date.now()) {
  const vel = reels.map((r) => velocity(r, now));
  const rel = relativeVelocities(vel);
  for (const [i, r] of reels.entries()) {
    await query(
      `INSERT INTO scout_reels (shortcode, permalink, caption, hashtags, creator_username, creator_followers, plays, likes, comments,
         duration_sec, posted_at, audio_id, audio_title, audio_artist, audio_trending, source, country, keyword,
         viral_ratio, velocity, velocity_rel, is_travel, last_run_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       ON CONFLICT (shortcode) DO UPDATE SET
         caption = EXCLUDED.caption, hashtags = EXCLUDED.hashtags,
         creator_username = COALESCE(EXCLUDED.creator_username, scout_reels.creator_username),
         creator_followers = COALESCE(EXCLUDED.creator_followers, scout_reels.creator_followers),
         plays = COALESCE(EXCLUDED.plays, scout_reels.plays), likes = COALESCE(EXCLUDED.likes, scout_reels.likes),
         comments = COALESCE(EXCLUDED.comments, scout_reels.comments),
         duration_sec = COALESCE(EXCLUDED.duration_sec, scout_reels.duration_sec),
         posted_at = COALESCE(EXCLUDED.posted_at, scout_reels.posted_at),
         audio_id = COALESCE(EXCLUDED.audio_id, scout_reels.audio_id), audio_title = COALESCE(EXCLUDED.audio_title, scout_reels.audio_title),
         audio_artist = COALESCE(EXCLUDED.audio_artist, scout_reels.audio_artist),
         audio_trending = COALESCE(EXCLUDED.audio_trending, scout_reels.audio_trending),
         -- a Reel found by keyword search stays a search result (travel by construction)
         source = CASE WHEN scout_reels.source = 'search' THEN 'search' ELSE EXCLUDED.source END,
         country = COALESCE(EXCLUDED.country, scout_reels.country), keyword = COALESCE(EXCLUDED.keyword, scout_reels.keyword),
         viral_ratio = COALESCE(EXCLUDED.viral_ratio, scout_reels.viral_ratio),
         velocity = COALESCE(EXCLUDED.velocity, scout_reels.velocity), velocity_rel = EXCLUDED.velocity_rel,
         is_travel = scout_reels.is_travel OR EXCLUDED.is_travel,
         last_seen_at = now(), last_run_id = EXCLUDED.last_run_id`,
      [
        r.shortcode, r.permalink, r.caption, r.hashtags, r.creatorUsername, r.creatorFollowers, r.plays, r.likes, r.comments,
        r.durationSec, r.postedAt, r.audio?.id ?? null, r.audio?.title ?? null, r.audio?.artist ?? null, r.audio?.trendingFlag ?? null,
        r.context.source, r.context.country ?? null, r.context.keyword ?? null,
        viralRatio(r), vel[i], rel[i], isTravel(r), runId,
      ]
    );
  }
}

/**
 * One actor run: budget reservation → Apify run → normalize → persist → cost. Never throws: a failure is
 * recorded on the run row so the next country or keyword still runs.
 */
async function scanOne<T>(spec: ActorSpec<T>, ctx: ScanContext, persist: (runId: string, rows: T[]) => Promise<void>): Promise<ScanRunSummary> {
  const actorId = spec.actorId();
  const maxItems = env.SCOUT_MAX_ITEMS_PER_RUN;
  const input = applyOverride(spec.buildInput(ctx, maxItems), env.scoutInputOverrides[spec.key], ctx, maxItems);
  const where = { ...(ctx.country ? { country: ctx.country } : {}), ...(ctx.keyword ? { keyword: ctx.keyword } : {}) };
  const { runId, decision } = await reserveRun(spec.key, actorId, input);
  if (!decision.allowed) {
    log.warn({ kind: spec.key, ...where, spentUsd: decision.spentUsd, budgetUsd: env.SCOUT_MONTHLY_BUDGET_USD }, 'Scout run skipped: monthly budget');
    return { runId, ...where, status: 'skipped_budget', itemsValid: 0, itemsInvalid: 0, costUsd: 0, error: decision.reason };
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
    const { valid, invalid } = spec.normalize(items, ctx);
    await persist(runId, valid);
    const costUsd = costOf(run, true);
    await query(
      `UPDATE scout_runs SET status = 'succeeded', items_total = $2, items_valid = $3, cost_usd = $4, reserved_usd = 0, finished_at = now() WHERE id = $1`,
      [runId, items.length, valid.length, costUsd]
    );
    if (items.length > 0 && valid.length / items.length < 0.5) {
      log.warn({ actorId, ...where, items: items.length, valid: valid.length }, 'Scout actor returned mostly unusable items; its output format may have changed');
    }
    log.info({ kind: spec.key, ...where, items: items.length, valid: valid.length, costUsd }, 'Scout run finished');
    return { runId, ...where, status: 'succeeded', itemsValid: valid.length, itemsInvalid: invalid, costUsd };
  } catch (err) {
    const failedRun = (err as { run?: ApifyRun }).run ?? started;
    const costUsd = costOf(failedRun, Boolean(started));
    const message = (err as Error).message.slice(0, 500);
    await query(
      `UPDATE scout_runs SET status = 'failed', cost_usd = $2, reserved_usd = 0, finished_at = now(), error = $3 WHERE id = $1`,
      [runId, costUsd, message]
    );
    log.warn({ kind: spec.key, ...where, err: message }, 'Scout run failed');
    return { runId, ...where, status: 'failed', itemsValid: 0, itemsInvalid: 0, costUsd, error: message };
  }
}

function cleanCountries(list: string[] | undefined): string[] {
  return [...new Set((list?.length ? list : env.scoutCountries).map((c) => c.trim().toUpperCase()))].filter((c) => CountrySchema.safeParse(c).success);
}

function cleanKeywords(list: string[] | undefined): string[] {
  return [...new Set((list?.length ? list : env.scoutKeywords).map((k) => k.trim().replace(/\s+/g, ' ').toLowerCase()))].filter(
    (k) => k.length >= 2 && k.length <= 80
  );
}

export interface ActorHealthReport extends ActorHealth {
  kind: ScoutKind;
  actorId: string;
  inputOverride: string | null;
  lastRunAt: string | null;
}

/** Health of the actor currently configured for each scan kind (runs of a swapped-out actor don't count). */
export async function actorHealthReport(): Promise<ActorHealthReport[]> {
  const out: ActorHealthReport[] = [];
  for (const kind of SCAN_KINDS) {
    const actorId = ACTORS[kind].actorId();
    const runs = mapRows<{ status: ScoutRun['status']; itemsTotal: number; itemsValid: number; error: string | null; startedAt: string }>(
      await query(
        `SELECT status, items_total, items_valid, error, started_at FROM scout_runs
         WHERE kind = $1 AND actor_id = $2 AND status IN ('succeeded', 'failed') ORDER BY started_at DESC LIMIT 6`,
        [kind, actorId]
      )
    );
    out.push({
      kind,
      actorId,
      inputOverride: env.scoutInputOverrides[kind] ? OVERRIDE_ENV[kind] : null,
      lastRunAt: runs[0]?.startedAt ?? null,
      ...actorHealth(runs),
    });
  }
  return out;
}

export const scoutService = {
  configured: scoutConfigured,

  /** Overrides the data backend (tests, or a future Monid/licensed backend). Pass null to reset. */
  useBackend(b: ScoutBackend | null) {
    backend = b;
  },

  /** Runs one scan. A no-op while the scout is off; one failing country doesn't stop the others. */
  async runScan(kind: ScanKind, params: { countries?: string[]; keywords?: string[] } = {}): Promise<ScanSummary> {
    if (!scoutConfigured()) return { kind, skipped: 'disabled', runs: [] };
    await closeAbandonedRuns();
    const runs: ScanRunSummary[] = [];
    if (kind === 'trending_audio') {
      for (const country of cleanCountries(params.countries)) runs.push(await scanOne(ACTORS.trending_audio, { country }, saveAudioSnapshots));
    } else if (kind === 'trending_reels') {
      for (const country of cleanCountries(params.countries)) runs.push(await scanOne(ACTORS.trending_reels, { country }, (id, rows) => saveReels(id, rows)));
    } else {
      for (const keyword of cleanKeywords(params.keywords)) runs.push(await scanOne(ACTORS.reels_search, { keyword }, (id, rows) => saveReels(id, rows)));
    }
    return { kind, runs };
  },

  /** The weekly job: every scan kind with the default countries and keywords, then the retention sweep. */
  async runWeekly(): Promise<{ scans: ScanSummary[]; suggestions?: Omit<SuggestResult, 'drafts'> & { drafts: number }; swept?: Awaited<ReturnType<typeof sweepScoutData>> }> {
    if (!scoutConfigured()) return { scans: [] };
    const scans: ScanSummary[] = [];
    for (const kind of SCAN_KINDS) scans.push(await this.runScan(kind));
    let suggestions: (Omit<SuggestResult, 'drafts'> & { drafts: number }) | undefined;
    try {
      const s = await suggestFormats({ userId: null });
      suggestions = { ...s, drafts: s.drafts.length };
    } catch (err) {
      // An AI failure must not lose the week's scans; the admin can retry from the Scout tab
      log.warn({ err: (err as Error).message }, 'Scout format suggestions failed');
    }
    return { scans, suggestions, swept: await sweepScoutData() };
  },

  sweep: () => sweepScoutData(),

  async listReels(f: { status?: ScoutReelRow['status'] | 'all'; country?: string; keyword?: string; travel?: boolean; viral?: boolean; limit?: number } = {}): Promise<ScoutReelRow[]> {
    const where: string[] = [];
    const params: unknown[] = [env.SCOUT_VIRAL_RATIO];
    const add = (sql: string, v: unknown) => {
      params.push(v);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (f.status && f.status !== 'all') add('status = ?', f.status);
    if (f.country) add('country = ?', f.country);
    if (f.keyword) add('keyword = ?', f.keyword.toLowerCase());
    if (f.travel !== undefined) add('is_travel = ?', f.travel);
    if (f.viral !== undefined) where.push(f.viral ? 'viral_ratio >= $1' : '(viral_ratio IS NULL OR viral_ratio < $1)');
    params.push(f.limit ?? 100);
    const rows = await query(
      `SELECT *, (viral_ratio IS NOT NULL AND viral_ratio >= $1) AS is_viral FROM scout_reels
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY (viral_ratio IS NOT NULL AND viral_ratio >= $1) DESC, velocity_rel DESC NULLS LAST, viral_ratio DESC NULLS LAST, plays DESC NULLS LAST
       LIMIT $${params.length}`,
      params
    );
    return mapRows<ScoutReelRow>(rows).map((r) => ({ ...r, plays: num0(r.plays), likes: num0(r.likes), comments: num0(r.comments) }));
  },

  async setReelStatus(id: string, status: Exclude<ScoutReelRow['status'], 'converted'>): Promise<boolean> {
    return (await query("UPDATE scout_reels SET status = $2 WHERE id = $1 AND status <> 'converted' RETURNING id", [id, status])).length > 0;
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
      keywords: env.scoutKeywords,
      viralRatio: env.SCOUT_VIRAL_RATIO,
      retentionDays: env.SCOUT_RETENTION_DAYS,
      scanKinds: SCAN_KINDS,
      health: await actorHealthReport(),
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
