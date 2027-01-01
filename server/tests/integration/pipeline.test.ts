import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runMigrations } from '../../src/db/migrate.js';
import { pool, query } from '../../src/db/pool.js';
import { runsRepo } from '../../src/db/repos/ideas.js';
import { analyzeMedia } from '../../src/jobs/processors/analyzeMedia.js';
import { processMedia } from '../../src/jobs/processors/processMedia.js';
import { runStrategist } from '../../src/strategist/strategistService.js';
import { seedEvergreenTrends } from '../../src/trends/trendService.js';

/**
 * The real media pipeline with real files: upload → process (sharp / ffmpeg) → analyze (mock AI) →
 * search → strategist → stream → delete. Jobs are run directly instead of through the queue.
 */
const app = createApp();
const CSRF = { 'X-Requested-With': 'triptale' };
let dir: string;
const f = (name: string) => path.join(dir, name);
const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);

beforeAll(async () => {
  await runMigrations();
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'triptale-fixtures-'));
  // Portrait photo, a PNG, a 6 s video with two hard scene changes, a byte-identical copy, a corrupt "jpg"
  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=size=1200x1600:rate=1', '-frames:v', '1', f('portrait.jpg'));
  ffmpeg('-f', 'lavfi', '-i', 'mandelbrot=size=800x600:rate=1', '-frames:v', '1', f('landscape.png'));
  ffmpeg(
    '-f', 'lavfi', '-i', 'color=c=red:size=640x360:duration=2:rate=25',
    '-f', 'lavfi', '-i', 'testsrc2=size=640x360:duration=2:rate=25',
    '-f', 'lavfi', '-i', 'color=c=blue:size=640x360:duration=2:rate=25',
    '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]', '-map', '[v]', '-pix_fmt', 'yuv420p', f('scenes.mp4')
  );
  await fs.copyFile(f('portrait.jpg'), f('portrait-copy.jpg'));
  await fs.writeFile(f('broken.jpg'), Buffer.from('this is not a jpeg at all'));
  await fs.writeFile(f('notes.txt'), 'hello');
});
beforeEach(async () => {
  await query('TRUNCATE users, trends RESTART IDENTITY CASCADE');
  await seedEvergreenTrends();
});
afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true });
  await pool.end();
});

async function login(email: string) {
  const agent = request.agent(app);
  const user = (await agent.post('/api/auth/dev-login').set(CSRF).send({ email })).body.user;
  return { agent, user };
}

/** Runs a job the way a worker would, swallowing the rethrow a failed attempt produces. */
async function run(job: (id: string, attempt: number, max: number) => Promise<void>, id: string) {
  await job(id, 1, 1).catch(() => undefined);
}

