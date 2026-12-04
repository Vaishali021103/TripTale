import { describe, expect, it } from 'vitest';
import { EVERGREEN_FORMATS } from '../../src/trends/evergreen.js';
import { normalizeUsername, parseDiscovery } from '../../src/trends/radar/businessDiscovery.js';
import { findOutliers, median } from '../../src/trends/radar/outliers.js';
import { TrendRequirementsSchema, describeRequirements, fulfill, type Footage } from '../../src/trends/requirements.js';
import { freshnessOf, matchTrends } from '../../src/trends/trendService.js';
import type { Trend } from '../../src/types/domain.js';

const shot = (ref: string, over: Partial<Footage> = {}): Footage => ({
  ref,
  mediaType: 'video',
  category: 'mountain',
  description: 'snowy peaks',
  potential: [],
  tags: [],
  quality: 70,
  hook: 50,
  crop9x16: 100,
  energy: 'gentle',
  loopable: false,
  emotion: 'awe',
  peoplePresent: false,
  ...over,
});

describe('fulfill (trend requirements vs. a trip’s footage)', () => {
  const req = TrendRequirementsSchema.parse({
    formats: ['reel'],
    clips: { min: 3, ideal: 5 },
    needs: [
      { need: 'reveal', min: 1 },
      { need: 'walking', min: 2 },
    ],
    vertical: true,
  });

  it('is makeable when every need and the clip count are met, and suggests the strongest clips', () => {
    const footage = [
      shot('V1S1', { description: 'drone reveal of the valley', hook: 90 }),
      shot('V1S2', { description: 'walking along the lake' }),
      shot('V2S1', { description: 'pov walking through old town', category: 'street' }),
      shot('P1', { mediaType: 'photo' }),
    ];
    const f = fulfill(req, footage);
    expect(f.makeable).toBe(true);
    expect(f.coverage).toBe(100);
    expect(f.missing).toEqual([]);
    expect(f.suggestedRefs[0]).toBe('V1S1');
    expect(f.needs.find((n) => n.need === 'walking')).toMatchObject({ have: 2, ok: true });
  });

  it('explains what is missing and reports partial coverage', () => {
    const f = fulfill(req, [shot('V1S1', { description: 'walking on a trail' }), shot('P1')]);
    expect(f.makeable).toBe(false);
    expect(f.missing.join(' | ')).toMatch(/reveal/);
    expect(f.missing.join(' | ')).toMatch(/2× walking .*\(have 1\)/);
    expect(f.coverage).toBeGreaterThan(0);
    expect(f.coverage).toBeLessThan(100);
  });

  it('excludes clips a vertical crop would ruin when the format needs 9:16', () => {
    const footage = [shot('A', { description: 'drone reveal', crop9x16: 30 }), shot('B', { description: 'walking' }), shot('C', { description: 'walking' })];
    const f = fulfill(req, footage);
    expect(f.needs.find((n) => n.need === 'reveal')!.ok).toBe(false);
    expect(f.usableClips).toBe(2);
  });

  it('respects photo-only / video-only formats', () => {
    const photos = TrendRequirementsSchema.parse({ formats: ['carousel'], clips: { min: 2, ideal: 3 }, media: 'photo' });
    expect(fulfill(photos, [shot('V1'), shot('V2')]).makeable).toBe(false);
    expect(fulfill(photos, [shot('P1', { mediaType: 'photo' }), shot('P2', { mediaType: 'photo' })]).makeable).toBe(true);
  });

  it('describes requirements in one line', () => {
    expect(describeRequirements(req)).toBe('reel · 3-5 clips · needs reveal, walking×2 · 9:16-safe');
  });
});

describe('seed library', () => {
  it('has 30+ formats covering Reels, carousels, Stories and posts, all with valid requirements', () => {
    expect(EVERGREEN_FORMATS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(EVERGREEN_FORMATS.map((f) => f.slug)).size).toBe(EVERGREEN_FORMATS.length);
    for (const f of EVERGREEN_FORMATS) expect(TrendRequirementsSchema.safeParse(f.requirements).success, f.slug).toBe(true);
    const formats = new Set(EVERGREEN_FORMATS.map((f) => f.format));
    for (const fmt of ['reel', 'carousel', 'story', 'post']) expect(formats.has(fmt as never)).toBe(true);
  });

  it('never calls an evergreen format "trending" or "viral"', () => {
    for (const f of EVERGREEN_FORMATS) expect(`${f.title} ${f.description}`).not.toMatch(/\b(trending|viral)\b/i);
  });
});

