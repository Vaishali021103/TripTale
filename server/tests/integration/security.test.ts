import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runMigrations } from '../../src/db/migrate.js';
import { pool, query } from '../../src/db/pool.js';
import { runsRepo } from '../../src/db/repos/ideas.js';
import { analysesRepo, mediaRepo } from '../../src/db/repos/media.js';
import { runStrategist } from '../../src/strategist/strategistService.js';
import { seedEvergreenTrends } from '../../src/trends/trendService.js';

/** Access control, CSRF and input handling for the endpoints added with the UI work. */
const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };

beforeAll(async () => {
  await runMigrations();
});
beforeEach(async () => {
  await query('TRUNCATE users, trends RESTART IDENTITY CASCADE');
  await seedEvergreenTrends();
});
afterAll(async () => {
  await pool.end();
});

async function login(email: string) {
  const agent = request.agent(app);
  const user = (await agent.post('/api/auth/dev-login').set(CSRF).send({ email })).body.user;
  return { agent, user };
}

async function ownerWithIdea() {
  const { agent, user } = await login('owner@test.dev');
  const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Mine', destination: 'Rome' })).body.trip;
  const { item } = await mediaRepo.upsertDiscovered({ tripId: trip.id, userId: user.id, sourceId: null, provider: 'upload', sourceMediaId: 'v.mp4', filename: 'v.mp4', mediaType: 'video', mimeType: 'video/mp4' });
  await mediaRepo.update(item.id, { status: 'ready', durationSec: 20 });
  await analysesRepo.save(
    { mediaId: item.id, tripId: trip.id, analysisVersion: 2, provider: 'mock', model: 'mock', isMock: true, description: 'street walk', category: 'street', tags: ['street'], locationName: null, locationConfidence: 0, locationBasis: 'none', visualQuality: 'high', aestheticScore: 80, openingShotScore: 60, contentPotential: [], transcript: null, data: {}, searchDocument: 'street' },
    [{ startSec: 0, endSec: 6, description: 'walk', potential: [], shotType: null, cameraMovement: null, qualityScore: 80, tags: ['street'], searchDocument: 'walk' }]
  );
  await runStrategist((await runsRepo.create(trip.id, user.id)).id);
  const idea = (await agent.get('/api/ideas')).body.ideas[0];
  return { agent, trip, idea };
}

describe('security of the new endpoints', () => {
  it('rejects state changes without the CSRF header', async () => {
    const { agent, idea } = await ownerWithIdea();
    const calls = [
      agent.patch('/api/account/preferences').send({ postsPerWeek: 3 }),
      agent.delete('/api/account/preferences/learned'),
      agent.patch(`/api/ideas/${idea.id}`).send({ plannedFor: '2027-02-01' }),
      agent.post(`/api/ideas/${idea.id}/apply`).send({ field: 'hook', value: 'x', source: 'user' }),
      agent.patch(`/api/ideas/${idea.id}/clips/${idea.clips[0].id}`).send({ restore: true }),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(403);
  });

  it("keeps one user's ideas, clips, jobs and preferences away from another", async () => {
    const { agent: owner, idea, trip } = await ownerWithIdea();
    const { agent: other } = await login('intruder@test.dev');
    expect((await other.patch(`/api/ideas/${idea.id}`).set(CSRF).send({ plannedFor: '2027-02-01' })).status).toBe(404);
    expect((await other.patch(`/api/ideas/${idea.id}`).set(CSRF).send({ status: 'dismissed', dismissReason: 'not_my_style' })).status).toBe(404);
    expect((await other.post(`/api/ideas/${idea.id}/apply`).set(CSRF).send({ field: 'hook', value: 'pwned', source: 'user' })).status).toBe(404);
    expect((await other.patch(`/api/ideas/${idea.id}/clips/${idea.clips[0].id}`).set(CSRF).send({ startSec: 0, endSec: 2 })).status).toBe(404);
    expect((await other.get(`/api/trips/${trip.id}/progress`)).status).toBe(404);
    expect((await other.get(`/api/strategist/trips/${trip.id}`)).status).toBe(404);
    expect((await other.get('/api/jobs')).body).toEqual({ trips: [], runs: [] });
    expect((await other.get('/api/media').query({ used: 'true' })).body.items).toEqual([]);
    // the owner's data is untouched, and the intruder's learned preferences stay empty
    const mine = (await owner.get(`/api/ideas/${idea.id}`)).body.idea;
    expect(mine.hook).not.toBe('pwned');
    expect(mine.plannedFor).toBeNull();
    expect((await other.get('/api/auth/me')).body.preferences.learned).toEqual({ notMyStyle: {} });
  });

  it('keeps admin routes admin-only', async () => {
    const { agent } = await login('user@test.dev');
    expect((await agent.get('/api/admin/trends')).status).toBe(403);
    expect((await agent.post('/api/admin/trends').set(CSRF).send({})).status).toBe(403);
    expect((await agent.patch('/api/admin/trends/00000000-0000-4000-8000-000000000000').set(CSRF).send({ status: 'suggested' })).status).toBe(403);
  });

  it('validates inputs on the new endpoints', async () => {
    const { agent, idea } = await ownerWithIdea();
    const bad = [
      agent.patch('/api/account/preferences').set(CSRF).send({ formats: ['tiktok-dance'] }),
      agent.patch('/api/account/preferences').set(CSRF).send({ avoidTopics: Array.from({ length: 20 }, (_, i) => `t${i}`) }),
      agent.patch('/api/account/preferences').set(CSRF).send({ tone: 'angry' }),
      agent.patch(`/api/ideas/${idea.id}`).set(CSRF).send({ dismissReason: 'because' }),
      agent.patch(`/api/ideas/${idea.id}`).set(CSRF).send({ plannedFor: "2027-01-01'; DROP TABLE users;--" }),
      agent.patch(`/api/ideas/${idea.id}/clips/${idea.clips[0].id}`).set(CSRF).send({ startSec: -1, endSec: 2 }),
      agent.get('/api/media/search').query({ q: 'x', mode: 'turbo' }),
      agent.get('/api/media').query({ used: 'maybe' }),
    ];
    for (const res of await Promise.all(bad)) expect(res.status).toBe(400);
    expect((await query('SELECT count(*)::int AS n FROM users')) [0].n).toBeGreaterThan(0);
  });

  it('stores user text verbatim (escaping is the renderer’s job) and never echoes it as HTML', async () => {
    const { agent, idea } = await ownerWithIdea();
    const xss = '<img src=x onerror=alert(1)>';
    const res = await agent.post(`/api/ideas/${idea.id}/apply`).set(CSRF).send({ field: 'hook', value: xss, source: 'user' });
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.idea.hook).toBe(xss);
  });
});
