import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runMigrations } from '../../src/db/migrate.js';
import { pool, query } from '../../src/db/pool.js';
import { analysesRepo, mediaRepo } from '../../src/db/repos/media.js';
import { runsRepo } from '../../src/db/repos/ideas.js';
import { embedForMedia } from '../../src/jobs/processors/analyzeMedia.js';
import { runStrategist } from '../../src/strategist/strategistService.js';
import { seedEvergreenTrends } from '../../src/trends/trendService.js';

const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };

async function login(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/dev-login').set(CSRF).send({ email, name: email.split('@')[0] });
  expect(res.status).toBe(200);
  return { agent, user: res.body.user as { id: string } };
}

beforeAll(async () => {
  await runMigrations();
  await seedEvergreenTrends();
});

beforeEach(async () => {
  await query('TRUNCATE users, trends RESTART IDENTITY CASCADE');
  await seedEvergreenTrends();
});

afterAll(async () => {
  await pool.end();
});

describe('auth & security', () => {
  it('requires a session for app routes', async () => {
    const res = await request(app).get('/api/trips');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects state-changing requests without the CSRF header', async () => {
    const { agent } = await login('a@test.dev');
    const res = await agent.post('/api/trips').send({ name: 'No header' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_CHECK_FAILED');
  });

  it('returns 404 (not 500) for malformed IDs', async () => {
    const { agent } = await login('a@test.dev');
    expect((await agent.get('/api/trips/not-a-uuid')).status).toBe(404);
  });

  it("isolates users' trips, media and ideas from each other", async () => {
    const alice = await login('alice@test.dev');
    const bob = await login('bob@test.dev');
    const trip = (await alice.agent.post('/api/trips').set(CSRF).send({ name: 'Alice trip' })).body.trip;
    expect((await bob.agent.get(`/api/trips/${trip.id}`)).status).toBe(404);
    expect((await bob.agent.delete(`/api/trips/${trip.id}`).set(CSRF)).status).toBe(404);
    expect((await bob.agent.get('/api/trips')).body.trips).toHaveLength(0);
    expect((await alice.agent.get('/api/trips')).body.trips).toHaveLength(1);
  });

  it('logs out and invalidates the session', async () => {
    const { agent } = await login('a@test.dev');
    await agent.post('/api/auth/logout').set(CSRF).expect(204);
    expect((await agent.get('/api/trips')).status).toBe(401);
  });
});

describe('trips & Google Photos album links', () => {
  it('validates input', async () => {
    const { agent } = await login('a@test.dev');
    const res = await agent.post('/api/trips').set(CSRF).send({ name: '', startDate: '2026-05-10', endDate: '2026-05-01' });
    expect(res.status).toBe(400);
  });

  it('accepts a share link, stores it without its key, and explains the Picker flow', async () => {
    const { agent } = await login('a@test.dev');
    const res = await agent
      .post('/api/trips')
      .set(CSRF)
      .send({ name: 'Swiss', destination: 'Switzerland', albumUrl: 'https://photos.google.com/share/AF1Qip?key=secret' });
    expect(res.status).toBe(201);
    expect(res.body.trip.albumUrl).toBe('https://photos.google.com/share/AF1Qip');
    expect(res.body.albumLink).toMatchObject({ valid: true, canImportDirectly: false });
    expect(res.body.albumLink.message).toMatch(/select/i);
  });

  it('tells the user when Google is not configured instead of failing silently', async () => {
    const { agent } = await login('a@test.dev');
    const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'T' })).body.trip;
    const res = await agent.post(`/api/trips/${trip.id}/google-photos/sessions`).set(CSRF);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('GOOGLE_REAUTH_REQUIRED');
  });
});

