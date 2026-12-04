import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The radar talks to Meta's API; replace only the network call with a documented-shape response
vi.mock('../../src/trends/radar/businessDiscovery.js', async (orig) => {
  const actual = await orig<typeof import('../../src/trends/radar/businessDiscovery.js')>();
  return {
    ...actual,
    radarConfigured: () => true,
    discoverCreator: vi.fn(async (username: string) => {
      if (username === 'broken') throw new Error('Invalid user id');
      const day = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
      const reel = (id: string, views: number) => ({ id: `${username}-${id}`, caption: `${id} caption line\nmore`, mediaType: 'VIDEO', productType: 'REELS', permalink: `https://www.instagram.com/reel/${id}/`, postedAt: day(2), likeCount: Math.round(views / 20), commentsCount: 3, viewCount: views });
      return {
        username,
        followersCount: 40_000,
        mediaCount: 200,
        media: [reel('a', 10_000), reel('b', 11_000), reel('c', 9_000), reel('d', 12_000), reel('viral', 60_000)],
      };
    }),
  };
});

const { createApp } = await import('../../src/app.js');
const { runMigrations } = await import('../../src/db/migrate.js');
const { pool, query } = await import('../../src/db/pool.js');
const { analysesRepo, mediaRepo } = await import('../../src/db/repos/media.js');
const { seedEvergreenTrends } = await import('../../src/trends/trendService.js');
const { buildCatalog, toFootage } = await import('../../src/strategist/catalog.js');
const { trendsForTrip } = await import('../../src/trends/trendService.js');
const { formatTrendLines } = await import('../../src/strategist/strategistService.js');

const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };

async function login(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/dev-login').set(CSRF).send({ email });
  return { agent, user: res.body.user as { id: string; role: string } };
}

const NEW_TREND = {
  kind: 'verified',
  title: 'Window-seat POV',
  description: 'Slow train window shots with a one-line POV, rising this week.',
  category: 'travel_pov',
  format: 'reel',
  sourceUrl: 'https://www.instagram.com/reel/abc/',
  exampleUrls: ['https://www.instagram.com/reel/abc/'],
  requirements: { formats: ['reel'], clips: { min: 3, ideal: 5 }, needs: [{ need: 'transport', min: 2 }], vertical: true },
  audio: { kind: 'trending_sound', title: 'Sunset Lover', artist: 'Petit Biscuit', url: null, note: null },
  pacing: '2s per clip',
  textPattern: 'POV line on the first clip',
};

/** A trip with 3 vertical-safe train clips and one landscape photo. */
async function trainTrip(agent: request.Agent, userId: string) {
  const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Rails', destination: 'Switzerland' })).body.trip;
  const seed = async (name: string, mediaType: 'photo' | 'video', description: string, category: string) => {
    const { item } = await mediaRepo.upsertDiscovered({ tripId: trip.id, userId, sourceId: null, provider: 'upload', sourceMediaId: name, filename: name, mediaType, mimeType: mediaType === 'photo' ? 'image/jpeg' : 'video/mp4' });
    await mediaRepo.update(item.id, { status: 'ready', durationSec: mediaType === 'video' ? 20 : null });
    await analysesRepo.save(
      { mediaId: item.id, tripId: trip.id, analysisVersion: 2, provider: 'mock', model: 'mock', isMock: true, description, category, tags: [], locationName: null, locationConfidence: 0, locationBasis: 'none', visualQuality: 'high', aestheticScore: 80, openingShotScore: 60, contentPotential: [], transcript: null, data: {}, searchDocument: description, hookStrength: 60, crop9x16: 100, crop4x5: 100, textSpace: 'top', emotion: 'calm', formatFit: [], subjectBox: null },
      []
    );
  };
  await seed('train1.mp4', 'video', 'red train crossing a viaduct', 'transport');
  await seed('train2.mp4', 'video', 'window seat view from the train', 'transport');
  await seed('lake.jpg', 'photo', 'calm lake', 'water');
  return trip;
}

beforeAll(async () => {
  await runMigrations();
});
beforeEach(async () => {
  await query('TRUNCATE users, trends, radar_creators RESTART IDENTITY CASCADE');
  await seedEvergreenTrends();
});
afterAll(async () => {
  await pool.end();
});

describe('admin access', () => {
  it('grants admin only to ADMIN_EMAILS and blocks everyone else from /api/admin', async () => {
    const admin = await login('admin@test.dev');
    const user = await login('user@test.dev');
    expect(admin.user.role).toBe('admin');
    expect(user.user.role).toBe('user');
    expect((await user.agent.get('/api/admin/overview')).status).toBe(403);
    expect((await user.agent.post('/api/admin/trends').set(CSRF).send(NEW_TREND)).status).toBe(403);
    expect((await admin.agent.get('/api/admin/overview')).status).toBe(200);
  });
});

