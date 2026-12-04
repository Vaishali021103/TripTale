import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runMigrations } from '../../src/db/migrate.js';
import { pool, query } from '../../src/db/pool.js';
import { analysesRepo, mediaRepo, type NewSegment } from '../../src/db/repos/media.js';
import { embedForMedia } from '../../src/jobs/processors/analyzeMedia.js';
import { sweepExpiredPreviews } from '../../src/jobs/retention.js';
import { getStorage, storageKeys } from '../../src/storage/ObjectStorage.js';
import { buildCatalog } from '../../src/strategist/catalog.js';

const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };

async function login() {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/dev-login').set(CSRF).send({ email: 'p1@test.dev', name: 'P1' });
  return { agent, userId: res.body.user.id as string };
}

async function makeTrip(agent: request.Agent) {
  return (await agent.post('/api/trips').set(CSRF).send({ name: 'Alps', destination: 'Switzerland' })).body.trip as { id: string };
}

interface Seed {
  filename: string;
  mediaType: 'photo' | 'video';
  provider?: 'google_photos' | 'upload';
  capturedAt?: string;
  hook?: number;
  crop9x16?: number;
  durationSec?: number;
  segments?: Array<Partial<NewSegment> & { startSec: number; endSec: number }>;
}

async function seedMedia(tripId: string, userId: string, s: Seed) {
  const { item } = await mediaRepo.upsertDiscovered({
    tripId,
    userId,
    sourceId: null,
    provider: s.provider ?? 'google_photos',
    sourceMediaId: s.filename,
    filename: s.filename,
    mediaType: s.mediaType,
    mimeType: s.mediaType === 'photo' ? 'image/jpeg' : 'video/mp4',
    capturedAt: s.capturedAt ?? null,
  });
  await mediaRepo.update(item.id, { status: 'ready', durationSec: s.durationSec ?? null, width: 1920, height: 1080 });
  await analysesRepo.save(
    {
      mediaId: item.id,
      tripId,
      analysisVersion: 2,
      provider: 'mock',
      model: 'mock-v1',
      isMock: true,
      description: `${s.filename} description`,
      category: 'mountain',
      tags: ['mountain'],
      locationName: null,
      locationConfidence: 0,
      locationBasis: 'none',
      visualQuality: 'high',
      aestheticScore: 80,
      openingShotScore: 70,
      contentPotential: ['cinematic travel'],
      transcript: null,
      data: {},
      searchDocument: `${s.filename} mountain lake view`,
      hookStrength: s.hook ?? 50,
      crop9x16: s.crop9x16 ?? 50,
      crop4x5: 90,
      textSpace: 'top',
      emotion: 'awe',
      formatFit: ['reel_hook'],
      subjectBox: null,
    },
    (s.segments ?? []).map((g) => ({
      description: 'mountain lake segment',
      potential: ['opening shot'],
      shotType: null,
      cameraMovement: null,
      qualityScore: 80,
      tags: ['mountain'],
      searchDocument: 'mountain lake segment opening',
      hookStrength: 50,
      crop9x16: 50,
      energy: 'gentle' as const,
      loopable: false,
      subjectBox: null,
      ...g,
    }))
  );
  await embedForMedia({ id: item.id, tripId, userId });
  return item;
}

/** Gives an item real thumbnail/preview files in storage, generated `daysAgo` days ago. */
async function givePreviews(mediaId: string, tripId: string, userId: string, daysAgo: number) {
  const tmp = path.join(os.tmpdir(), `tt-test-${mediaId}.jpg`);
  await fs.writeFile(tmp, 'fake-bytes');
  const thumb = storageKeys.thumbnail(userId, tripId, mediaId);
  const preview = storageKeys.preview(userId, tripId, mediaId, 'jpg');
  await getStorage().putFile(thumb, tmp, 'image/jpeg');
  await getStorage().putFile(preview, tmp, 'image/jpeg');
  await fs.rm(tmp, { force: true });
  await query(
    `UPDATE media_items SET thumbnail_key = $2, preview_key = $3, previews_created_at = now() - make_interval(days => $4) WHERE id = $1`,
    [mediaId, thumb, preview, daysAgo]
  );
  return { thumb, preview };
}

beforeAll(async () => {
  await runMigrations();
});
beforeEach(async () => {
  await query('TRUNCATE users, trends RESTART IDENTITY CASCADE');
});
afterAll(async () => {
  await pool.end();
});

