import { trendsRepo } from '../db/repos/trends.js';
import { childLogger } from '../lib/logger.js';
import type { Trend } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { EVERGREEN_FORMATS } from './evergreen.js';
import { InstagramGraphProvider } from './InstagramGraphProvider.js';
import type { TrendProvider, TrendQuery } from './TrendProvider.js';

const log = childLogger('trends');

export const trendProviders: TrendProvider[] = [new InstagramGraphProvider()];

export type Freshness = 'fresh' | 'aging' | 'stale' | 'evergreen' | 'concept';

export function freshnessOf(t: Pick<Trend, 'kind' | 'lastVerifiedAt'>, now = Date.now()): Freshness {
  if (t.kind === 'evergreen') return 'evergreen';
  if (t.kind === 'ai_concept') return 'concept';
  if (!t.lastVerifiedAt) return 'stale';
  const days = (now - Date.parse(t.lastVerifiedAt)) / 86_400_000;
  return days <= 14 ? 'fresh' : days <= 45 ? 'aging' : 'stale';
}

export function withFreshness(t: Trend) {
  return { ...t, freshness: freshnessOf(t) };
}

export async function seedEvergreenTrends(): Promise<void> {
  for (const f of EVERGREEN_FORMATS) {
    await trendsRepo.upsertBySlug({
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
      lastVerifiedAt: null,
    });
  }
}

export function liveSourceStatus() {
  return trendProviders.map((p) => ({ id: p.id, label: p.label, available: p.isAvailable() }));
}

/** Pulls fresh observations from every configured live provider. */
export async function refreshLiveTrends(q: TrendQuery): Promise<{ added: number; providers: string[] }> {
  const available = trendProviders.filter((p) => p.isAvailable());
  if (!available.length) {
    throw new AppError(
      'No live trend source is configured. Add Instagram Graph API credentials, or add trends you have verified yourself.',
      503,
      'NO_LIVE_TREND_SOURCE'
    );
  }
  let added = 0;
  for (const p of available) {
    try {
      for (const t of await p.fetch(q)) {
        await trendsRepo.upsertBySlug(t);
        added++;
      }
    } catch (err) {
      log.warn({ provider: p.id, err: (err as Error).message }, 'Trend provider failed');
    }
  }
  return { added, providers: available.map((p) => p.id) };
}

/** Trends for the strategist: non-stale verified (destination-relevant first) + evergreen formats. */
export async function trendsForTrip(userId: string, destination: string): Promise<{ trends: Trend[]; liveAvailable: boolean }> {
  const all = await trendsRepo.listVisible(userId);
  const dest = destination.toLowerCase();
  const verified = all
    .filter((t) => t.kind === 'verified' && freshnessOf(t) !== 'stale')
    .sort((a, b) => {
      const rel = (t: Trend) => (t.destinations.some((d) => dest && (d.toLowerCase().includes(dest) || dest.includes(d.toLowerCase()))) ? 1 : 0);
      return rel(b) - rel(a);
    })
    .slice(0, 10);
  const evergreen = all.filter((t) => t.kind === 'evergreen');
  return { trends: [...verified, ...evergreen], liveAvailable: verified.length > 0 };
}
