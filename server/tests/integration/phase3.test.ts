import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runMigrations } from '../../src/db/migrate.js';
import { pool, query } from '../../src/db/pool.js';
import { runsRepo } from '../../src/db/repos/ideas.js';
import { analysesRepo, mediaRepo } from '../../src/db/repos/media.js';
import { runStrategist } from '../../src/strategist/strategistService.js';
import { seedEvergreenTrends } from '../../src/trends/trendService.js';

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

async function seedTrip() {
  const agent = request.agent(app);
  const user = (await agent.post('/api/auth/dev-login').set(CSRF).send({ email: 'p3@test.dev' })).body.user;
  const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Alps', destination: 'Switzerland' })).body.trip;
  const add = async (name: string, mediaType: 'photo' | 'video', category: string, segments: Array<{ startSec: number; endSec: number }> = []) => {
    const { item } = await mediaRepo.upsertDiscovered({ tripId: trip.id, userId: user.id, sourceId: null, provider: 'upload', sourceMediaId: name, filename: name, mediaType, mimeType: mediaType === 'photo' ? 'image/jpeg' : 'video/mp4' });
    await mediaRepo.update(item.id, { status: 'ready', durationSec: mediaType === 'video' ? 30 : null, width: 1080, height: 1920 });
    await analysesRepo.save(
      { mediaId: item.id, tripId: trip.id, analysisVersion: 2, provider: 'mock', model: 'mock', isMock: true, description: `${category} shot`, category, tags: [category], locationName: null, locationConfidence: 0, locationBasis: 'none', visualQuality: 'high', aestheticScore: 80, openingShotScore: 60, contentPotential: [], transcript: null, data: {}, searchDocument: category, hookStrength: 70, crop9x16: 100, crop4x5: 100, textSpace: 'top', emotion: 'awe', formatFit: [], subjectBox: null },
      segments.map((s) => ({ ...s, description: `${category} moment`, potential: [], shotType: null, cameraMovement: null, qualityScore: 80, tags: [category], searchDocument: category, hookStrength: 75, crop9x16: 100, energy: 'gentle' as const, loopable: false, subjectBox: null }))
    );
  };
  await add('peaks.mp4', 'video', 'mountain', [{ startSec: 0, endSec: 6 }, { startSec: 10, endSec: 16 }]);
  await add('lake.mp4', 'video', 'water', [{ startSec: 2, endSec: 9 }]);
  for (let i = 1; i <= 4; i++) await add(`photo${i}.jpg`, 'photo', i % 2 ? 'mountain' : 'food');
  return { agent, user, trip };
}

describe('recipes end to end (mock AI)', () => {
  it('stores a compiled, Instagram-valid recipe for every idea and serves a shot list', async () => {
    const { agent, user, trip } = await seedTrip();
    await runStrategist((await runsRepo.create(trip.id, user.id)).id);
    const ideas = (await agent.get('/api/ideas').query({ tripId: trip.id })).body.ideas;
    expect(ideas.length).toBeGreaterThan(0);

    for (const idea of ideas) {
      expect(idea.recipe.kind).toMatch(/^(reel|carousel|story|post)$/);
      expect(idea.hashtags.length).toBeLessThanOrEqual(5);
      expect(idea.hashtags).toContain('#switzerland'); // destination tag guaranteed
      expect(idea.recipe.audio.fromVerifiedTrend).toBe(false); // no verified trends → never "trending"
      if (idea.recipe.kind === 'reel') {
        const total = idea.clips.reduce((a: number, c: { durationSec: number | null }) => a + (c.durationSec ?? 0), 0);
        expect(Math.round(total * 10) / 10).toBe(idea.recipe.totalDurationSec);
        for (const c of idea.clips) {
          if (c.startSec !== null) expect(c.endSec - c.startSec).toBeCloseTo(c.durationSec, 1);
          expect(c.crop?.target ?? '9x16').toBe('9x16');
        }
        expect(idea.clips.at(-1).transition).toBe('none');
      }
    }

    const reel = ideas.find((i: { recipe: { kind: string } }) => i.recipe.kind === 'reel');
    const detail = (await agent.get(`/api/ideas/${reel.id}`)).body;
    expect(detail.shotList).toMatch(new RegExp(`^${reel.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(reel`));
    expect(detail.shotList).toMatch(/Clip 1: /);
    expect(detail.idea.clips[0]).toHaveProperty('mediaDurationSec');
  });

  it('keeps old ideas without a recipe readable', async () => {
    const { agent, user, trip } = await seedTrip();
    await runStrategist((await runsRepo.create(trip.id, user.id)).id);
    const [idea] = (await agent.get('/api/ideas').query({ tripId: trip.id })).body.ideas;
    await query("UPDATE content_ideas SET recipe = '{}' WHERE id = $1", [idea.id]);
    const res = await agent.get(`/api/ideas/${idea.id}`);
    expect(res.status).toBe(200);
    expect(res.body.shotList).toContain(idea.title);
  });
});
