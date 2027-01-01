import { env } from '../../config/env.js';
import { mapRows } from '../../db/mappers.js';
import { query } from '../../db/pool.js';
import { trendsRepo } from '../../db/repos/trends.js';
import { usageRepo } from '../../db/repos/usage.js';
import { getAIProvider, metered } from '../../ai/registry.js';
import type { AIResult, ScoutClusterInput } from '../../ai/AIProvider.js';
import type { ScoutClusterOutput } from '../../ai/schemas.js';
import { childLogger } from '../../lib/logger.js';
import type { Trend, TrendAudio } from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { TrendRequirementsSchema } from '../requirements.js';
import type { ScoutReelRow } from './scoutService.js';

const log = childLogger('scout-clusterer');

export const SCOUT_SOURCE = 'apify_scout';
/** A format needs at least this many supporting Reels to become a draft. */
export const MIN_SUPPORT = 3;
const MAX_FORMATS = 6;
/** Only Reels seen in the last two weeks feed suggestions. */
const FRESH_DAYS = 14;

/**
 * What users could see. Trend `evidence` is returned by the public trends API, so it holds only
 * aggregates and internal row IDs: no captions, usernames or follower counts (plan §1, rule 1).
 */
function evidenceFor(reels: ScoutReelRow[], extra: Record<string, unknown>) {
  const ratios = reels.map((r) => r.viralRatio).filter((v): v is number => v !== null).sort((a, b) => a - b);
  const median = ratios.length ? ratios[Math.floor(ratios.length / 2)] : null;
  return {
    source: SCOUT_SOURCE,
    note: 'Pattern observed in public Reels collected by a third-party service (admin-only scout). Review before publishing.',
    reels: reels.length,
    medianViralRatio: median,
    maxPlays: reels.reduce<number | null>((m, r) => (r.plays !== null && (m === null || r.plays > m) ? r.plays : m), null),
    countries: [...new Set(reels.map((r) => r.country).filter(Boolean))],
    keywords: [...new Set(reels.map((r) => r.keyword).filter(Boolean))],
    observedAt: new Date().toISOString(),
    scoutReelIds: reels.map((r) => r.id),
    ...extra,
  };
}

function topTags(reels: ScoutReelRow[], max = 8): string[] {
  const n = new Map<string, number>();
  for (const r of reels) for (const t of r.hashtags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([t]) => t);
}

/** A sound is only called "trending" when Instagram flagged it in the scouted data; otherwise it's a vibe hint. */
function audioFor(audioId: string | null, reels: ScoutReelRow[]): TrendAudio | null {
  if (!audioId) return null;
  const using = reels.filter((r) => r.audioId === audioId);
  if (!using.length) return null;
  const first = using.find((r) => r.audioTitle) ?? using[0];
  const trending = using.some((r) => r.audioTrending === true);
  return {
    kind: trending ? 'trending_sound' : 'vibe',
    title: first.audioTitle,
    artist: first.audioArtist,
    url: null,
    note: `Used by ${using.length} of the supporting Reels${trending ? ' and flagged trending by Instagram' : ''}. Check it is still available and trending before publishing.`,
  };
}

async function candidateReels(limit: number): Promise<ScoutReelRow[]> {
  const rows = await query(
    `SELECT *, true AS is_viral FROM scout_reels
     WHERE status = 'new' AND is_travel AND viral_ratio >= $1 AND last_seen_at > now() - make_interval(days => $2)
     ORDER BY velocity_rel DESC NULLS LAST, viral_ratio DESC, plays DESC NULLS LAST
     LIMIT $3`,
    [env.SCOUT_VIRAL_RATIO, FRESH_DAYS, limit]
  );
  return mapRows<ScoutReelRow>(rows).map((r) => ({ ...r, plays: r.plays === null ? null : Number(r.plays) }));
}

export interface SuggestResult {
  drafts: Trend[];
  considered: number;
  /** Formats the AI proposed that had too little valid support. */
  dropped: number;
  isMock: boolean;
}

/**
 * Groups this fortnight's viral travel Reels into repeatable formats and saves each as a DRAFT trend
 * (source_provider 'apify_scout'). Drafts only reach users after an admin edits and verifies them.
 * `userId` meters the AI call against that admin's budget; the weekly job passes null and only records usage.
 */
