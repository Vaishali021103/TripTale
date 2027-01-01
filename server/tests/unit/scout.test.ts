import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { actorPath, createApifyClient } from '../../src/trends/scout/apifyClient.js';
import { num, shortcodeOf } from '../../src/trends/scout/normalizers/common.js';
import { normalizeReels } from '../../src/trends/scout/normalizers/reels.js';
import { normalizeTrendingAudio } from '../../src/trends/scout/normalizers/trendingAudio.js';
import { actorHealth, audioGrowth, budgetDecision, compareRisingAudio, isTravel, relativeVelocities, velocity, viralRatio } from '../../src/trends/scout/scoring.js';
import { applyOverride, parseOverride } from '../../src/trends/scout/inputOverrides.js';
import { createFakeApify, FAKE_APIFY_BASE } from '../helpers/fakeApify.js';

// SYNTHETIC fixtures written by hand (see tests/fixtures/scout/README.md); replace with real items in phase S0
const fixture = (name: string): unknown[] => JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/scout', name), 'utf8'));
const noSleep = async () => undefined;

describe('scout normalizer helpers', () => {
  it('parses lenient counts', () => {
    expect(num(12)).toBe(12);
    expect(num('9,870')).toBe(9870);
    expect(num('12.3K')).toBe(12300);
    expect(num('1.2M')).toBe(1_200_000);
    expect(num('-5')).toBeNull();
    expect(num('lots')).toBeNull();
    expect(num(-1)).toBeNull();
  });

  it('extracts shortcodes from codes and URLs', () => {
    expect(shortcodeOf('SYNreel0001')).toBe('SYNreel0001');
    expect(shortcodeOf('https://www.instagram.com/reel/SYNreel0101/')).toBe('SYNreel0101');
    expect(shortcodeOf('https://instagram.com/someone/p/SYNreel0102/?igsh=x')).toBe('SYNreel0102');
    expect(shortcodeOf('https://example.com/x')).toBeNull();
  });
});

describe('trending-audio normalizer (synthetic fixtures)', () => {
  it('maps flat camelCase items, skips invalid ones and drops duplicates', () => {
    const { valid, invalid } = normalizeTrendingAudio(fixture('synthetic-trending-audio-flat.json'), { country: 'us' });
    expect(invalid).toBe(3);
    expect(valid.map((a) => a.audioId)).toEqual(['SYN-AUDIO-001', 'SYN-AUDIO-002', 'SYN-AUDIO-003']);
    expect(valid[0]).toEqual({
      audioId: 'SYN-AUDIO-001',
      title: 'Synthetic Sunset Loop',
      artist: 'Fixture Artist',
      country: 'US',
      reelCount: 48210,
      trendingFlag: true,
      exampleShortcodes: ['SYNreel0001', 'SYNreel0002'],
    });
    expect(valid[1]).toMatchObject({ reelCount: 9870, trendingFlag: false, artist: null });
    expect(valid[2]).toMatchObject({ reelCount: 312, trendingFlag: true });
  });

  it('maps nested snake_case items and prefers the item’s own country', () => {
    const { valid, invalid } = normalizeTrendingAudio(fixture('synthetic-trending-audio-nested.json'), { country: 'US' });
    expect(invalid).toBe(0);
    expect(valid[0]).toEqual({
      audioId: 'SYN-AUDIO-101',
      title: 'Fake Fjord Anthem',
      artist: 'Nobody Real',
      country: 'GB',
      reelCount: 12300,
      trendingFlag: true,
      exampleShortcodes: ['SYNreel0101', 'SYNreel0102'],
    });
    expect(valid[1]).toMatchObject({ reelCount: 1_200_000, trendingFlag: false, artist: null });
  });

  it('rejects items with no usable country', () => {
    expect(normalizeTrendingAudio([{ audioId: 'x', title: 'y' }], {}).invalid).toBe(1);
  });

  it('never throws on garbage', () => {
    const garbage = [null, 1, 'x', [], { audioId: {} }, { audioId: 'a'.repeat(500), title: 't' }, { id: 'ok', name: 'Fine' }];
    const r = normalizeTrendingAudio(garbage, { country: 'IN' });
    expect(r.valid).toHaveLength(1);
    expect(r.invalid).toBe(6);
  });
});