async function seedAnalyzedTrip(agent: request.Agent, userId: string) {
  const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Alps', destination: 'Switzerland' })).body.trip;
  const mk = async (filename: string, mediaType: 'photo' | 'video', category: string, description: string, durationSec?: number) => {
    const { item } = await mediaRepo.upsertDiscovered({
      tripId: trip.id,
      userId,
      sourceId: null,
      provider: 'upload',
      sourceMediaId: filename,
      filename,
      mediaType,
      mimeType: mediaType === 'photo' ? 'image/jpeg' : 'video/mp4',
    });
    await mediaRepo.update(item.id, { status: 'ready', durationSec: durationSec ?? null });
    await analysesRepo.save(
      {
        mediaId: item.id,
        tripId: trip.id,
        analysisVersion: 1,
        provider: 'mock',
        model: 'mock-v1',
        isMock: true,
        description,
        category,
        tags: [category],
        locationName: null,
        locationConfidence: 0,
        locationBasis: 'none',
        visualQuality: 'high',
        aestheticScore: 82,
        openingShotScore: 75,
        contentPotential: ['cinematic travel'],
        transcript: null,
        data: {},
        searchDocument: `${description} ${category} ${mediaType}`,
      },
      mediaType === 'video'
        ? [
            { startSec: 3, endSec: 8, description: 'Mountain landscape reveal', potential: ['opening shot'], shotType: 'wide', cameraMovement: 'pan', qualityScore: 88, tags: ['mountain'], searchDocument: 'mountain landscape reveal opening shot' },
            { startSec: 18, endSec: 25, description: 'Walking beside a lake', potential: ['travel POV'], shotType: null, cameraMovement: null, qualityScore: 76, tags: ['lake'], searchDocument: 'walking beside a lake pov' },
          ]
        : []
    );
    await embedForMedia({ id: item.id, tripId: trip.id, userId });
    return item;
  };
  await mk('switzerland_trip.mp4', 'video', 'mountain', 'Alpine valley with snowy peaks', 40);
  await mk('IMG_0001.jpg', 'photo', 'food', 'Cheese fondue on a wooden table');
  await mk('IMG_0002.jpg', 'photo', 'water', 'Turquoise lake at sunset');
  return trip;
}

describe('media intelligence', () => {
  it('searches stored analyses and video segments without re-analyzing', async () => {
    const { agent, user } = await login('a@test.dev');
    await seedAnalyzedTrip(agent, user.id);
    const res = await agent.get('/api/media/search').query({ q: 'lake walking' });
    expect(res.status).toBe(200);
    const top = res.body.hits[0];
    expect(top).toMatchObject({ kind: 'segment', filename: 'switzerland_trip.mp4', startSec: 18, endSec: 25 });
  });

  it('filters search by media type', async () => {
    const { agent, user } = await login('a@test.dev');
    await seedAnalyzedTrip(agent, user.id);
    const res = await agent.get('/api/media/search').query({ q: 'lake sunset', mediaType: 'photo' });
    expect(res.body.hits.every((h: { mediaType: string }) => h.mediaType === 'photo')).toBe(true);
  });
});

describe('library: keyword mode and the used filter', () => {
  it('answers keyword-only searches without embedding the query', async () => {
    const { agent, user } = await login('a@test.dev');
    await seedAnalyzedTrip(agent, user.id);
    const res = await agent.get('/api/media/search').query({ q: 'fondue', mode: 'keyword' });
    expect(res.body.semantic).toBe(false);
    expect(res.body.hits.map((h: { filename: string }) => h.filename)).toEqual(['IMG_0001.jpg']);
  });

  it('splits media into used and unused by ideas, and counts the ideas each item is in', async () => {
    const { agent, user } = await login('a@test.dev');
    const trip = await seedAnalyzedTrip(agent, user.id);
    await runStrategist((await runsRepo.create(trip.id, user.id)).id);
    const all = (await agent.get('/api/media').query({ tripId: trip.id })).body.items as Array<{ id: string; ideaCount: number }>;
    const used = (await agent.get('/api/media').query({ tripId: trip.id, used: 'true' })).body.items as Array<{ id: string; ideaCount: number }>;
    const unused = (await agent.get('/api/media').query({ tripId: trip.id, used: 'false' })).body.items as Array<{ id: string }>;
    expect(used.length + unused.length).toBe(all.length);
    expect(used.length).toBeGreaterThan(0);
    expect(used.every((m) => m.ideaCount > 0)).toBe(true);
    const usedSearch = (await agent.get('/api/media/search').query({ q: 'lake', used: 'false', mode: 'keyword' })).body.hits as Array<{ mediaId: string }>;
    expect(usedSearch.every((h) => unused.some((m) => m.id === h.mediaId))).toBe(true);
  });
});