describe('Google Photos preview retention (30 days)', () => {
  it('deletes expired Google Photos previews but keeps analysis, and leaves fresh items and uploads alone', async () => {
    const { agent, userId } = await login();
    const trip = await makeTrip(agent);
    const old = await seedMedia(trip.id, userId, { filename: 'old.jpg', mediaType: 'photo' });
    const fresh = await seedMedia(trip.id, userId, { filename: 'fresh.jpg', mediaType: 'photo' });
    const upload = await seedMedia(trip.id, userId, { filename: 'mine.jpg', mediaType: 'photo', provider: 'upload' });
    const oldFiles = await givePreviews(old.id, trip.id, userId, 31);
    await givePreviews(fresh.id, trip.id, userId, 5);
    await givePreviews(upload.id, trip.id, userId, 90);

    expect(await sweepExpiredPreviews(30)).toBe(1);

    const after = await mediaRepo.get(old.id);
    expect(after).toMatchObject({ thumbnailKey: null, previewKey: null, status: 'ready' });
    expect(after!.previewsExpiredAt).not.toBeNull();
    expect(await getStorage().stat(oldFiles.thumb)).toBeNull();
    expect(await analysesRepo.getLatest(old.id)).not.toBeNull(); // ideas keep working
    expect((await mediaRepo.get(fresh.id))!.previewKey).not.toBeNull();
    expect((await mediaRepo.get(upload.id))!.previewKey).not.toBeNull(); // direct uploads are not Google data

    // The trip shows why previews disappeared
    const events = (await agent.get(`/api/trips/${trip.id}`)).body.events as Array<{ message: string }>;
    expect(events.some((e) => /after 30 days/.test(e.message))).toBe(true);
    expect(await sweepExpiredPreviews(30)).toBe(0); // idempotent
  });

  it('re-picking an expired item in Google Photos queues it for fresh previews (analysis stays cached)', async () => {
    const { agent, userId } = await login();
    const trip = await makeTrip(agent);
    const item = await seedMedia(trip.id, userId, { filename: 'again.jpg', mediaType: 'photo' });
    await givePreviews(item.id, trip.id, userId, 40);
    await sweepExpiredPreviews(30);

    const { item: repicked, created } = await mediaRepo.upsertDiscovered({
      tripId: trip.id,
      userId,
      sourceId: null,
      provider: 'google_photos',
      sourceMediaId: 'again.jpg',
      filename: 'again.jpg',
      mediaType: 'photo',
      mimeType: 'image/jpeg',
    });
    expect(created).toBe(false);
    expect(repicked).toMatchObject({ id: item.id, status: 'pending', analysisStatus: 'analyzed' });
  });
});

describe('Instagram search filters', () => {
  it('filters by hook strength and vertical (9:16) crop safety, on photos and video segments', async () => {
    const { agent, userId } = await login();
    const trip = await makeTrip(agent);
    await seedMedia(trip.id, userId, { filename: 'weak.jpg', mediaType: 'photo', hook: 30, crop9x16: 100 });
    await seedMedia(trip.id, userId, { filename: 'strong-wide.jpg', mediaType: 'photo', hook: 85, crop9x16: 40 });
    await seedMedia(trip.id, userId, {
      filename: 'clip.mp4',
      mediaType: 'video',
      durationSec: 30,
      segments: [
        { startSec: 0, endSec: 5, hookStrength: 90, crop9x16: 100 },
        { startSec: 10, endSec: 15, hookStrength: 20, crop9x16: 100 },
      ],
    });

    const strong = (await agent.get('/api/media/search').query({ q: 'mountain lake', minHook: 80 })).body.hits as Array<{ filename: string; startSec: number | null; hookStrength: number }>;
    expect(strong.every((h) => h.hookStrength >= 80)).toBe(true);
    expect(strong.map((h) => `${h.filename}@${h.startSec}`).sort()).toEqual(['clip.mp4@0', 'strong-wide.jpg@null']);

    const vertical = (await agent.get('/api/media/search').query({ q: 'mountain lake', minHook: 80, verticalSafe: 'true' })).body.hits as Array<{ filename: string }>;
    expect(vertical.map((h) => h.filename)).toEqual(['clip.mp4']);
  });
});

describe('trip timeline + strategist catalog', () => {
  it('groups media into days and exposes Instagram signals and days to the strategist', async () => {
    const { agent, userId } = await login();
    const trip = await makeTrip(agent);
    await seedMedia(trip.id, userId, { filename: 'd1a.jpg', mediaType: 'photo', capturedAt: '2026-05-01T08:00:00Z', hook: 88, crop9x16: 100 });
    await seedMedia(trip.id, userId, { filename: 'd1b.jpg', mediaType: 'photo', capturedAt: '2026-05-01T08:20:00Z' });
    await seedMedia(trip.id, userId, { filename: 'd2.jpg', mediaType: 'photo', capturedAt: '2026-05-02T10:00:00Z', crop9x16: 40 });

    const timeline = (await agent.get(`/api/trips/${trip.id}/timeline`)).body;
    expect(timeline.days).toHaveLength(2);
    expect(timeline.days[0].stops[0].mediaIds).toHaveLength(2);

    const catalog = await buildCatalog(trip.id);
    expect(catalog.text).toMatch(/d1a\.jpg" \| day1 \| photo \| q80 opener70 hook88 9:16ok/);
    expect(catalog.text).toMatch(/d2\.jpg" \| day2 \| .*9:16cut60%/);
  });

  it("does not expose another user's timeline", async () => {
    const { agent } = await login();
    const trip = await makeTrip(agent);
    const other = request.agent(app);
    await other.post('/api/auth/dev-login').set(CSRF).send({ email: 'other@test.dev' });
    expect((await other.get(`/api/trips/${trip.id}/timeline`)).status).toBe(404);
  });
});
