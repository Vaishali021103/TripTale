import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeApify, FAKE_APIFY_BASE, type FakeRunPlan } from '../helpers/fakeApify.js';

// Queueing needs Redis; the route test only checks what would be queued
const scoutScan = vi.fn(async (job: unknown) => ({ id: `scout-${(job as { kind: string }).kind}-today` }));
vi.mock('../../src/jobs/queues.js', async (orig) => {
  const actual = await orig<typeof import('../../src/jobs/queues.js')>();
  return { ...actual, enqueue: { ...actual.enqueue, scoutScan } };
});

const { createApp } = await import('../../src/app.js');
const { env } = await import('../../src/config/env.js');
const { runMigrations } = await import('../../src/db/migrate.js');
const { pool, query } = await import('../../src/db/pool.js');
const { createApifyClient } = await import('../../src/trends/scout/apifyClient.js');
const { scoutService } = await import('../../src/trends/scout/scoutService.js');

const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };
const ORIGINAL = { ...env };

async function login(email: string) {
  const agent = request.agent(app);
  await agent.post('/api/auth/dev-login').set(CSRF).send({ email });
  return agent;
}

/** SYNTHETIC actor output: sound i in a country has `base * (i + 1)` Reels. */
function audioItems(country: string, base: number) {
  return [1, 2, 3].map((i) => ({
    audioId: `SYN-${i}`,
    title: `Synthetic sound ${i}`,
    artist: i === 3 ? null : 'Fixture Artist',
    reelCount: base * i + (country === 'GB' ? 7 : 0),
    isTrending: i === 1,
    exampleReels: [{ shortcode: `SYN${country}reel${i}` }],
  }));
}

let plan: (country: string) => FakeRunPlan;
let fake: ReturnType<typeof createFakeApify>;

function useFake() {
  fake = createFakeApify((_actor, input) => plan(String(input.country)));
  scoutService.useBackend(createApifyClient({ token: 'test-token', baseUrl: FAKE_APIFY_BASE, fetch: fake.fetch, sleep: async () => undefined }));
}

beforeAll(async () => {
  await runMigrations();
  // Fail loudly if anything tries the network outside the fake
  vi.stubGlobal('fetch', async (url: string) => {
    throw new Error(`Unexpected network call in scout test: ${url}`);
  });
});

beforeEach(async () => {
  await query('TRUNCATE users, scout_runs, scout_audio_snapshots, scout_reels RESTART IDENTITY CASCADE');
  Object.assign(env, { SCOUT_ENABLED: true, APIFY_TOKEN: 'test-token', SCOUT_MAX_USD_PER_RUN: 1, SCOUT_MONTHLY_BUDGET_USD: 10, scoutCountries: ['US', 'GB', 'IN'] });
  plan = (country) => ({ items: audioItems(country, 100), usageTotalUsd: 0.05 });
  useFake();
  scoutScan.mockClear();
});

afterEach(() => {
  Object.assign(env, ORIGINAL);
  scoutService.useBackend(null);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await pool.end();
});

describe('trend scout: off by default', () => {
  it('does nothing and calls nobody while disabled', async () => {
    env.SCOUT_ENABLED = false;
    expect(await scoutService.runScan('trending_audio')).toEqual({ kind: 'trending_audio', skipped: 'disabled', runs: [] });
    expect(fake.calls).toHaveLength(0);
    expect((await query('SELECT * FROM scout_runs')).length).toBe(0);

    const admin = await login('admin@test.dev');
    const run = await admin.post('/api/admin/scout/run').set(CSRF).send({ kind: 'trending_audio' });
    expect(run.status).toBe(503);
    expect(scoutScan).not.toHaveBeenCalled();
    expect((await admin.get('/api/admin/scout')).body).toMatchObject({ enabled: false, configured: false, missing: ['SCOUT_ENABLED'] });
  });

  it('stays off with SCOUT_ENABLED but no token', async () => {
    env.APIFY_TOKEN = '';
    expect((await scoutService.runScan('trending_audio')).skipped).toBe('disabled');
    expect(fake.calls).toHaveLength(0);
  });
});