export async function suggestFormats(opts: { userId: string | null; maxReels?: number }): Promise<SuggestResult> {
  const reels = await candidateReels(opts.maxReels ?? env.SCOUT_CLUSTER_MAX_REELS);
  const isMock = getAIProvider().isMock;
  if (reels.length < MIN_SUPPORT) return { drafts: [], considered: reels.length, dropped: 0, isMock };

  const input: ScoutClusterInput = {
    reels: reels.map((r) => ({
      shortcode: r.shortcode,
      caption: r.caption,
      hashtags: r.hashtags,
      durationSec: r.durationSec,
      plays: r.plays,
      viralRatio: r.viralRatio,
      audioId: r.audioId,
      audioTitle: r.audioTitle,
      country: r.country,
      keyword: r.keyword,
    })),
    maxFormats: MAX_FORMATS,
    minSupport: MIN_SUPPORT,
  };
  let res: AIResult<ScoutClusterOutput>;
  if (opts.userId) {
    res = await metered({ userId: opts.userId, tripId: null, operation: 'scout_cluster' }, (p) => p.clusterScoutReels(input));
  } else {
    const p = getAIProvider();
    res = await p.clusterScoutReels(input);
    await usageRepo.record({ userId: null, tripId: null, operation: 'scout_cluster', provider: p.name, model: res.model, ...res.usage });
  }

  const byCode = new Map(reels.map((r) => [r.shortcode, r]));
  const drafts: Trend[] = [];
  const used = new Set<string>();
  let dropped = 0;
  for (const f of res.result.formats) {
    // Only shortcodes we actually sent count: the model can't invent evidence
    const support = [...new Set(f.supporting_shortcodes)].map((c) => byCode.get(c)).filter((r): r is ScoutReelRow => Boolean(r));
    const requirements = TrendRequirementsSchema.safeParse(f.requirements);
    if (support.length < MIN_SUPPORT || !requirements.success) {
      dropped++;
      continue;
    }
    const best = [...support].sort((a, b) => (b.viralRatio ?? 0) - (a.viralRatio ?? 0));
    const trend = await trendsRepo.create({
      userId: null,
      kind: 'verified',
      slug: null,
      title: f.title,
      description: f.description,
      category: f.category,
      format: f.format,
      hookExamples: f.hook_examples,
      structure: f.structure,
      destinations: [],
      tags: topTags(support),
      sourceProvider: SCOUT_SOURCE,
      sourceUrl: best[0].permalink,
      exampleUrls: best.slice(0, 3).map((r) => r.permalink),
      evidence: evidenceFor(support, { confidence: f.confidence, model: res.model, isMock }),
      requirements: requirements.data,
      audio: audioFor(f.audio_id, support),
      pacing: f.pacing,
      textPattern: f.text_pattern,
      // Not verified yet: publishing through the verify flow starts its freshness window
      lastVerifiedAt: null,
      status: 'draft',
      createdBy: null,
    });
    drafts.push(trend);
    for (const r of support) used.add(r.id);
    await query(`UPDATE scout_reels SET status = 'converted', trend_id = COALESCE(trend_id, $2) WHERE id = ANY($1) AND status = 'new'`, [
      support.map((r) => r.id),
      trend.id,
    ]);
  }
  log.info({ considered: reels.length, drafts: drafts.length, dropped, isMock, reelsUsed: used.size }, 'Scout format suggestions');
  return { drafts, considered: reels.length, dropped, isMock };
}

/** Draft trend from one scouted Reel (like the radar's "Create trend"); the admin writes up the format. */
export async function createTrendFromReel(reelId: string, adminId: string): Promise<Trend> {
  const rows = await query('SELECT *, false AS is_viral FROM scout_reels WHERE id = $1', [reelId]);
  if (!rows.length) throw new AppError('Scouted Reel not found', 404, 'NOT_FOUND');
  const r = mapRows<ScoutReelRow>(rows)[0];
  if (r.status === 'converted') throw new AppError('This Reel is already part of a draft trend', 409, 'ALREADY_CONVERTED');
  r.plays = r.plays === null ? null : Number(r.plays);
  const firstLine = (r.caption ?? '').split('\n')[0].trim();
  const trend = await trendsRepo.create({
    userId: null,
    kind: 'verified',
    slug: null,
    title: firstLine ? firstLine.slice(0, 100) : 'Viral travel Reel (scout)',
    description: `Seen at ${r.viralRatio ?? '?'}× its creator's follower count. Describe the format in your own words before publishing.`,
    category: 'cinematic',
    format: 'reel',
    // Captions are someone else's words: kept out of hooks until the admin paraphrases them
    hookExamples: [],
    structure: null,
    destinations: [],
    tags: r.hashtags.slice(0, 10),
    sourceProvider: SCOUT_SOURCE,
    sourceUrl: r.permalink,
    exampleUrls: [r.permalink],
    evidence: evidenceFor([r], {}),
    requirements: {},
    audio: audioFor(r.audioId, [r]),
    lastVerifiedAt: null,
    status: 'draft',
    createdBy: adminId,
  });
  await query("UPDATE scout_reels SET status = 'converted', trend_id = $2 WHERE id = $1", [reelId, trend.id]);
  return trend;
}

/** Draft formats from the scout with the Reels behind them (admin view only). */
export async function listSuggestions(): Promise<Array<{ trend: Trend; reels: ScoutReelRow[] }>> {
  const trends = mapRows<Trend>(
    await query("SELECT * FROM trends WHERE source_provider = $1 AND status = 'draft' ORDER BY discovered_at DESC LIMIT 50", [SCOUT_SOURCE])
  );
  const ids = [...new Set(trends.flatMap((t) => ((t.evidence as { scoutReelIds?: string[] }).scoutReelIds ?? [])))];
  const reels = ids.length
    ? mapRows<ScoutReelRow>(await query('SELECT *, (viral_ratio >= $2) AS is_viral FROM scout_reels WHERE id = ANY($1)', [ids, env.SCOUT_VIRAL_RATIO]))
    : [];
  const byId = new Map(reels.map((r) => [r.id, { ...r, plays: r.plays === null ? null : Number(r.plays) }]));
  return trends.map((trend) => ({
    trend,
    reels: ((trend.evidence as { scoutReelIds?: string[] }).scoutReelIds ?? []).map((id) => byId.get(id)).filter((r): r is ScoutReelRow => Boolean(r)),
  }));
}

export async function scoutCounts() {
  const { actorHealthReport } = await import('./scoutService.js');
  const alerts = (await actorHealthReport()).filter((h) => h.state === 'degraded' || h.state === 'failing').length;
  const row = await query<{ newViral: number; drafts: number }>(
    `SELECT (SELECT count(*)::int FROM scout_reels WHERE status = 'new' AND is_travel AND viral_ratio >= $1) AS "newViral",
            (SELECT count(*)::int FROM trends WHERE source_provider = $2 AND status = 'draft') AS drafts`,
    [env.SCOUT_VIRAL_RATIO, SCOUT_SOURCE]
  );
  return { ...row[0], alerts };
}