describe('freshness and matching', () => {
  const base = { kind: 'verified' as const, lastVerifiedAt: new Date().toISOString() };
  it('treats verified trends past their expiry as stale', () => {
    expect(freshnessOf({ ...base, expiresAt: new Date(Date.now() + 86_400_000).toISOString() })).toBe('fresh');
    expect(freshnessOf({ ...base, expiresAt: new Date(Date.now() - 1000).toISOString() })).toBe('stale');
  });

  it('drops stale trends and ranks verified before evergreen', () => {
    const t = (id: string, over: Partial<Trend>): Trend =>
      ({ id, kind: 'evergreen', lastVerifiedAt: null, expiresAt: null, requirements: {}, ...over }) as Trend;
    const matches = matchTrends(
      [
        t('ever', {}),
        t('live', { kind: 'verified', lastVerifiedAt: new Date().toISOString() }),
        t('old', { kind: 'verified', lastVerifiedAt: new Date().toISOString(), expiresAt: new Date(Date.now() - 1).toISOString() }),
      ],
      []
    );
    expect(matches.map((m) => m.trend.id)).toEqual(['live', 'ever']);
  });
});

describe('creator radar: outliers', () => {
  const now = Date.parse('2026-12-04T00:00:00Z');
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
  const reel = (id: string, views: number | null, likes: number, age = 3) => ({ id, productType: 'REELS', mediaType: 'VIDEO', postedAt: daysAgo(age), viewCount: views, likeCount: likes });

  it('computes medians', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('flags a Reel at 3× the creator’s own median views', () => {
    const posts = [reel('a', 10_000, 500), reel('b', 12_000, 600), reel('c', 9_000, 400), reel('d', 11_000, 550), reel('e', 45_000, 2_000)];
    const { results, baseline } = findOutliers(posts, { ratio: 3, now });
    expect(baseline.reels).toEqual({ metric: 'views', median: 11_000 });
    expect(results.filter((r) => r.isOutlier).map((r) => r.id)).toEqual(['e']);
    expect(results.find((r) => r.id === 'e')!.ratio).toBeCloseTo(4.09, 1);
  });

  it('falls back to likes when Meta returns no views, and ignores old posts', () => {
    const posts = [reel('a', null, 100), reel('b', null, 120), reel('c', null, 90), reel('d', null, 110), reel('e', null, 600), reel('old', null, 900, 200)];
    const { results, baseline } = findOutliers(posts, { ratio: 3, now });
    expect(baseline.reels?.metric).toBe('likes');
    expect(results.filter((r) => r.isOutlier).map((r) => r.id)).toEqual(['e']);
  });

  it('refuses to judge with too few posts', () => {
    const { results } = findOutliers([reel('a', 100, 1), reel('b', 1_000_000, 1)], { ratio: 3, now });
    expect(results.every((r) => !r.isOutlier)).toBe(true);
  });
});

describe('creator radar: Business Discovery parsing', () => {
  it('normalizes usernames and profile links', () => {
    expect(normalizeUsername('@Some.Creator_1')).toBe('some.creator_1');
    expect(normalizeUsername('https://www.instagram.com/wanderer/reels/')).toBe('wanderer');
    expect(normalizeUsername('not a username!')).toBeNull();
  });

  it('parses the documented response shape', () => {
    const c = parseDiscovery('wanderer', {
      business_discovery: {
        followers_count: 52000,
        media_count: 310,
        media: { data: [{ id: '1', media_product_type: 'REELS', media_type: 'VIDEO', like_count: 900, comments_count: 12, view_count: 40000, timestamp: '2026-12-01T10:00:00+0000', permalink: 'https://www.instagram.com/reel/x/' }] },
      },
      id: '17841400000',
    });
    expect(c).toMatchObject({ followersCount: 52000, mediaCount: 310 });
    expect(c.media[0]).toMatchObject({ productType: 'REELS', viewCount: 40000, likeCount: 900 });
  });

  it('reports accounts without public business data', () => {
    expect(() => parseDiscovery('private', { id: '1' })).toThrow(/No public business data/);
  });
});
