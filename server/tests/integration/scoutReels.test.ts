import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeApify, FAKE_APIFY_BASE, type FakeRunPlan } from '../helpers/fakeApify.js';

const { createApp } = await import('../../src/app.js');
const { env } = await import('../../src/config/env.js');
const { runMigrations } = await import('../../src/db/migrate.js');
const { pool, query } = await import('../../src/db/pool.js');
const { createApifyClient } = await import('../../src/trends/scout/apifyClient.js');
const { scoutService, sweepScoutData } = await import('../../src/trends/scout/scoutService.js');

const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };
const ORIGINAL = { ...env };
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

async function login(email: string) {
  const agent = request.agent(app);
  await agent.post('/api/auth/dev-login').set(CSRF).send({ email });
  return agent;
}

/** SYNTHETIC Reel items in the camelCase style the fixtures use. */
function reelItem(code: string, o: { plays: number; followers: number; hours: number; caption: string; tags?: string[] }) {
  return {
    shortCode: code,
    caption: o.caption,
    hashtags: o.tags,
    ownerUsername: `syn_${code.toLowerCase()}`,
    ownerFollowersCount: o.followers,
    videoPlayCount: o.plays,
    likesCount: Math.round(o.plays / 20),
    commentsCount: 5,
    videoDuration: 12,
    timestamp: hoursAgo(o.hours),
    musicInfo: { audio_id: 'SYN-AUDIO-1', song_name: 'Synthetic loop', artist_name: 'Fixture', is_trending_in_clips: true },
  };
}

const TRENDING: Record<string, unknown[]> = {
  US: [
    // 40× its creator's followers and fresh: viral travel
    reelItem('SYNtrvUS01', { plays: 80_000, followers: 2_000, hours: 20, caption: 'hidden gems in Utah', tags: ['travel'] }),
    // big but ordinary for a huge account, not travel
    reelItem('SYNgymUS02', { plays: 900_000, followers: 3_000_000, hours: 200, caption: 'leg day', tags: ['gym'] }),
    reelItem('SYNfoodUS3', { plays: 30_000, followers: 1_000, hours: 50, caption: 'best tacos ever' }),
  ],
  GB: [reelItem('SYNtrvGB01', { plays: 12_000, followers: 10_000, hours: 30, caption: 'weekend getaway to Bath' })],
};
const SEARCH: Record<string, unknown[]> = {
  'bali travel': [
    reelItem('SYNbali001', { plays: 300_000, followers: 20_000, hours: 72, caption: 'Bali in 15 seconds' }),
    // also trending in the US: one row, kept as a search result
    reelItem('SYNtrvUS01', { plays: 95_000, followers: 2_000, hours: 26, caption: 'hidden gems in Utah', tags: ['travel'] }),
    { caption: 'no shortcode: rejected' },
  ],
  'road trip': [reelItem('SYNroad001', { plays: 4_000, followers: 4_000, hours: 10, caption: 'day 1' })],
};

let plan: (input: Record<string, unknown>) => FakeRunPlan;
let fake: ReturnType<typeof createFakeApify>;

beforeAll(async () => {
  await runMigrations();
  vi.stubGlobal('fetch', async (url: string) => {
    throw new Error(`Unexpected network call in scout test: ${url}`);
  });
});

beforeEach(async () => {
  await query('TRUNCATE users, scout_runs, scout_audio_snapshots, scout_reels RESTART IDENTITY CASCADE');
  Object.assign(env, {
    SCOUT_ENABLED: true,
    APIFY_TOKEN: 'test-token',
    SCOUT_MAX_USD_PER_RUN: 1,
    SCOUT_MONTHLY_BUDGET_USD: 10,
    SCOUT_VIRAL_RATIO: 5,
    scoutCountries: ['US', 'GB'],
    scoutKeywords: ['bali travel', 'road trip'],
  });
  plan = (input) => {
    if (typeof input.query === 'string') return { items: SEARCH[input.query] ?? [], usageTotalUsd: 0.03 };
    if (input.includeExampleReels) return { items: [{ audioId: 'SYN-AUDIO-1', title: 'Synthetic loop', reelCount: 100 }], usageTotalUsd: 0.01 };
    return { items: TRENDING[String(input.country)] ?? [], usageTotalUsd: 0.02 };
  };
  fake = createFakeApify((_actor, input) => plan(input));
  scoutService.useBackend(createApifyClient({ token: 'test-token', baseUrl: FAKE_APIFY_BASE, fetch: fake.fetch, sleep: async () => undefined }));
});

