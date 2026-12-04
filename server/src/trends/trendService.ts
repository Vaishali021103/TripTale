import { trendsRepo } from '../db/repos/trends.js';
import { childLogger } from '../lib/logger.js';
import type { Trend } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { EVERGREEN_FORMATS } from './evergreen.js';
import { InstagramGraphProvider } from './InstagramGraphProvider.js';
import { TrendRequirementsSchema, describeRequirements, fulfill, type Footage, type Fulfillment, type TrendRequirements } from './requirements.js';
import type { TrendProvider, TrendQuery } from './TrendProvider.js';

const log = childLogger('trends');

export const trendProviders: TrendProvider[] = [new InstagramGraphProvider()];

export type Freshness = 'fresh' | 'aging' | 'stale' | 'evergreen' | 'concept';

/** Verified trends age out: past expires_at (or ~45 days without re-verification) they are no longer offered. */
export function freshnessOf(t: Pick<Trend, 'kind' | 'lastVerifiedAt'> & { expiresAt?: string | null }, now = Date.now()): Freshness {
  if (t.kind === 'evergreen') return 'evergreen';
  if (t.kind === 'ai_concept') return 'concept';
  if (t.expiresAt && Date.parse(t.expiresAt) <= now) return 'stale';
  if (!t.lastVerifiedAt) return 'stale';
  const days = (now - Date.parse(t.lastVerifiedAt)) / 86_400_000;
  return days <= 14 ? 'fresh' : days <= 45 ? 'aging' : 'stale';
}

export function parseRequirements(t: Pick<Trend, 'requirements'>): TrendRequirements | null {
  if (!t.requirements || Object.keys(t.requirements).length === 0) return null;
  const parsed = TrendRequirementsSchema.safeParse(t.requirements);
  return parsed.success ? parsed.data : null;
}

export function withFreshness(t: Trend) {
  const req = parseRequirements(t);
  return { ...t, freshness: freshnessOf(t), requirementsSummary: req ? describeRequirements(req) : null };
}

export async function seedEvergreenTrends(): Promise<void> {
  // Formats retired from the seed list (renamed/removed) are archived, unless an admin gave them requirements
  await trendsRepo.archiveRetiredSeeds(EVERGREEN_FORMATS.map((f) => f.slug));
  for (const f of EVERGREEN_FORMATS) {
    await trendsRepo.seedFormat({
      userId: null,
      kind: 'evergreen',
      slug: f.slug,
      title: f.title,
      description: f.description,
      category: f.category,
      format: f.format,
      hookExamples: f.hookExamples,
      structure: f.structure,
      destinations: [],
      tags: f.tags,
      sourceProvider: 'evergreen_dataset',
      sourceUrl: null,
      evidence: { note: 'Curated long-standing format. Not a measurement of current popularity.' },
      requirements: f.requirements,
      pacing: f.pacing,
      textPattern: f.textPattern,
      audio: f.audioVibe ? { kind: 'vibe', title: f.audioVibe, artist: null, url: null, note: null } : null,
    });
  }
}

export function liveSourceStatus() {
  return trendProviders.map((p) => ({ id: p.id, label: p.label, available: p.isAvailable() }));
}

/** Pulls observations from configured live providers. They arrive as drafts for an admin to review. */
export async function refreshLiveTrends(q: TrendQuery): Promise<{ added: number; providers: string[] }> {
  const available = trendProviders.filter((p) => p.isAvailable());
  if (!available.length) {
    throw new AppError('No live trend source is configured. Add Instagram Graph API credentials, or curate trends in the admin area.', 503, 'NO_LIVE_TREND_SOURCE');
  }
  let added = 0;
  for (const p of available) {
    try {
      for (const t of await p.fetch(q)) {
        await trendsRepo.upsertBySlug({ ...t, status: 'draft' });
        added++;
      }
    } catch (err) {
      log.warn({ provider: p.id, err: (err as Error).message }, 'Trend provider failed');
    }
  }
  return { added, providers: available.map((p) => p.id) };
}

export interface TrendMatch {
  trend: Trend;
  freshness: Freshness;
  requirements: TrendRequirements | null;
  fulfillment: Fulfillment | null;
}

/**
 * The live library matched against a trip's footage: stale verified trends are dropped, every trend with
 * requirements gets a fulfillment check, and results are ordered verified-first, then by coverage.
 */
export function matchTrends(trends: Trend[], footage: Footage[]): TrendMatch[] {
  return trends
    .map((trend) => {
      const freshness = freshnessOf(trend);
      const requirements = parseRequirements(trend);
      return { trend, freshness, requirements, fulfillment: requirements ? fulfill(requirements, footage) : null };
    })
    .filter((m) => m.freshness !== 'stale')
    .sort((a, b) => {
      const kind = (m: TrendMatch) => (m.trend.kind === 'verified' ? 0 : 1);
      return kind(a) - kind(b) || (b.fulfillment?.coverage ?? 50) - (a.fulfillment?.coverage ?? 50);
    });
}

/** Trends for the strategist: makeable ones (or near-makeable verified trends), capped to keep prompts small. */
export async function trendsForTrip(footage: Footage[], limit = 14): Promise<{ matches: TrendMatch[]; liveAvailable: boolean }> {
  const matches = matchTrends(await trendsRepo.listActive(), footage);
  const usable = matches.filter((m) => !m.fulfillment || m.fulfillment.makeable || (m.trend.kind === 'verified' && m.fulfillment.coverage >= 60));
  return {
    matches: usable.slice(0, limit),
    liveAvailable: usable.some((m) => m.trend.kind === 'verified'),
  };
}
