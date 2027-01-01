import type { Trend } from './types';

/**
 * Plain, checkable reasons a trend is labelled "verified": where it was observed, when it was last
 * checked, and what the numbers were. Wording stays hedged ("seen in", "more plays than") and never
 * says "viral" or predicts reach.
 */
export interface TrendEvidence {
  source: string;
  checkedAt: string | null;
  reasons: string[];
}

const SOURCE_LABELS: Record<string, string> = {
  instagram_graph: 'Instagram hashtag data',
  creator_radar: 'Creator radar (public posts)',
  apify_scout: 'Scan of public travel Reels',
  admin: 'Reviewed by the TripTale team',
  manual: 'Reviewed by the TripTale team',
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const compact = (n: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const times = (n: number) => `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10}×`;

export function trendEvidence(t: Trend): TrendEvidence | null {
  if (t.kind !== 'verified') return null;
  const ev = (t.evidence ?? {}) as Record<string, unknown>;
  const reasons: string[] = [];

  const reels = num(ev.reels);
  const median = num(ev.medianViralRatio);
  const maxPlays = num(ev.maxPlays);
  const outlier = num(ev.outlierRatio);
  const sample = num(ev.sampleSize);

  if (t.sourceProvider === 'apify_scout') {
    if (reels) reasons.push(`Seen in ${reels} public Reel${reels === 1 ? '' : 's'}`);
    if (median) reasons.push(`Typically ${times(median)} more plays than the creator’s followers`);
    if (maxPlays) reasons.push(`Top example: ${compact(maxPlays)} plays`);
  } else if (t.sourceProvider === 'creator_radar') {
    if (outlier) reasons.push(`${times(outlier)} the creator’s usual ${String(ev.baselineMetric ?? 'engagement')}`);
    if (typeof ev.postedAt === 'string') reasons.push(`Posted ${new Date(ev.postedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`);
  } else if (t.sourceProvider === 'instagram_graph') {
    if (sample && typeof ev.hashtag === 'string') reasons.push(`${sample} recent posts in #${ev.hashtag}`);
    if (reels && sample) reasons.push(`${Math.round((reels / sample) * 100)}% of them Reels`);
  }
  const examples = new Set([...(t.sourceUrl ? [t.sourceUrl] : []), ...t.exampleUrls]).size;
  if (!reasons.length && examples) reasons.push(`${examples} example post${examples === 1 ? '' : 's'} linked`);

  const source = SOURCE_LABELS[t.sourceProvider] ?? (ev.curatedBy === 'admin' ? SOURCE_LABELS.admin : 'Checked by the TripTale team');
  const observed = typeof ev.observedAt === 'string' ? ev.observedAt : null;
  return { source, checkedAt: t.lastVerifiedAt ?? observed, reasons: reasons.slice(0, 3) };
}

export function checkedLabel(iso: string | null): string {
  if (!iso) return 'Check date unknown';
  return `Checked ${new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}
