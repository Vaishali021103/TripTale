import { describe, expect, it } from 'vitest';
import { diversePick, type Catalog, type CatalogEntry } from '../../src/strategist/catalog.js';
import { groundClips, humanizeRefs } from '../../src/strategist/grounding.js';
import { scoreIdea } from '../../src/strategist/scoring.js';

const entry = (over: Partial<CatalogEntry>): CatalogEntry => ({
  ref: 'P1',
  mediaId: 'm-photo',
  segmentId: null,
  mediaType: 'photo',
  filename: 'a.jpg',
  category: 'landscape',
  quality: 80,
  openingShot: 50,
  description: 'x',
  potential: [],
  startSec: null,
  endSec: null,
  durationSec: null,
  capturedAt: null,
  ...over,
});

function catalog(entries: CatalogEntry[], videos: CatalogEntry[] = []): Catalog {
  return {
    entries,
    byRef: new Map(entries.map((e) => [e.ref, e])),
    videos: new Map(videos.map((v) => [v.ref, v])),
    text: '',
    stats: { photos: 0, videos: 0, segments: 0, categories: {}, truncated: false },
  };
}

const photo = entry({});
const segment = entry({
  ref: 'V1S2',
  mediaId: 'm-video',
  segmentId: 'seg-2',
  mediaType: 'video',
  filename: 'v.mp4',
  startSec: 18,
  endSec: 25,
  durationSec: 40,
  category: 'water',
});
const wholeVideo = entry({ ref: 'V1', mediaId: 'm-video', mediaType: 'video', filename: 'v.mp4', durationSec: 40 });
const cat = catalog([photo, segment], [wholeVideo]);

const clip = (ref: string, start: number | null = null, end: number | null = null) => ({ ref, start_sec: start, end_sec: end, role: 'hook', note: '' });

describe('groundClips', () => {
  it('drops references that do not exist in the library (no invented files)', () => {
    const r = groundClips({ clips: [clip('P1'), clip('P99'), clip('V7S1')] }, cat);
    expect(r.clips.map((c) => c.mediaId)).toEqual(['m-photo']);
    expect(r.dropped.map((d) => d.ref)).toEqual(['P99', 'V7S1']);
  });

  it('defaults segment clips to the real segment bounds', () => {
    const [c] = groundClips({ clips: [clip('V1S2')] }, cat).clips;
    expect([c.startSec, c.endSec, c.segmentId]).toEqual([18, 25, 'seg-2']);
  });

  it('accepts a tighter in/out point inside the segment', () => {
    const [c] = groundClips({ clips: [clip('V1S2', 19, 23.5)] }, cat).clips;
    expect([c.startSec, c.endSec]).toEqual([19, 23.5]);
  });

  it('rejects in/out points outside the segment and falls back to its bounds', () => {
    const [c] = groundClips({ clips: [clip('V1S2', 2, 60)] }, cat).clips;
    expect([c.startSec, c.endSec]).toEqual([18, 25]);
  });

  it('bounds whole-video references by the real duration', () => {
    const [c] = groundClips({ clips: [clip('v1', 30, 55)] }, cat).clips; // case-insensitive ref, end beyond duration
    expect([c.startSec, c.endSec]).toEqual([0, 40]);
  });

  it('removes duplicate clips and renumbers positions', () => {
    const r = groundClips({ clips: [clip('P1'), clip('P1'), clip('V1S2')] }, cat);
    expect(r.clips.map((c) => c.position)).toEqual([0, 1]);
    expect(r.dropped).toEqual([{ ref: 'P1', reason: 'duplicate clip' }]);
  });

  it('never sets timestamps on photos', () => {
    const [c] = groundClips({ clips: [clip('P1', 1, 4)] }, cat).clips;
    expect([c.startSec, c.endSec]).toEqual([null, null]);
  });
});

describe('scoreIdea', () => {
  const grounded = groundClips({ clips: [clip('P1'), clip('V1S2')] }, cat).clips;
  const base = {
    format: 'reel' as const,
    clips: grounded,
    modelConceptRelevance: 80,
    modelStorytelling: 70,
    trendKind: 'evergreen' as const,
    trendFreshness: 'evergreen' as const,
    otherClipSets: [],
  };

  it('produces a 0-100 score with an explanation for every factor considered', () => {
    const { score, breakdown } = scoreIdea(base);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(100);
    expect(breakdown.explanation.join(' ')).toMatch(/evergreen format/);
    expect(breakdown.explanation.join(' ')).not.toMatch(/views|viral/i);
  });

  it('penalizes ideas without enough clips for their format', () => {
    const few = scoreIdea({ ...base, clips: grounded.slice(0, 1) });
    expect(few.breakdown.clipAvailability).toBe(25);
    expect(few.breakdown.explanation.join(' ')).toMatch(/works best with 4\+/);
  });

  it('rewards fresh verified trends over evergreen and original concepts', () => {
    const verified = scoreIdea({ ...base, trendKind: 'verified', trendFreshness: 'fresh' }).breakdown.trendRelevance;
    const evergreen = scoreIdea(base).breakdown.trendRelevance;
    const original = scoreIdea({ ...base, trendKind: 'ai_concept', trendFreshness: null }).breakdown.trendRelevance;
    expect(verified).toBeGreaterThan(evergreen);
    expect(evergreen).toBeGreaterThan(original);
  });

  it('lowers uniqueness when clips overlap another idea', () => {
    const overlapping = scoreIdea({ ...base, otherClipSets: [new Set(['m-photo', 'seg-2'])] });
    expect(overlapping.breakdown.uniqueness).toBe(0);
  });
});

describe('diversePick', () => {
  it('keeps category diversity when the catalog is capped', () => {
    const items = [
      ...Array.from({ length: 10 }, (_, i) => ({ category: 'mountain', quality: 90 - i })),
      { category: 'food', quality: 40 },
      { category: 'city', quality: 30 },
    ];
    const picked = diversePick(items, 4);
    expect(new Set(picked.map((p) => p.category))).toEqual(new Set(['mountain', 'food', 'city']));
  });
});

describe('humanizeRefs', () => {
  it('replaces internal catalog refs in user-facing text with filenames and timestamps', () => {
    expect(humanizeRefs('Photo P1 pairs well with V1S2.', cat)).toBe('a.jpg pairs well with v.mp4 (00:18-00:25).');
    expect(humanizeRefs('Open on v1 for context', cat)).toBe('Open on v.mp4 for context');
  });

  it('leaves unknown refs and look-alikes inside words alone', () => {
    expect(humanizeRefs('Shot on an MP4 camera, see P99', cat)).toBe('Shot on an MP4 camera, see P99');
  });
});