describe('trend library curation', () => {
  it('drafts stay hidden until published; publishing a verified trend starts its freshness window', async () => {
    const { agent: admin } = await login('admin@test.dev');
    const { agent: user } = await login('user@test.dev');
    const created = (await admin.post('/api/admin/trends').set(CSRF).send(NEW_TREND)).body.trend;
    expect(created).toMatchObject({ status: 'draft', requirementsSummary: 'reel · 3-5 clips · needs transport×2 · 9:16-safe' });
    expect((await user.get('/api/trends')).body.trends.some((t: { id: string }) => t.id === created.id)).toBe(false);

    const published = (await admin.patch(`/api/admin/trends/${created.id}`).set(CSRF).send({ status: 'active' })).body.trend;
    expect(published.status).toBe('active');
    expect(published.title).toBe(NEW_TREND.title); // partial update didn't reset other fields
    const live = (await user.get('/api/trends')).body;
    expect(live.liveDataAvailable).toBe(true);
    expect(live.trends[0]).toMatchObject({ id: created.id, kind: 'verified', freshness: 'fresh' });
    expect(Date.parse(live.trends[0].expiresAt)).toBeGreaterThan(Date.now() + 20 * 86_400_000);
  });

  it('rejects malformed requirements', async () => {
    const { agent: admin } = await login('admin@test.dev');
    const bad = { ...NEW_TREND, requirements: { formats: ['tiktok'], needs: [{ need: 'unicorns', min: 1 }] } };
    expect((await admin.post('/api/admin/trends').set(CSRF).send(bad)).status).toBe(400);
  });

  it('expired verified trends disappear until re-verified', async () => {
    const { agent: admin } = await login('admin@test.dev');
    const t = (await admin.post('/api/admin/trends').set(CSRF).send({ ...NEW_TREND, status: 'active' })).body.trend;
    await query("UPDATE trends SET expires_at = now() - interval '1 day' WHERE id = $1", [t.id]);
    const { agent: user } = await login('user@test.dev');
    expect((await user.get('/api/trends')).body.liveDataAvailable).toBe(false);
    const re = (await admin.post(`/api/admin/trends/${t.id}/verify`).set(CSRF).send({ days: 7 })).body.trend;
    expect(re.freshness).toBe('fresh');
    expect((await user.get('/api/trends')).body.liveDataAvailable).toBe(true);
  });

  it('adopts a user suggestion as a global draft', async () => {
    const { agent: user } = await login('user@test.dev');
    const s = (await user.post('/api/trends/suggestions').set(CSRF).send({ title: 'Hotel room tour POV', sourceUrl: 'https://www.instagram.com/reel/s/' })).body.trend;
    const { agent: admin } = await login('admin@test.dev');
    const queue = (await admin.get('/api/admin/trends').query({ status: 'suggested' })).body.trends;
    expect(queue.map((t: { id: string }) => t.id)).toEqual([s.id]);
    const adopted = (await admin.post(`/api/admin/trends/${s.id}/adopt`).set(CSRF)).body.trend;
    expect(adopted).toMatchObject({ status: 'draft', userId: null });
  });

  it('archives formats retired from the seed list unless an admin gave them requirements', async () => {
    await query(
      `INSERT INTO trends (kind, slug, title, description, category, format, source_provider, status)
       VALUES ('evergreen', 'old-format', 'Old', 'Renamed format', 'cinematic', 'reel', 'evergreen_dataset', 'active'),
              ('evergreen', 'kept-format', 'Kept', 'Admin finished this one', 'cinematic', 'reel', 'evergreen_dataset', 'active')`
    );
    await query(`UPDATE trends SET requirements = '{"formats":["reel"]}' WHERE slug = 'kept-format'`);
    await seedEvergreenTrends();
    const rows = await query<{ slug: string; status: string }>("SELECT slug, status FROM trends WHERE slug IN ('old-format','kept-format') ORDER BY slug");
    expect(rows).toEqual([
      { slug: 'kept-format', status: 'active' },
      { slug: 'old-format', status: 'archived' },
    ]);
  });

  it('re-seeding never overwrites an admin’s edits to a library format', async () => {
    const { agent: admin } = await login('admin@test.dev');
    const lib = (await admin.get('/api/admin/trends').query({ kind: 'evergreen' })).body.trends;
    const pov = lib.find((t: { slug: string }) => t.slug === 'pov-wish-i-could-stay');
    await admin.patch(`/api/admin/trends/${pov.id}`).set(CSRF).send({ title: 'POV: edited by admin', status: 'archived' });
    await seedEvergreenTrends();
    const after = (await admin.get('/api/admin/trends').query({ kind: 'evergreen' })).body.trends.find((t: { id: string }) => t.id === pov.id);
    expect(after).toMatchObject({ title: 'POV: edited by admin', status: 'archived' });
  });
});

