/**
 * Outlier detection for the creator radar. A post "outperforms" when its views (or likes, if Meta doesn't
 * return views) reach `ratio`× the creator's median for the same kind of post. Comparing a creator to
 * themself removes follower-count effects: a 3× Reel from a 20k account is as interesting as one from 2M.
 */
export interface RadarPostInput {
  id: string;
  productType: string | null; // REELS | FEED | STORY | AD
  mediaType: string | null; // VIDEO | IMAGE | CAROUSEL_ALBUM
  postedAt: string | null;
  likeCount: number | null;
  viewCount: number | null;
}

export interface OutlierResult {
  id: string;
  metric: 'views' | 'likes' | null;
  value: number | null;
  median: number | null;
  ratio: number | null;
  isOutlier: boolean;
}

export interface OutlierOptions {
  ratio: number;
  /** Ignore posts older than this; trends are about now */
  maxAgeDays?: number;
  /** Need at least this many comparable posts for a trustworthy median */
  minSample?: number;
  now?: number;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const group = (p: RadarPostInput) => (p.productType === 'REELS' ? 'reels' : p.mediaType === 'CAROUSEL_ALBUM' ? 'carousels' : 'posts');

export function findOutliers(posts: RadarPostInput[], opts: OutlierOptions): { results: OutlierResult[]; baseline: Record<string, { metric: 'views' | 'likes'; median: number } | null> } {
  const minSample = opts.minSample ?? 5;
  const maxAgeMs = (opts.maxAgeDays ?? 60) * 86_400_000;
  const now = opts.now ?? Date.now();
  const baseline: Record<string, { metric: 'views' | 'likes'; median: number } | null> = {};

  for (const g of ['reels', 'carousels', 'posts']) {
    const members = posts.filter((p) => group(p) === g);
    const views = members.map((p) => p.viewCount).filter((v): v is number => typeof v === 'number');
    const likes = members.map((p) => p.likeCount).filter((v): v is number => typeof v === 'number');
    // Prefer views (what Reels are ranked on); fall back to likes, which authors can hide
    if (views.length >= minSample) baseline[g] = { metric: 'views', median: median(views)! };
    else if (likes.length >= minSample) baseline[g] = { metric: 'likes', median: median(likes)! };
    else baseline[g] = null;
  }

  const results = posts.map((p): OutlierResult => {
    const b = baseline[group(p)];
    if (!b || b.median <= 0) return { id: p.id, metric: null, value: null, median: null, ratio: null, isOutlier: false };
    const value = b.metric === 'views' ? p.viewCount : p.likeCount;
    if (typeof value !== 'number') return { id: p.id, metric: b.metric, value: null, median: b.median, ratio: null, isOutlier: false };
    const ratio = Math.round((value / b.median) * 100) / 100;
    const recent = p.postedAt ? now - Date.parse(p.postedAt) <= maxAgeMs : false;
    return { id: p.id, metric: b.metric, value, median: b.median, ratio, isOutlier: recent && ratio >= opts.ratio };
  });
  return { results, baseline };
}