describe('reel normalizer (synthetic fixtures)', () => {
  it('maps both naming styles onto one shape', () => {
    const { valid, invalid } = normalizeReels(fixture('synthetic-reels.json'), 'trending', { country: 'ID' });
    expect(invalid).toBe(1);
    expect(valid[0]).toMatchObject({
      shortcode: 'SYNreel0201',
      permalink: 'https://www.instagram.com/reel/SYNreel0201/',
      hashtags: ['bali', 'travel'],
      creatorUsername: 'syn.traveler',
      creatorFollowers: 2100,
      plays: 250000,
      durationSec: 14.5,
      postedAt: '2026-12-28T10:00:00.000Z',
      audio: { id: 'SYN-AUDIO-001', title: 'Synthetic Sunset Loop', artist: 'Fixture Artist', isOriginal: false, trendingFlag: true },
      context: { source: 'trending', country: 'ID' },
    });
    expect(valid[1]).toMatchObject({
      shortcode: 'SYNreel0202',
      creatorUsername: 'syn_roads',
      creatorFollowers: 45000,
      plays: 1_100_000,
      hashtags: ['roadtrip', 'vanlife'],
      postedAt: new Date(1767200000 * 1000).toISOString(),
      audio: null,
    });
  });
});

describe('scout scoring', () => {
  it('computes audio growth against the previous snapshot', () => {
    expect(audioGrowth(150, 100)).toEqual({ growth: 50, growthPct: 50, isNew: false });
    expect(audioGrowth(100, 0)).toEqual({ growth: 100, growthPct: null, isNew: false });
    expect(audioGrowth(100, undefined)).toEqual({ growth: null, growthPct: null, isNew: true });
    expect(audioGrowth(null, 100)).toEqual({ growth: null, growthPct: null, isNew: false });
  });

  it('ranks measured growth first, then the trending flag, then Reel count', () => {
    const a = (growth: number | null, trendingFlag: boolean | null, reelCount: number | null, growthPct: number | null = null) => ({ growth, growthPct, trendingFlag, reelCount });
    const list = [a(null, false, 9_000_000), a(null, true, 10), a(500, false, 1000, 100), a(5000, false, 1_000_000, 0.5), a(500, false, 100_000, 0.5)];
    expect(list.sort(compareRisingAudio)).toEqual([a(5000, false, 1_000_000, 0.5), a(500, false, 1000, 100), a(500, false, 100_000, 0.5), a(null, true, 10), a(null, false, 9_000_000)]);
  });

  it('allows a run only if its cap still fits in the monthly budget', () => {
    expect(budgetDecision(0, 1, 10)).toMatchObject({ allowed: true, remainingUsd: 10 });
    expect(budgetDecision(9, 1, 10)).toMatchObject({ allowed: true, remainingUsd: 1 });
    const no = budgetDecision(9.5, 1, 10);
    expect(no.allowed).toBe(false);
    expect(no.reason).toMatch(/\$9\.50 of \$10\.00/);
    expect(budgetDecision(0, 1, 0).allowed).toBe(false);
  });
});