describe('trends matched to a trip', () => {
  it('shows which trends a trip can make, with missing footage and real suggested clips', async () => {
    const { agent: admin } = await login('admin@test.dev');
    await admin.post('/api/admin/trends').set(CSRF).send({ ...NEW_TREND, status: 'active' });
    const { agent, user } = await login('user@test.dev');
    const trip = await trainTrip(agent, user.id);

    const res = (await agent.get('/api/trends').query({ tripId: trip.id })).body;
    const window = res.trends.find((t: { title: string }) => t.title === 'Window-seat POV');
    const fit = res.fits[window.id];
    expect(fit).toMatchObject({ makeable: true, coverage: 100 });
    expect(fit.suggestedClips.map((c: { filename: string }) => c.filename).sort()).toEqual(['lake.jpg', 'train1.mp4', 'train2.mp4']);
    expect(JSON.stringify(fit)).not.toMatch(/"(P|V)\d/); // internal refs never reach the UI

    const food = res.trends.find((t: { slug: string }) => t.slug === 'what-i-ate');
    expect(res.fits[food.id]).toMatchObject({ makeable: false });
    expect(res.fits[food.id].missing.join(' ')).toMatch(/food/);
  });

  it('gives the strategist only formats the footage supports, with fit details and trending audio', async () => {
    const { agent: admin } = await login('admin@test.dev');
    await admin.post('/api/admin/trends').set(CSRF).send({ ...NEW_TREND, status: 'active' });
    const { agent, user } = await login('user@test.dev');
    const trip = await trainTrip(agent, user.id);
    const catalog = await buildCatalog(trip.id);
    const { matches, liveAvailable } = await trendsForTrip(toFootage(catalog.entries));
    expect(liveAvailable).toBe(true);
    expect(matches[0].trend.title).toBe('Window-seat POV'); // verified first
    expect(matches.every((m) => !m.fulfillment || m.fulfillment.makeable || m.trend.kind === 'verified')).toBe(true);
    expect(matches.some((m) => m.trend.slug === 'what-i-ate')).toBe(false); // no food footage → not offered
    const lines = formatTrendLines(matches).text;
    expect(lines).toMatch(/T1 \| verified \(fresh, source: admin\) \| Window-seat POV/);
    expect(lines).toMatch(/audio: trending sound "Sunset Lover" by Petit Biscuit/);
    expect(lines).toMatch(/fit: makeable \(coverage 100%\)/);
  });
});

describe('creator radar', () => {
  it('scans creators, flags outliers against each creator’s own median, and keeps going when one fails', async () => {
    const { agent: admin } = await login('admin@test.dev');
    await admin.post('/api/admin/radar/creators').set(CSRF).send({ username: '@Wanderlust.Daily' }).expect(201);
    await admin.post('/api/admin/radar/creators').set(CSRF).send({ username: 'broken' }).expect(201);
    expect((await admin.post('/api/admin/radar/creators').set(CSRF).send({ username: 'not valid!' })).status).toBe(400);

    const scan = (await admin.post('/api/admin/radar/scan').set(CSRF)).body;
    expect(scan).toEqual({ scanned: 1, failed: 1, outliers: 1 });

    const creators = (await admin.get('/api/admin/radar/creators')).body.creators;
    expect(creators.find((c: { username: string }) => c.username === 'wanderlust.daily')).toMatchObject({ baselineMetric: 'views', baselineMedian: 11_000, lastError: null });
    expect(creators.find((c: { username: string }) => c.username === 'broken').lastError).toMatch(/Invalid user id/);

    const queue = (await admin.get('/api/admin/radar/queue')).body.posts;
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ username: 'wanderlust.daily', viewCount: 60_000, isOutlier: true });
    expect(queue[0].outlierRatio).toBeCloseTo(5.45, 1);

    // Re-scanning doesn't duplicate posts
    await admin.post('/api/admin/radar/scan').set(CSRF);
    expect((await query<{ n: number }>('SELECT count(*)::int AS n FROM radar_posts')).at(0)!.n).toBe(5);
  });

  it('turns an outlier into a draft trend carrying the evidence', async () => {
    const { agent: admin } = await login('admin@test.dev');
    await admin.post('/api/admin/radar/creators').set(CSRF).send({ username: 'wanderlust.daily' });
    await admin.post('/api/admin/radar/scan').set(CSRF);
    const [post] = (await admin.get('/api/admin/radar/queue')).body.posts;
    const trend = (await admin.post(`/api/admin/radar/posts/${post.id}/trend`).set(CSRF)).body.trend;
    expect(trend).toMatchObject({
      status: 'draft',
      kind: 'verified',
      sourceProvider: 'creator_radar',
      title: 'viral caption line',
      exampleUrls: ['https://www.instagram.com/reel/viral/'],
    });
    expect(trend.evidence).toMatchObject({ creator: 'wanderlust.daily', views: 60_000, baselineMedian: 11_000 });
    expect((await admin.get('/api/admin/radar/queue')).body.posts).toHaveLength(0); // handled
  });

  it('is admin-only', async () => {
    const { agent } = await login('user@test.dev');
    expect((await agent.get('/api/admin/radar/queue')).status).toBe(403);
  });
});