afterEach(() => {
  Object.assign(env, ORIGINAL);
  scoutService.useBackend(null);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await pool.end();
});

describe('trend scout: trending Reels and keyword search', () => {
  it('stores scored Reels from both scans, deduped by shortcode', async () => {
    const t = await scoutService.runScan('trending_reels');
    expect(t.runs.map((r) => [r.country, r.status, r.itemsValid])).toEqual([
      ['US', 'succeeded', 3],
      ['GB', 'succeeded', 1],
    ]);
    const s = await scoutService.runScan('reels_search');
    expect(s.runs.map((r) => [r.keyword, r.status, r.itemsValid, r.itemsInvalid])).toEqual([
      ['bali travel', 'succeeded', 2, 1],
      ['road trip', 'succeeded', 1, 0],
    ]);
    const starts = fake.calls.filter((c) => c.url.includes('/acts/'));
    expect(starts.map((c) => c.url.split('/acts/')[1].split('/')[0])).toEqual([
      'instagram-data-api~instagram-trending-reels-scraper',
      'instagram-data-api~instagram-trending-reels-scraper',
      'memo23~instagram-reels-search-scraper',
      'memo23~instagram-reels-search-scraper',
    ]);

    const rows = await query<Record<string, unknown>>('SELECT * FROM scout_reels ORDER BY shortcode');
    expect(rows).toHaveLength(6);
    const utah = rows.find((r) => r.shortcode === 'SYNtrvUS01')!;
    // Search result updated the metrics, kept the trending country, and marked it as a search hit
    expect(utah).toMatchObject({ source: 'search', country: 'US', keyword: 'bali travel', plays: 95_000, viral_ratio: 47.5, is_travel: true });
    const gym = rows.find((r) => r.shortcode === 'SYNgymUS02')!;
    expect(gym).toMatchObject({ is_travel: false, viral_ratio: 0.3, audio_trending: true, hashtags: ['gym'] });
    expect(rows.find((r) => r.shortcode === 'SYNfoodUS3')).toMatchObject({ is_travel: false, viral_ratio: 30 });
  });

  it('keeps an admin’s review status when a Reel is seen again', async () => {
    await scoutService.runScan('trending_reels', { countries: ['US'] });
    const [row] = await query<{ id: string; first_seen_at: Date }>("SELECT id, first_seen_at FROM scout_reels WHERE shortcode = 'SYNtrvUS01'");
    expect(await scoutService.setReelStatus(row.id, 'ignored')).toBe(true);
    await scoutService.runScan('trending_reels', { countries: ['US'] });
    const [again] = await query<{ status: string; first_seen_at: Date; last_seen_at: Date }>("SELECT * FROM scout_reels WHERE id = $1", [row.id]);
    expect(again.status).toBe('ignored');
    expect(again.first_seen_at.toISOString()).toBe(row.first_seen_at.toISOString());
    expect(again.last_seen_at.getTime()).toBeGreaterThanOrEqual(row.first_seen_at.getTime());
  });

  it('lists viral travel Reels first and filters for the admin', async () => {
    await scoutService.runScan('trending_reels');
    await scoutService.runScan('reels_search');
    const admin = await login('admin@test.dev');

    const viralTravel = (await admin.get('/api/admin/scout/reels?travel=true&viral=true')).body;
    expect(viralTravel.viralRatio).toBe(5);
    expect(viralTravel.reels.map((r: { shortcode: string }) => r.shortcode).sort()).toEqual(['SYNbali001', 'SYNtrvUS01']);
    expect(viralTravel.reels[0]).toMatchObject({ isViral: true, isTravel: true, permalink: expect.stringMatching(/^https:\/\/www\.instagram\.com\/reel\//) });

    const all = (await admin.get('/api/admin/scout/reels')).body.reels as Array<{ shortcode: string; isViral: boolean }>;
    expect(all).toHaveLength(6);
    // viral ones come before the rest
    const firstNonViral = all.findIndex((r) => !r.isViral);
    expect(all.slice(firstNonViral).every((r) => !r.isViral)).toBe(true);

    const gb = (await admin.get('/api/admin/scout/reels?country=gb')).body.reels;
    expect(gb.map((r: { shortcode: string }) => r.shortcode)).toEqual(['SYNtrvGB01']);
    const road = (await admin.get('/api/admin/scout/reels?keyword=road%20trip')).body.reels;
    expect(road.map((r: { shortcode: string }) => r.shortcode)).toEqual(['SYNroad001']);

    const id = all[0] as unknown as { id: string };
    expect((await admin.patch(`/api/admin/scout/reels/${id.id}`).set(CSRF).send({ status: 'reviewed' })).status).toBe(200);
    expect((await admin.get('/api/admin/scout/reels?status=reviewed')).body.reels).toHaveLength(1);
    expect((await admin.get('/api/admin/scout/reels')).body.reels).toHaveLength(5);
    expect((await admin.patch(`/api/admin/scout/reels/${id.id}`).set(CSRF).send({ status: 'converted' })).status).toBe(400);
    expect((await admin.get('/api/admin/scout/reels?viral=maybe')).status).toBe(400);

    const user = await login('someone@test.dev');
    expect((await user.get('/api/admin/scout/reels')).status).toBe(403);
    expect((await user.patch(`/api/admin/scout/reels/${id.id}`).set(CSRF).send({ status: 'ignored' })).status).toBe(403);
  });

  it('one failing keyword does not stop the others', async () => {
    plan = (input) => (input.query === 'bali travel' ? { finalStatus: 'FAILED', usageTotalUsd: 0.04 } : { items: SEARCH[String(input.query)] ?? [], usageTotalUsd: 0.03 });
    const s = await scoutService.runScan('reels_search');
    expect(s.runs.map((r) => [r.keyword, r.status, r.costUsd])).toEqual([
      ['bali travel', 'failed', 0.04],
      ['road trip', 'succeeded', 0.03],
    ]);
  });
});

describe('trend scout: weekly job and retention', () => {
  it('runs every scan kind within the budget', async () => {
    const r = await scoutService.runWeekly();
    expect(r.scans.map((s) => [s.kind, s.runs.length])).toEqual([
      ['trending_audio', 2],
      ['trending_reels', 2],
      ['reels_search', 2],
    ]);
    const status = await scoutService.status();
    expect(status.budget.usedThisMonthUsd).toBe(0.12);
    expect(r.swept).toEqual({ reels: 0, audioSnapshots: 0, runs: 0 });
  });

  it('stops spending once the monthly budget is reached', async () => {
    Object.assign(env, { SCOUT_MONTHLY_BUDGET_USD: 3 });
    // No reported cost: each run is charged at its $1 cap, so only 3 of 6 runs fit
    plan = () => ({ items: [], usageTotalUsd: null });
    const r = await scoutService.runWeekly();
    expect(r.scans.flatMap((s) => s.runs.map((x) => x.status))).toEqual(['succeeded', 'succeeded', 'succeeded', 'skipped_budget', 'skipped_budget', 'skipped_budget']);
  });

  it('is a no-op while the scout is off', async () => {
    env.SCOUT_ENABLED = false;
    expect(await scoutService.runWeekly()).toEqual({ scans: [] });
    expect(fake.calls).toHaveLength(0);
  });

  it('deletes Reels and audio snapshots older than the retention window', async () => {
    await scoutService.runScan('trending_reels', { countries: ['US'] });
    await scoutService.runScan('trending_audio', { countries: ['US'] });
    await query("UPDATE scout_reels SET last_seen_at = now() - interval '61 days' WHERE shortcode <> 'SYNtrvUS01'");
    await query("UPDATE scout_audio_snapshots SET observed_at = now() - interval '61 days'");
    await query("UPDATE scout_runs SET started_at = now() - interval '400 days' WHERE kind = 'trending_audio'");
    // works with the scout switched off: data never outlives the window
    env.SCOUT_ENABLED = false;
    expect(await sweepScoutData()).toEqual({ reels: 2, audioSnapshots: 1, runs: 1 });
    expect((await query('SELECT shortcode FROM scout_reels')).map((r) => r.shortcode)).toEqual(['SYNtrvUS01']);
  });
});

describe('trend scout: hardening (S4)', () => {
  it('flags a broken actor without affecting the other scans', async () => {
    // The trending-Reels actor changed its output format: items no longer have shortcodes
    const base = plan;
    plan = (input) =>
      input.includeExampleReels || typeof input.query === 'string'
        ? base(input)
        : { items: [{ id: 1, renamedEverything: true }, { id: 2 }, { id: 3 }, ...(TRENDING[String(input.country)] ?? []).slice(0, 1)], usageTotalUsd: 0.02 };
    await scoutService.runWeekly();
    await scoutService.runWeekly();

    const admin = await login('admin@test.dev');
    const status = (await admin.get('/api/admin/scout')).body;
    const byKind = Object.fromEntries(status.health.map((h: { kind: string }) => [h.kind, h]));
    expect(byKind.trending_reels).toMatchObject({ state: 'degraded', validRate: 0.25, actorId: 'instagram-data-api/instagram-trending-reels-scraper' });
    expect(byKind.trending_reels.message).toMatch(/output format has probably changed/);
    expect(byKind.trending_audio).toMatchObject({ state: 'ok', validRate: 1 });
    expect(byKind.reels_search).toMatchObject({ state: 'ok' });
    // Other scans still stored their data
    expect((await query('SELECT * FROM scout_audio_snapshots')).length).toBeGreaterThan(0);
    expect((await query("SELECT * FROM scout_reels WHERE source = 'search'")).length).toBe(3);
    expect((await admin.get('/api/admin/overview')).body.scout).toMatchObject({ configured: true, alerts: 1 });

    // Swapping the actor via env starts its health afresh
    env.SCOUT_ACTOR_TRENDING_REELS = 'someone-else/instagram-trending-reels';
    const swapped = (await admin.get('/api/admin/scout')).body.health.find((h: { kind: string }) => h.kind === 'trending_reels');
    expect(swapped).toMatchObject({ state: 'unknown', actorId: 'someone-else/instagram-trending-reels' });
    expect((await admin.get('/api/admin/overview')).body.scout.alerts).toBe(0);
  });

  it('flags an actor whose last two runs failed', async () => {
    plan = (input) => (typeof input.query === 'string' ? { finalStatus: 'FAILED', usageTotalUsd: 0.01 } : { items: [], usageTotalUsd: 0.01 });
    await scoutService.runScan('reels_search');
    const report = (await scoutService.status()).health.find((h) => h.kind === 'reels_search')!;
    expect(report.state).toBe('failing');
  });

  it('sends input overrides to the actor', async () => {
    env.scoutInputOverrides = { ...env.scoutInputOverrides, trending_reels: { countryCode: '{country}', country: null, resultsLimit: '{maxItems}' } };
    await scoutService.runScan('trending_reels', { countries: ['GB'] });
    const start = fake.calls.find((c) => c.url.includes('/acts/'))!;
    expect(start.body).toEqual({ maxItems: 150, countryCode: 'GB', resultsLimit: 150 });
    const status = await scoutService.status();
    expect(status.health.find((h) => h.kind === 'trending_reels')!.inputOverride).toBe('SCOUT_INPUT_TRENDING_REELS');
  });
});