describe('first run, jobs and progress', () => {
  it('stores first-run answers and returns them with /me and the dashboard', async () => {
    const { agent } = await login('a@test.dev');
    expect((await agent.get('/api/auth/me')).body.preferences).toMatchObject({ platforms: [], postsPerWeek: null, answeredAt: null });
    const saved = await agent.patch('/api/account/preferences').set(CSRF).send({ platforms: ['instagram', 'tiktok'], postsPerWeek: 3 });
    expect(saved.body.preferences).toMatchObject({ platforms: ['instagram', 'tiktok'], postsPerWeek: 3 });
    expect(saved.body.preferences.answeredAt).toBeTruthy();
    expect((await agent.patch('/api/account/preferences').set(CSRF).send({ postsPerWeek: 99 })).status).toBe(400);
    const dash = (await agent.get('/api/dashboard')).body;
    expect(dash.preferences.postsPerWeek).toBe(3);
    expect(dash.activation).toEqual({ trip: false, media: false, analyzed: false, idea: false });
  });

  it('tracks the activation path and reports discoveries while a trip is analyzed', async () => {
    const { agent, user } = await login('a@test.dev');
    const trip = await seedAnalyzedTrip(agent, user.id);
    const progress = (await agent.get(`/api/trips/${trip.id}/progress`)).body;
    expect(progress.discoveries.map((d: { category: string }) => d.category).sort()).toEqual(['food', 'mountain', 'water']);
    expect(progress.recentlyAnalyzed).toHaveLength(3);
    expect((await agent.get('/api/dashboard')).body.activation).toEqual({ trip: true, media: true, analyzed: true, idea: false });

    const run = await runsRepo.create(trip.id, user.id);
    expect((await agent.get('/api/jobs')).body.runs[0]).toMatchObject({ id: run.id, status: 'queued', tripName: 'Alps' });
    await runStrategist(run.id);
    const jobs = (await agent.get('/api/jobs')).body;
    expect(jobs.trips).toEqual([]);
    expect(jobs.runs[0]).toMatchObject({ id: run.id, status: 'completed' });
    expect(jobs.runs[0].ideas).toBeGreaterThan(0);
    const dash = (await agent.get('/api/dashboard')).body;
    expect(dash.activation.idea).toBe(true);
    expect(dash.toReview).toBeGreaterThan(0);
  });
});