describe('Apify client (mocked HTTP)', () => {
  it('converts Store IDs to API paths and refuses odd ones', () => {
    expect(actorPath('seemuapps/instagram-trending-reels-audio')).toBe('seemuapps~instagram-trending-reels-audio');
    expect(() => actorPath('../../etc')).toThrow(/Invalid Apify actor ID/);
  });

  it('starts a run with caps, polls until it finishes and reads the dataset', async () => {
    const fake = createFakeApify(() => ({ items: [{ a: 1 }, { a: 2 }, { a: 3 }], polls: 2, usageTotalUsd: 0.042 }));
    const client = createApifyClient({ token: 'test-token', baseUrl: FAKE_APIFY_BASE, fetch: fake.fetch, sleep: noSleep });
    const started: string[] = [];
    const { run, items } = await client.run('me/actor', { country: 'US' }, { maxItems: 2, maxTotalChargeUsd: 1, timeoutSec: 60 }, (r) => {
      started.push(r.id);
    });
    expect(run).toMatchObject({ status: 'SUCCEEDED', usageTotalUsd: 0.042 });
    expect(items).toEqual([{ a: 1 }, { a: 2 }]);
    expect(started).toEqual([run.id]);
    const start = fake.calls[0];
    expect(start.method).toBe('POST');
    expect(start.url).toBe(`${FAKE_APIFY_BASE}/v2/acts/me~actor/runs?maxItems=2&maxTotalChargeUsd=1`);
    expect(start.body).toEqual({ country: 'US' });
    // The token only ever travels in the header
    expect(fake.calls.every((c) => c.auth === 'Bearer test-token' && !c.url.includes('test-token'))).toBe(true);
  });

  it('retries 429 and 5xx with backoff', async () => {
    const waits: number[] = [];
    const fake = createFakeApify(() => ({ items: [], startErrors: [429, 503] }));
    const client = createApifyClient({ token: 'test-token', baseUrl: FAKE_APIFY_BASE, fetch: fake.fetch, sleep: async (ms) => void waits.push(ms) });
    await client.run('me/actor', {}, { maxItems: 5, maxTotalChargeUsd: 1, timeoutSec: 60 });
    expect(fake.calls.filter((c) => c.url.includes('/acts/'))).toHaveLength(3);
    expect(waits).toEqual([1000, 2000]);
  });

  it('does not retry a rejected token', async () => {
    const fake = createFakeApify(() => ({}));
    const client = createApifyClient({ token: 'wrong', baseUrl: FAKE_APIFY_BASE, fetch: fake.fetch, sleep: noSleep });
    await expect(client.run('me/actor', {}, { maxItems: 5, maxTotalChargeUsd: 1, timeoutSec: 60 })).rejects.toMatchObject({ code: 'APIFY_UNAUTHORIZED' });
    expect(fake.calls).toHaveLength(1);
  });

  it('aborts a run that passes the timeout', async () => {
    let t = 0;
    const fake = createFakeApify(() => ({ hang: true }));
    const client = createApifyClient({ token: 'test-token', baseUrl: FAKE_APIFY_BASE, fetch: async (u, i) => ((t += 30_000), fake.fetch(u, i)), sleep: noSleep, now: () => t });
    await expect(client.run('me/actor', {}, { maxItems: 5, maxTotalChargeUsd: 1, timeoutSec: 90 })).rejects.toMatchObject({ code: 'APIFY_TIMEOUT' });
    expect(fake.calls.at(-1)).toMatchObject({ method: 'POST' });
    expect(fake.calls.at(-1)!.url).toMatch(/\/abort$/);
  });

  it('reports a failed run with its cost', async () => {
    const fake = createFakeApify(() => ({ finalStatus: 'FAILED', usageTotalUsd: 0.2 }));
    const client = createApifyClient({ token: 'test-token', baseUrl: FAKE_APIFY_BASE, fetch: fake.fetch, sleep: noSleep });
    await expect(client.run('me/actor', {}, { maxItems: 5, maxTotalChargeUsd: 1, timeoutSec: 60 })).rejects.toMatchObject({
      message: expect.stringMatching(/FAILED/),
      run: { usageTotalUsd: 0.2 },
    });
  });

  it('refuses to call Apify without a token', async () => {
    const fake = createFakeApify(() => ({}));
    const client = createApifyClient({ token: '', baseUrl: FAKE_APIFY_BASE, fetch: fake.fetch, sleep: noSleep });
    await expect(client.startRun('me/actor', {}, { maxItems: 1, maxTotalChargeUsd: 1 })).rejects.toMatchObject({ code: 'SCOUT_NOT_CONFIGURED' });
    expect(fake.calls).toHaveLength(0);
  });
});

