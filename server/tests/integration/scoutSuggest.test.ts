import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AIProvider, ScoutClusterInput } from '../../src/ai/AIProvider.js';

const { createApp } = await import('../../src/app.js');
const { runMigrations } = await import('../../src/db/migrate.js');
const { pool, query } = await import('../../src/db/pool.js');
const { getAIProvider, setAIProvider } = await import('../../src/ai/registry.js');
const { suggestFormats } = await import('../../src/trends/scout/clusterer.js');

const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };

async function login(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/dev-login').set(CSRF).send({ email });
  return { agent, id: res.body.user.id as string };
}

/** SYNTHETIC scouted Reels inserted straight into the table (the scans themselves are tested elsewhere). */
async function seedReel(code: string, o: { ratio: number; travel: boolean; audio?: string | null; trending?: boolean; status?: string; caption?: string; tags?: string[] }) {
  await query(
    `INSERT INTO scout_reels (shortcode, permalink, caption, hashtags, creator_username, creator_followers, plays, source, country,
       viral_ratio, velocity_rel, is_travel, audio_id, audio_title, audio_artist, audio_trending, status)
     VALUES ($1, $2, $3, $4, $5, 1000, $6, 'trending', 'US', $7, 1, $8, $9, $10, 'Fixture Artist', $11, $12)`,
    [
      code,
      `https://www.instagram.com/reel/${code}/`,
      o.caption ?? `secret caption of ${code} #travel`,
      o.tags ?? ['travel'],
      `private_user_${code.toLowerCase()}`,
      Math.round(o.ratio * 1000),
      o.ratio,
      o.travel,
      o.audio ?? null,
      o.audio ? `Sound ${o.audio}` : null,
      o.trending ?? null,
      o.status ?? 'new',
    ]
  );
}

async function seedSet() {
  for (const c of ['SYNa00001', 'SYNa00002', 'SYNa00003', 'SYNa00004']) await seedReel(c, { ratio: 20, travel: true, audio: 'A', trending: c === 'SYNa00001' });
  // only two share sound B: below the 3-Reel minimum
  for (const c of ['SYNb00001', 'SYNb00002']) await seedReel(c, { ratio: 12, travel: true, audio: 'B' });
  await seedReel('SYNgym0001', { ratio: 50, travel: false, audio: 'A' });
  await seedReel('SYNslow001', { ratio: 2, travel: true, audio: 'A' });
  await seedReel('SYNdone001', { ratio: 30, travel: true, audio: 'A', status: 'ignored' });
}

const realProvider = getAIProvider();

beforeAll(async () => {
  await runMigrations();
});
beforeEach(async () => {
  await query("TRUNCATE users, scout_runs, scout_audio_snapshots, scout_reels RESTART IDENTITY CASCADE");
  await query("DELETE FROM trends WHERE source_provider = 'apify_scout'");
  await seedSet();
});
afterEach(() => setAIProvider(realProvider));
afterAll(async () => {
  await pool.end();
});