describe('media pipeline with real files', () => {
  it('uploads, processes, analyzes, searches, streams and deletes', async () => {
    const { agent } = await login('p@test.dev');
    const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Real files', destination: 'Iceland' })).body.trip;

    // Unsupported types are refused before anything is stored
    const bad = await agent.post(`/api/trips/${trip.id}/uploads`).set(CSRF).attach('files', f('notes.txt'));
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');

    const up = await agent
      .post(`/api/trips/${trip.id}/uploads`)
      .set(CSRF)
      .attach('files', f('portrait.jpg'))
      .attach('files', f('landscape.png'))
      .attach('files', f('scenes.mp4'))
      .attach('files', f('portrait-copy.jpg'))
      .attach('files', f('broken.jpg'));
    expect(up.status).toBe(201);
    expect(up.body.mediaIds).toHaveLength(5);
    const [portrait, png, video, copy, broken] = up.body.mediaIds as string[];

    for (const id of up.body.mediaIds) await run(processMedia, id);
    const get = async (id: string) => (await agent.get(`/api/media/${id}`)).body.media;

    const p = await get(portrait);
    expect(p).toMatchObject({ status: 'ready', mediaType: 'photo', width: 1200, height: 1600 });
    expect(p.thumbnailKey).toBeTruthy();
    expect((await get(png))).toMatchObject({ status: 'ready', width: 800, height: 600 });
    const v = await get(video);
    expect(v).toMatchObject({ status: 'ready', mediaType: 'video', width: 640, height: 360 });
    expect(v.durationSec).toBeCloseTo(6, 0);
    expect((await get(copy))).toMatchObject({ status: 'duplicate' });
    const b = await get(broken);
    expect(b.status).toBe('failed');
    expect(b.error).toBeTruthy();

    // Thumbnails and previews stream; video previews support Range requests for seeking
    const thumb = await agent.get(`/api/media/${portrait}/thumbnail`);
    expect(thumb.status).toBe(200);
    expect(thumb.headers['content-type']).toMatch(/^image\//);
    const range = await agent.get(`/api/media/${video}/preview`).set('Range', 'bytes=0-99');
    expect(range.status).toBe(206);
    expect(range.headers['content-range']).toMatch(/^bytes 0-99\//);
    expect(Number(range.headers['content-length'])).toBe(100);

    // Another user can't read them
    const { agent: other } = await login('other@test.dev');
    expect((await other.get(`/api/media/${portrait}/thumbnail`)).status).toBe(404);

    // Analysis (mock AI) finds scenes in the video and makes everything searchable
    for (const id of [portrait, png, video]) await run(analyzeMedia, id);
    const va = await get(video);
    expect(va.analysisStatus).toBe('analyzed');
    expect(va.segments.length).toBeGreaterThanOrEqual(2);
    for (const s of va.segments) {
      expect(s.startSec).toBeGreaterThanOrEqual(0);
      expect(s.endSec).toBeLessThanOrEqual(6.1);
    }
    const progress = (await agent.get(`/api/trips/${trip.id}/progress`)).body;
    expect(progress.stats).toMatchObject({ analyzed: 3, failed: 1, duplicates: 1 });
    expect(progress.discoveries.length).toBeGreaterThan(0);
    const hits = (await agent.get('/api/media/search').query({ q: 'scenes', mode: 'keyword' })).body.hits;
    expect(hits.some((h: { mediaId: string }) => h.mediaId === video)).toBe(true);

    // Strategist turns the uploads into ideas whose clips stay inside the real video
    await runStrategist((await runsRepo.create(trip.id, p.userId)).id);
    const ideas = (await agent.get('/api/ideas').query({ tripId: trip.id })).body.ideas;
    expect(ideas.length).toBeGreaterThan(0);
    for (const i of ideas)
      for (const c of i.clips) {
        expect([portrait, png, video]).toContain(c.mediaId);
        if (c.startSec !== null) expect(c.endSec).toBeLessThanOrEqual(6.1);
      }

    // A failed item can be retried
    const retried = await agent.post(`/api/media/${broken}/retry`).set(CSRF);
    expect(retried.body.media.status).toBe('pending');

    // Deleting removes the item and its files
    expect((await agent.delete(`/api/media/${png}`).set(CSRF)).status).toBe(204);
    expect((await agent.get(`/api/media/${png}`)).status).toBe(404);
    expect((await agent.get(`/api/media/${png}/thumbnail`)).status).toBe(404);
  });

  it('marks exactly one of two identical files as a duplicate even when both process at once', async () => {
    const { agent } = await login('p@test.dev');
    const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Race', destination: 'Rome' })).body.trip;
    for (let round = 0; round < 3; round++) {
      const up = await agent.post(`/api/trips/${trip.id}/uploads`).set(CSRF).attach('files', f('landscape.png')).attach('files', f('landscape.png'));
      await Promise.all(up.body.mediaIds.map((id: string) => run(processMedia, id)));
      const statuses = await Promise.all(up.body.mediaIds.map(async (id: string) => (await agent.get(`/api/media/${id}`)).body.media.status));
      const all = (await query<{ status: string }>("SELECT status FROM media_items WHERE trip_id = $1 AND status <> 'duplicate'", [trip.id])).map((r) => r.status);
      expect(all).toEqual(['ready']); // one survivor across every round
      expect(statuses.filter((s: string) => s === 'duplicate').length).toBeGreaterThanOrEqual(1);
    }
  });

  it('deleting a trip removes its media, ideas and files', async () => {
    const { agent } = await login('p@test.dev');
    const trip = (await agent.post('/api/trips').set(CSRF).send({ name: 'Short', destination: 'Oslo' })).body.trip;
    const up = await agent.post(`/api/trips/${trip.id}/uploads`).set(CSRF).attach('files', f('portrait.jpg'));
    const [id] = up.body.mediaIds;
    await run(processMedia, id);
    const thumbKey = (await agent.get(`/api/media/${id}`)).body.media.thumbnailKey as string;
    const onDisk = path.join('./.test-storage', thumbKey);
    await expect(fs.stat(onDisk)).resolves.toBeTruthy();
    expect((await agent.delete(`/api/trips/${trip.id}`).set(CSRF)).status).toBe(204);
    expect((await agent.get(`/api/trips/${trip.id}`)).status).toBe(404);
    expect((await query('SELECT 1 FROM media_items WHERE id = $1', [id])).length).toBe(0);
    await expect(fs.stat(onDisk)).rejects.toThrow();
  });
});