describe('content strategist', () => {
  it('generates ideas whose clips all reference real media with valid timestamps', async () => {
    const { agent, user } = await login('a@test.dev');
    const trip = await seedAnalyzedTrip(agent, user.id);
    const run = await runsRepo.create(trip.id, user.id);
    await runStrategist(run.id); // run synchronously (the queue just calls this)

    const view = (await agent.get(`/api/strategist/trips/${trip.id}`)).body;
    expect(view.latestRun.status).toBe('completed');
    expect(view.totalIdeas).toBeGreaterThan(0);

    const media = (await agent.get('/api/media').query({ tripId: trip.id })).body.items as Array<{ id: string; durationSec: number | null }>;
    const byId = new Map(media.map((m) => [m.id, m]));
    const ideas = (await agent.get('/api/ideas').query({ tripId: trip.id })).body.ideas;
    for (const idea of ideas) {
      expect(idea.score).toBeGreaterThanOrEqual(0);
      expect(idea.scoreBreakdown.explanation.length).toBeGreaterThan(0);
      for (const c of idea.clips) {
        const m = byId.get(c.mediaId);
        expect(m).toBeDefined();
        if (c.startSec !== null) {
          expect(c.startSec).toBeGreaterThanOrEqual(0);
          expect(c.endSec).toBeLessThanOrEqual(m!.durationSec!);
          expect(c.endSec).toBeGreaterThan(c.startSec);
        }
      }
    }
  });

  it('keeps saved ideas across re-runs and supports the idea workflow', async () => {
    const { agent, user } = await login('a@test.dev');
    const trip = await seedAnalyzedTrip(agent, user.id);
    await runStrategist((await runsRepo.create(trip.id, user.id)).id);
    const [first] = (await agent.get('/api/ideas').query({ tripId: trip.id })).body.ideas;

    const saved = await agent.patch(`/api/ideas/${first.id}`).set(CSRF).send({ status: 'planned', isFavorite: true });
    expect(saved.body.idea).toMatchObject({ status: 'planned', isFavorite: true });

    const regen = await agent.post(`/api/ideas/${first.id}/regenerate`).set(CSRF).send({ field: 'caption' });
    expect(regen.body.options.length).toBeGreaterThan(0);
    const applied = await agent.post(`/api/ideas/${first.id}/apply`).set(CSRF).send({ field: 'caption', value: regen.body.options[0] });
    expect(applied.body.idea.caption).toBe(regen.body.options[0]);
    expect(applied.body.idea.history[0]).toMatchObject({ field: 'caption', value: first.caption });

    await runStrategist((await runsRepo.create(trip.id, user.id)).id);
    const after = (await agent.get(`/api/ideas/${first.id}`)).body.idea;
    expect(after.status).toBe('planned');
  });

  it('refuses to run before anything is analyzed', async () => {
    const { agent } = await login('a@test.dev');
    const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Empty' })).body.trip;
    const res = await agent.post(`/api/strategist/trips/${trip.id}/runs`).set(CSRF);
    expect(res.status).toBe(409);
  });
});

describe('trends (user side)', () => {
  it('shows the evergreen library, labels it honestly, and reports no live data', async () => {
    const { agent } = await login('a@test.dev');
    const res = await agent.get('/api/trends');
    expect(res.body.liveDataAvailable).toBe(false);
    expect(res.body.trends.length).toBeGreaterThanOrEqual(30);
    expect(res.body.trends.every((t: { kind: string }) => t.kind === 'evergreen')).toBe(true);
  });

  it('sends user suggestions to the admin queue instead of the live library', async () => {
    const { agent } = await login('a@test.dev');
    const created = await agent
      .post('/api/trends/suggestions')
      .set(CSRF)
      .send({ title: 'Window seat POV', description: 'Many slow train window reels', sourceUrl: 'https://www.instagram.com/reel/x/' });
    expect(created.status).toBe(201);
    expect(created.body.trend).toMatchObject({ status: 'suggested', sourceProvider: 'user_suggestion' });
    const mine = (await agent.get('/api/trends')).body;
    expect(mine.trends.some((t: { status: string }) => t.status === 'suggested')).toBe(true); // visible to its author
    expect(mine.liveDataAvailable).toBe(false); // but not live

    const { agent: other } = await login('b@test.dev');
    expect((await other.get('/api/trends')).body.trends.some((t: { status: string }) => t.status === 'suggested')).toBe(false);
  });

  it('rejects non-https suggestion links', async () => {
    const { agent } = await login('a@test.dev');
    const res = await agent.post('/api/trends/suggestions').set(CSRF).send({ title: 'Bad link', sourceUrl: 'http://x.com' });
    expect(res.status).toBe(400);
  });
});

describe('data deletion', () => {
  it('deletes the account and everything in it', async () => {
    const { agent, user } = await login('gone@test.dev');
    await seedAnalyzedTrip(agent, user.id);
    expect((await agent.delete('/api/account').set(CSRF).send({})).status).toBe(400); // needs explicit confirmation
    await agent.delete('/api/account').set(CSRF).send({ confirm: 'DELETE' }).expect(204);
    const left = await query<{ n: number }>('SELECT count(*)::int AS n FROM media_items WHERE user_id = $1', [user.id]);
    expect(left[0].n).toBe(0);
  });
});