describe('trend scout: suggested formats', () => {
  it('turns viral travel Reels into one draft per well-supported format, without leaking scraped rows', async () => {
    const { agent: admin } = await login('admin@test.dev');
    const res = await admin.post('/api/admin/scout/suggest').set(CSRF).send({});
    expect(res.status).toBe(200);
    // new + travel + viral only: the 4 "A" Reels and the 2 "B" Reels
    expect(res.body).toMatchObject({ considered: 6, isMock: true });
    expect(res.body.drafts).toHaveLength(1);
    const t = res.body.drafts[0];
    expect(t).toMatchObject({
      status: 'draft',
      kind: 'verified',
      sourceProvider: 'apify_scout',
      lastVerifiedAt: null,
      format: 'reel',
      audio: { kind: 'trending_sound', title: 'Sound A', artist: 'Fixture Artist' },
      tags: ['travel'],
    });
    expect(t.title).toMatch(/^\[Mock\]/);
    expect(t.exampleUrls).toHaveLength(3);
    expect(t.evidence).toMatchObject({ source: 'apify_scout', reels: 4, medianViralRatio: 20, countries: ['US'], isMock: true });
    expect(t.evidence.scoutReelIds).toHaveLength(4);
    // Evidence is returned by the public trends API: no captions, usernames or follower counts in it
    const ev = JSON.stringify(t.evidence);
    expect(ev).not.toMatch(/secret caption|private_user|creator/i);

    const status = await query<{ shortcode: string; status: string }>('SELECT shortcode, status FROM scout_reels ORDER BY shortcode');
    expect(status.filter((r) => r.status === 'converted').map((r) => r.shortcode)).toEqual(['SYNa00001', 'SYNa00002', 'SYNa00003', 'SYNa00004']);

    // Running again doesn't redraft the same Reels
    const again = await admin.post('/api/admin/scout/suggest').set(CSRF).send({});
    expect(again.body).toMatchObject({ considered: 2, drafts: [] });

    // The admin sees the draft with its Reels; users don't see it at all
    const list = (await admin.get('/api/admin/scout/suggestions')).body.suggestions;
    expect(list).toHaveLength(1);
    expect(list[0].reels.map((r: { shortcode: string }) => r.shortcode).sort()).toEqual(['SYNa00001', 'SYNa00002', 'SYNa00003', 'SYNa00004']);
    const { agent: user } = await login('someone@test.dev');
    const userTrends = (await user.get('/api/trends')).body.trends as Array<{ id: string }>;
    expect(userTrends.some((x) => x.id === t.id)).toBe(false);
    expect((await user.get('/api/admin/scout/suggestions')).status).toBe(403);
    expect((await user.post('/api/admin/scout/suggest').set(CSRF).send({})).status).toBe(403);

    const overview = (await admin.get('/api/admin/overview')).body;
    expect(overview.scout).toMatchObject({ configured: false, newViral: 2, drafts: 1 });
  });

  it('only keeps formats backed by Reels it actually sent, and never trusts invented shortcodes', async () => {
    let seen: ScoutClusterInput | null = null;
    const fake: AIProvider = {
      ...realProvider,
      name: 'fake',
      isMock: false,
      model: 'fake-model',
      clusterScoutReels: async (input) => {
        seen = input;
        const base = {
          description: 'A repeatable travel format seen in several Reels.',
          category: 'travel_pov' as const,
          format: 'reel' as const,
          hook_examples: ['POV: you finally booked it'],
          structure: 'hook → 3 cuts → reveal',
          pacing: 'fast',
          text_pattern: 'one POV line',
          requirements: { formats: ['reel' as const], clips: { min: 3, ideal: 5 }, durationSec: null, needs: [{ need: 'reveal' as const, min: 1 }], vertical: true, media: 'video' as const },
          audio_id: null,
          confidence: 0.8,
        };
        return {
          result: {
            formats: [
              { ...base, title: 'Invented support', supporting_shortcodes: ['SYNa00001', 'NOTREAL01', 'NOTREAL02', 'SYNgym0001'] },
              { ...base, title: 'POV reveal', supporting_shortcodes: ['SYNa00001', 'SYNa00002', 'SYNb00001', 'SYNb00001'] },
            ],
          },
          usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150 },
          model: 'fake-model',
        };
      },
    };
    setAIProvider(fake);
    const r = await suggestFormats({ userId: null });
    expect(r.dropped).toBe(1);
    expect(r.drafts.map((d) => d.title)).toEqual(['POV reveal']);
    expect(r.drafts[0]).toMatchObject({ category: 'travel_pov', hookExamples: ['POV: you finally booked it'], requirements: { media: 'video', needs: [{ need: 'reveal', min: 1 }] } });
    expect(r.drafts[0].evidence).toMatchObject({ reels: 3, confidence: 0.8, isMock: false });
    // The model never saw non-travel, slow or already-handled Reels
    expect(seen!.reels.map((x) => x.shortcode).sort()).toEqual(['SYNa00001', 'SYNa00002', 'SYNa00003', 'SYNa00004', 'SYNb00001', 'SYNb00002']);
    // Captions go to the model; usernames and follower counts don't
    expect(JSON.stringify(seen)).not.toMatch(/private_user|creatorFollowers/);
    // Weekly-job calls are recorded without a user
    const usage = await query<{ user_id: string | null; total_tokens: number }>("SELECT user_id, total_tokens FROM ai_usage WHERE operation = 'scout_cluster'");
    expect(usage.at(-1)).toEqual({ user_id: null, total_tokens: 150 });
  });

  it('does nothing with fewer than 3 candidate Reels', async () => {
    await query("UPDATE scout_reels SET status = 'ignored' WHERE shortcode LIKE 'SYNa%' OR shortcode = 'SYNb00001'");
    const r = await suggestFormats({ userId: null });
    expect(r).toMatchObject({ considered: 1, drafts: [], dropped: 0 });
  });

  it('drafts a trend from one Reel, once', async () => {
    const { agent: admin } = await login('admin@test.dev');
    const [reel] = await query<{ id: string }>("SELECT id FROM scout_reels WHERE shortcode = 'SYNa00002'");
    const res = await admin.post(`/api/admin/scout/reels/${reel.id}/trend`).set(CSRF).send({});
    expect(res.status).toBe(201);
    expect(res.body.trend).toMatchObject({
      status: 'draft',
      sourceProvider: 'apify_scout',
      hookExamples: [],
      exampleUrls: ['https://www.instagram.com/reel/SYNa00002/'],
      audio: { kind: 'vibe', title: 'Sound A' },
    });
    expect(JSON.stringify(res.body.trend.evidence)).not.toMatch(/private_user|secret caption/);
    expect((await admin.post(`/api/admin/scout/reels/${reel.id}/trend`).set(CSRF).send({})).status).toBe(409);
    const [after] = await query<{ status: string; trend_id: string }>('SELECT status, trend_id FROM scout_reels WHERE id = $1', [reel.id]);
    expect(after).toEqual({ status: 'converted', trend_id: res.body.trend.id });
  });
});