describe('scout Reel scoring', () => {
  const NOW = Date.parse('2026-12-31T12:00:00Z');
  const reel = (o: Partial<{ plays: number | null; likes: number | null; creatorFollowers: number | null; postedAt: string | null }>) => ({
    plays: null,
    likes: null,
    creatorFollowers: null,
    postedAt: null,
    ...o,
  });

  it('computes the viral ratio from plays, falling back to likes', () => {
    expect(viralRatio(reel({ plays: 50_000, creatorFollowers: 2_000 }))).toBe(25);
    expect(viralRatio(reel({ likes: 3_000, creatorFollowers: 2_000 }))).toBe(1.5);
    expect(viralRatio(reel({ plays: 50_000 }))).toBeNull();
    expect(viralRatio(reel({ plays: 50_000, creatorFollowers: 0 }))).toBeNull();
  });

  it('computes velocity per hour since posting', () => {
    expect(velocity(reel({ plays: 48_000, postedAt: '2026-12-29T12:00:00Z' }), NOW)).toBe(1000);
    // posted minutes ago: counts as one hour, not a huge spike
    expect(velocity(reel({ plays: 500, postedAt: '2026-12-31T11:55:00Z' }), NOW)).toBe(500);
    expect(velocity(reel({ plays: 500 }), NOW)).toBeNull();
    expect(velocity(reel({ plays: 500, postedAt: '2027-02-01T00:00:00Z' }), NOW)).toBeNull();
  });

  it('ranks velocity against the median of the same run', () => {
    expect(relativeVelocities([100, 200, 300, null])).toEqual([0.5, 1, 1.5, null]);
    expect(relativeVelocities([100, 300])).toEqual([0.5, 1.5]);
    expect(relativeVelocities([null, null])).toEqual([null, null]);
    expect(relativeVelocities([0, 0, 10])).toEqual([null, null, null]);
  });

  it('flags travel Reels by source, hashtags or caption', () => {
    const ctx = (source: 'trending' | 'search') => ({ source });
    expect(isTravel({ hashtags: [], caption: null, context: ctx('search') })).toBe(true);
    expect(isTravel({ hashtags: ['Wanderlust'], caption: null, context: ctx('trending') })).toBe(true);
    expect(isTravel({ hashtags: [], caption: '3 hidden gems in Lisbon', context: ctx('trending') })).toBe(true);
    expect(isTravel({ hashtags: ['gym', 'fitness'], caption: 'leg day routine', context: ctx('trending') })).toBe(false);
  });
});

describe('scout actor health', () => {
  const ok = (total: number, valid: number) => ({ status: 'succeeded' as const, itemsTotal: total, itemsValid: valid, error: null });
  const failed = (error = 'Apify returned 500') => ({ status: 'failed' as const, itemsTotal: 0, itemsValid: 0, error });

  it('is unknown without finished runs', () => {
    expect(actorHealth([])).toEqual({ state: 'unknown', validRate: null, message: null });
    expect(actorHealth([{ status: 'skipped_budget', itemsTotal: 0, itemsValid: 0, error: 'budget' }]).state).toBe('unknown');
  });

  it('is ok when most items are usable, even after one failure', () => {
    expect(actorHealth([failed(), ok(100, 90), ok(100, 95)])).toMatchObject({ state: 'ok', validRate: 0.93 });
  });

  it('flags a probably-broken output format below 50% usable items', () => {
    const h = actorHealth([ok(100, 10), ok(100, 30), ok(100, 40), ok(100, 100)]);
    expect(h).toMatchObject({ state: 'degraded', validRate: 0.27 });
    expect(h.message).toMatch(/27% of recent items were usable/);
  });

  it('flags two failures in a row and two empty runs in a row', () => {
    expect(actorHealth([failed('Actor not found'), failed(), ok(100, 100)])).toMatchObject({ state: 'failing', message: expect.stringMatching(/Actor not found/) });
    expect(actorHealth([ok(0, 0), ok(0, 0), ok(50, 50)])).toMatchObject({ state: 'degraded', message: expect.stringMatching(/no items/) });
  });
});

describe('scout actor input overrides', () => {
  it('fills placeholders, overrides and removes keys', () => {
    const o = parseOverride('X', '{"countryCode":"{country}","country":null,"limit":"{maxItems}","queries":["{keyword}"]}');
    expect(applyOverride({ country: 'US', maxItems: 50, keep: true }, o, { country: 'US', keyword: 'bali' }, 50)).toEqual({
      keep: true,
      maxItems: 50,
      countryCode: 'US',
      limit: 50,
      queries: ['bali'],
    });
    expect(applyOverride({ a: 1 }, null, {}, 5)).toEqual({ a: 1 });
    expect(parseOverride('X', '  ')).toBeNull();
  });

  it('refuses bad JSON and anything that looks like a login', () => {
    expect(() => parseOverride('X', 'nope')).toThrow(/must be a JSON object/);
    expect(() => parseOverride('X', '[1]')).toThrow(/must be a JSON object/);
    expect(() => parseOverride('SCOUT_INPUT_TRENDING_REELS', '{"sessionCookie":"abc"}')).toThrow(/login\/cookie-like keys \(sessionCookie\)/);
    expect(() => parseOverride('X', '{"proxy":{"igLogin":{"password":"x"}}}')).toThrow(/proxy\.igLogin, proxy\.igLogin\.password/);
    expect(parseOverride('X', '{"proxy":{"useApifyProxy":true}}')).toEqual({ proxy: { useApifyProxy: true } });
  });
});