describe('trend scout: trending-audio scan end to end (mocked Apify HTTP)', () => {
  it('stores rising audio for 3 countries, records cost, and measures growth on the next scan', async () => {
    const first = await scoutService.runScan('trending_audio');
    expect(first.runs.map((r) => [r.country, r.status, r.itemsValid, r.costUsd])).toEqual([
      ['US', 'succeeded', 3, 0.05],
      ['GB', 'succeeded', 3, 0.05],
      ['IN', 'succeeded', 3, 0.05],
    ]);
    // Each run was started with the per-run cost cap and item limit
    const starts = fake.calls.filter((c) => c.url.includes('/acts/'));
    expect(starts).toHaveLength(3);
    expect(starts[0].url).toContain('/v2/acts/seemuapps~instagram-trending-reels-audio/runs?maxItems=150&maxTotalChargeUsd=1');
    const runs = await query<{ apify_run_id: string; status: string; cost_usd: string; reserved_usd: string; items_total: number }>('SELECT * FROM scout_runs ORDER BY started_at');
    expect(runs.every((r) => r.apify_run_id && r.status === 'succeeded' && Number(r.cost_usd) === 0.05 && Number(r.reserved_usd) === 0)).toBe(true);

    // Next week: sound 3 grew the most in the US
    plan = (country) => ({
      items: audioItems(country, 100).map((a) => (country === 'US' && a.audioId === 'SYN-3' ? { ...a, reelCount: 900 } : { ...a, reelCount: a.reelCount + 10 })),
      usageTotalUsd: 0.05,
    });
    await scoutService.runScan('trending_audio', { countries: ['us'] });

    const admin = await login('admin@test.dev');
    const res = await admin.get('/api/admin/scout/audio?country=us');
    expect(res.status).toBe(200);
    const audio = res.body.audio as Array<Record<string, unknown>>;
    expect(audio.map((a) => [a.audioId, a.reelCount, a.previousReelCount, a.growth])).toEqual([
      ['SYN-3', 900, 300, 600],
      ['SYN-1', 110, 100, 10],
      ['SYN-2', 210, 200, 10],
    ]);
    expect(audio[0]).toMatchObject({ country: 'US', growthPct: 200, isNew: false, exampleUrls: ['https://www.instagram.com/reel/SYNUSreel3/'] });

    // Countries scanned once have no history yet: ranked by Instagram's trending flag, then Reel count
    const gb = (await admin.get('/api/admin/scout/audio?country=GB')).body.audio as Array<Record<string, unknown>>;
    expect(gb.map((a) => [a.audioId, a.isNew, a.growth])).toEqual([
      ['SYN-1', true, null],
      ['SYN-3', true, null],
      ['SYN-2', true, null],
    ]);

    const status = (await admin.get('/api/admin/scout')).body;
    expect(status).toMatchObject({ enabled: true, configured: true, budget: { monthlyUsd: 10, usedThisMonthUsd: 0.2, remainingUsd: 9.8 } });
    expect(status.lastRuns).toHaveLength(4);
    expect(JSON.stringify(status)).not.toContain('test-token');
  });

  it('skips and logs a run that could go past the monthly budget', async () => {
    Object.assign(env, { SCOUT_MONTHLY_BUDGET_USD: 2.5 });
    // Apify reports no cost: the run is charged at its cap so spend is never under-counted
    plan = (country) => ({ items: audioItems(country, 100), usageTotalUsd: null });
    const r = await scoutService.runScan('trending_audio');
    expect(r.runs.map((x) => x.status)).toEqual(['succeeded', 'succeeded', 'skipped_budget']);
    expect(r.runs[2].error).toMatch(/Monthly scout budget: \$2\.00 of \$2\.50/);
    expect(fake.calls.filter((c) => c.url.includes('/acts/'))).toHaveLength(2);
    const skipped = await query<{ status: string; cost_usd: string; finished_at: Date }>("SELECT * FROM scout_runs WHERE status = 'skipped_budget'");
    expect(skipped).toHaveLength(1);
    expect(Number(skipped[0].cost_usd)).toBe(0);
    expect(skipped[0].finished_at).toBeInstanceOf(Date);
  });

  it('does not let concurrent scans overshoot the budget', async () => {
    Object.assign(env, { SCOUT_MONTHLY_BUDGET_USD: 1 });
    const [a, b] = await Promise.all([scoutService.runScan('trending_audio', { countries: ['US'] }), scoutService.runScan('trending_audio', { countries: ['GB'] })]);
    expect([a.runs[0].status, b.runs[0].status].sort()).toEqual(['skipped_budget', 'succeeded']);
  });

  it('keeps going when one actor run fails or returns garbage', async () => {
    plan = (country) =>
      country === 'US'
        ? { finalStatus: 'FAILED', usageTotalUsd: 0.02 }
        : country === 'GB'
          ? { items: [{ nonsense: true }, 42, null, { audioId: 'SYN-OK', title: 'Only good one' }], usageTotalUsd: 0.01 }
          : { items: audioItems(country, 50), usageTotalUsd: 0.05 };
    const r = await scoutService.runScan('trending_audio');
    expect(r.runs.map((x) => [x.country, x.status, x.itemsValid, x.itemsInvalid, x.costUsd])).toEqual([
      ['US', 'failed', 0, 0, 0.02],
      ['GB', 'succeeded', 1, 3, 0.01],
      ['IN', 'succeeded', 3, 0, 0.05],
    ]);
    const failed = await query<{ error: string }>("SELECT error FROM scout_runs WHERE status = 'failed'");
    expect(failed[0].error).toMatch(/FAILED/);
    expect((await query('SELECT * FROM scout_audio_snapshots')).length).toBe(4);
  });
});

describe('trend scout admin routes', () => {
  it('are admin-only', async () => {
    const user = await login('someone@test.dev');
    expect((await user.get('/api/admin/scout')).status).toBe(403);
    expect((await user.get('/api/admin/scout/audio')).status).toBe(403);
    expect((await user.post('/api/admin/scout/run').set(CSRF).send({ kind: 'trending_audio' })).status).toBe(403);
    expect(scoutScan).not.toHaveBeenCalled();
  });

  it('queue a scan when enabled and validate input', async () => {
    const admin = await login('admin@test.dev');
    const ok = await admin.post('/api/admin/scout/run').set(CSRF).send({ kind: 'trending_audio', countries: ['in'] });
    expect(ok.status).toBe(202);
    expect(scoutScan).toHaveBeenCalledWith({ kind: 'trending_audio', countries: ['IN'] });
    expect((await admin.post('/api/admin/scout/run').set(CSRF).send({ kind: 'reels_search', keywords: ['bali travel'] })).status).toBe(202);
    expect(scoutScan).toHaveBeenLastCalledWith({ kind: 'reels_search', keywords: ['bali travel'] });
    expect((await admin.post('/api/admin/scout/run').set(CSRF).send({ kind: 'everything' })).status).toBe(400);
    expect((await admin.post('/api/admin/scout/run').set(CSRF).send({ kind: 'reels_search', keywords: [] })).status).toBe(400);
    expect((await admin.post('/api/admin/scout/run').set(CSRF).send({ kind: 'trending_audio', countries: ['USA'] })).status).toBe(400);
    expect((await admin.get('/api/admin/scout/audio?country=x1')).status).toBe(400);
  });
});
