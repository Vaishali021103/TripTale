import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { runsRepo } from '../../db/repos/ideas.js';
import { eventsRepo, mediaRepo, mediaSourcesRepo } from '../../db/repos/media.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { getGoogleAccessToken } from '../../integrations/google/oauth.js';
import { classifyGooglePhotosUrl, parseDurationMs, photosPicker, PickerApiError } from '../../integrations/google/photosPicker.js';
import { enqueue } from '../../jobs/queues.js';
import { embedForMedia } from '../../jobs/processors/analyzeMedia.js';
import { query } from '../../db/pool.js';
import { getStorage, storageKeys } from '../../storage/ObjectStorage.js';
import { getTripTimeline } from '../../instagram/timelineService.js';
import { AppError } from '../../utils/AppError.js';
import { userId } from '../auth.js';
import { handler, idParam } from '../util.js';

export const tripRouter = Router();

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional()
  .transform((v) => v || null);

const TripInput = z
  .object({
    name: z.string().trim().min(1).max(120),
    destination: z.string().trim().max(160).default(''),
    description: z.string().trim().max(1000).default(''),
    startDate: dateStr,
    endDate: dateStr,
    albumUrl: z.string().trim().max(500).nullable().optional(),
  })
  .refine((t) => !t.startDate || !t.endDate || t.startDate <= t.endDate, { message: 'End date must be after start date' });

/**
 * Explains, in user terms, what TripTale can do with a pasted Google Photos link. Since 31 Mar 2025,
 * Google's APIs don't let third-party apps read shared albums by link, so we route users to the Picker.
 */
function albumLinkAssessment(url: string | null | undefined) {
  if (!url) return null;
  const c = classifyGooglePhotosUrl(url);
  if (!c.valid) {
    return {
      valid: false,
      kind: c.kind,
      canImportDirectly: false,
      message: "That doesn't look like a Google Photos link. Album links look like https://photos.app.goo.gl/… or https://photos.google.com/share/…",
    };
  }
  return {
    valid: true,
    kind: c.kind,
    canImportDirectly: false,
    message:
      "Got your album link. Google doesn't allow apps to read albums straight from a link anymore, so I'll open Google Photos for you: just open this album there and select everything you want me to look at.",
  };
}

async function ownTrip(req: Parameters<typeof userId>[0], tripId: string) {
  const trip = await tripsRepo.getForUser(tripId, userId(req));
  if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
  return trip;
}

tripRouter.get(
  '/',
  handler(async (req, res) => {
    res.json({ trips: await tripsRepo.listForUser(userId(req)) });
  })
);

tripRouter.post(
  '/',
  handler(async (req, res) => {
    const input = TripInput.parse(req.body);
    const assessment = albumLinkAssessment(input.albumUrl);
    const trip = await tripsRepo.create(userId(req), {
      name: input.name,
      destination: input.destination,
      description: input.description,
      startDate: input.startDate,
      endDate: input.endDate,
      albumUrl: assessment?.valid ? classifyGooglePhotosUrl(input.albumUrl!).normalized : null,
    });
    res.status(201).json({ trip, albumLink: assessment });
  })
);

tripRouter.get(
  '/:tripId',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    const [sources, latestRun, events] = await Promise.all([
      mediaSourcesRepo.listForTrip(trip.id),
      runsRepo.latestForTrip(trip.id),
      eventsRepo.recent(trip.id, 20),
    ]);
    res.json({ trip, sources, latestRun, events, albumLink: albumLinkAssessment(trip.albumUrl) });
  })
);

tripRouter.patch(
  '/:tripId',
  handler(async (req, res) => {
    await ownTrip(req, idParam(req, 'tripId'));
    const patch = z
      .object({
        name: z.string().trim().min(1).max(120).optional(),
        destination: z.string().trim().max(160).optional(),
        description: z.string().trim().max(1000).optional(),
        startDate: dateStr,
        endDate: dateStr,
        albumUrl: z.string().trim().max(500).nullable().optional(),
        coverMediaId: z.string().uuid().nullable().optional(),
      })
      .parse(req.body);
    const clean = Object.fromEntries(Object.entries(patch).filter(([k, v]) => v !== undefined && k in req.body));
    if ('albumUrl' in clean && clean.albumUrl) {
      const c = classifyGooglePhotosUrl(String(clean.albumUrl));
      if (!c.valid) throw new AppError(albumLinkAssessment(String(clean.albumUrl))!.message, 400, 'INVALID_ALBUM_URL');
      clean.albumUrl = c.normalized;
    }
    const trip = await tripsRepo.update(idParam(req, 'tripId'), userId(req), clean);
    res.json({ trip, albumLink: albumLinkAssessment(trip?.albumUrl) });
  })
);

/** Deletes the trip, all derived data, and every stored thumbnail/preview. */
tripRouter.delete(
  '/:tripId',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    await getStorage().deletePrefix(storageKeys.tripPrefix(trip.userId, trip.id));
    await tripsRepo.delete(trip.id, trip.userId);
    res.status(204).end();
  })
);

/**
 * What analysis has found so far, shown while the trip is still being worked on (labor illusion done
 * honestly): top scene categories with counts, and the most recently analyzed items as thumbnails.
 */
async function tripDiscoveries(tripId: string) {
  const [categories, recent] = await Promise.all([
    query<{ category: string; count: number }>(
      `SELECT a.category, count(*)::int AS count FROM media_analyses a
       JOIN media_items m ON m.id = a.media_id AND m.analysis_version = a.analysis_version
       WHERE m.trip_id = $1 AND a.category IS NOT NULL GROUP BY a.category ORDER BY count DESC, a.category LIMIT 6`,
      [tripId]
    ),
    query<{ id: string; media_type: string; filename: string }>(
      `SELECT m.id, m.media_type, m.filename FROM media_analyses a
       JOIN media_items m ON m.id = a.media_id AND m.analysis_version = a.analysis_version
       WHERE m.trip_id = $1 ORDER BY a.created_at DESC LIMIT 8`,
      [tripId]
    ),
  ]);
  return {
    discoveries: categories,
    recentlyAnalyzed: recent.map((r) => ({ mediaId: r.id, mediaType: r.media_type, filename: r.filename })),
  };
}

/** Polled by the UI: processing/analysis counts, sources, recent activity and discoveries so far. */
tripRouter.get(
  '/:tripId/progress',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    const [sources, latestRun, events, found] = await Promise.all([
      mediaSourcesRepo.listForTrip(trip.id),
      runsRepo.latestForTrip(trip.id),
      eventsRepo.recent(trip.id, 15),
      tripDiscoveries(trip.id),
    ]);
    res.json({ stats: trip.stats, sources, latestRun, events, ...found });
  })
);

/** Days and stops of the trip, grouped by capture time. */
tripRouter.get(
  '/:tripId/timeline',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    res.json(await getTripTimeline(trip.id));
  })
);

/** Resumes interrupted work: re-enqueues anything not finished (enqueueing is idempotent). */
tripRouter.post(
  '/:tripId/resume',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    await mediaRepo.resetStuck(trip.id);
    const toProcess = await mediaRepo.listIdsByStatus(trip.id, ['pending']);
    const toAnalyze = await mediaRepo.listIdsNeedingAnalysis(trip.id, env.ANALYSIS_VERSION);
    await enqueue.process(toProcess);
    if (toAnalyze.length) {
      await query("UPDATE media_items SET analysis_status = 'queued' WHERE id = ANY($1)", [toAnalyze]);
      await enqueue.analyze(toAnalyze);
    }
    // Backfill embeddings that failed earlier
    const missing = await query<{ media_id: string }>(
      `SELECT DISTINCT media_id FROM (
         SELECT media_id FROM media_analyses WHERE trip_id = $1 AND embedding IS NULL
         UNION SELECT media_id FROM video_segments WHERE trip_id = $1 AND embedding IS NULL) x LIMIT 200`,
      [trip.id]
    );
    for (const m of missing) await embedForMedia({ id: m.media_id, tripId: trip.id, userId: trip.userId }).catch(() => undefined);
    await eventsRepo.log(trip.id, 'process', `Resumed: ${toProcess.length} to process, ${toAnalyze.length} to analyze`);
    res.json({ queuedProcessing: toProcess.length, queuedAnalysis: toAnalyze.length, embeddingsBackfilled: missing.length });
  })
);

// ---------- Google Photos Picker ----------

tripRouter.post(
  '/:tripId/google-photos/sessions',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    const token = await getGoogleAccessToken(trip.userId); // throws GOOGLE_REAUTH_REQUIRED → client starts OAuth
    // Starting a new selection supersedes any unfinished one: expire it here and delete it at Google
    for (const stale of (await mediaSourcesRepo.listForTrip(trip.id)).filter((s) => s.status === 'awaiting_selection')) {
      if (stale.externalSessionId) await photosPicker.deleteSession(token, stale.externalSessionId).catch(() => undefined);
      await mediaSourcesRepo.update(stale.id, { status: 'expired', error: 'Replaced by a newer selection' });
    }
    let session;
    try {
      session = await photosPicker.createSession(token, env.GOOGLE_PICKER_MAX_ITEMS, crypto.randomUUID());
    } catch (err) {
      if (err instanceof PickerApiError && err.googleStatus === 'FAILED_PRECONDITION') {
        throw new AppError('This Google account has no active Google Photos library.', 409, 'NO_GOOGLE_PHOTOS');
      }
      throw err;
    }
    const source = await mediaSourcesRepo.create({
      tripId: trip.id,
      userId: trip.userId,
      provider: 'google_photos',
      status: 'awaiting_selection',
      externalSessionId: session.id,
      pickerUri: session.pickerUri,
      pickerExpiresAt: session.expireTime ?? null,
      pollIntervalMs: parseDurationMs(session.pollingConfig?.pollInterval) ?? 5000,
    });
    res.status(201).json({ source, pickerUri: `${session.pickerUri.replace(/\/$/, '')}/autoclose` });
  })
);

tripRouter.get(
  '/:tripId/google-photos/sessions/:sourceId',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    const source = await mediaSourcesRepo.get(idParam(req, 'sourceId'));
    if (!source || source.tripId !== trip.id) throw new AppError('Import not found', 404, 'SOURCE_NOT_FOUND');
    if (source.status !== 'awaiting_selection') {
      res.json({ source, done: true });
      return;
    }
    const token = await getGoogleAccessToken(trip.userId);
    try {
      const session = await photosPicker.getSession(token, source.externalSessionId!);
      if (session.mediaItemsSet) {
        await mediaSourcesRepo.update(source.id, { status: 'importing' });
        await enqueue.ingest(source.id);
        await eventsRepo.log(trip.id, 'ingest', 'Got your Google Photos selection. Importing now.');
        res.json({ source: await mediaSourcesRepo.get(source.id), done: true });
        return;
      }
      const timeout = session.pollingConfig?.timeoutIn;
      if (timeout === '0s' || timeout === '0') {
        await mediaSourcesRepo.update(source.id, { status: 'expired', error: 'The picker session timed out before anything was selected.' });
        res.json({ source: await mediaSourcesRepo.get(source.id), done: true });
        return;
      }
      res.json({ source, done: false, pollIntervalMs: parseDurationMs(session.pollingConfig?.pollInterval) ?? source.pollIntervalMs });
    } catch (err) {
      if (err instanceof PickerApiError && [403, 404].includes(err.httpStatus)) {
        await mediaSourcesRepo.update(source.id, { status: 'expired', error: 'This picker session has expired. Start a new selection.' });
        res.json({ source: await mediaSourcesRepo.get(source.id), done: true });
        return;
      }
      throw err;
    }
  })
);

tripRouter.delete(
  '/:tripId/google-photos/sessions/:sourceId',
  handler(async (req, res) => {
    const trip = await ownTrip(req, idParam(req, 'tripId'));
    const source = await mediaSourcesRepo.get(idParam(req, 'sourceId'));
    if (!source || source.tripId !== trip.id) throw new AppError('Import not found', 404, 'SOURCE_NOT_FOUND');
    if (source.status === 'awaiting_selection' && source.externalSessionId) {
      const token = await getGoogleAccessToken(trip.userId).catch(() => null);
      if (token) await photosPicker.deleteSession(token, source.externalSessionId).catch(() => undefined);
      await mediaSourcesRepo.update(source.id, { status: 'expired', error: 'Cancelled' });
    }
    res.status(204).end();
  })
);

// ---------- Direct upload (secondary provider) ----------

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
const VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);

const upload = multer({
  storage: multer.diskStorage({ destination: os.tmpdir() }),
  limits: { fileSize: env.MAX_UPLOAD_FILE_MB * 1024 * 1024, files: env.MAX_FILES_PER_UPLOAD },
  fileFilter: (_req, file, cb) => {
    const mime = file.mimetype.toLowerCase();
    if (IMAGE_TYPES.has(mime) || VIDEO_TYPES.has(mime)) cb(null, true);
    else cb(new AppError(`Unsupported format "${file.mimetype}" (${file.originalname}). Use JPG, PNG, WEBP, AVIF, MP4, MOV or WEBM.`, 400, 'UNSUPPORTED_MEDIA_TYPE'));
  },
});

tripRouter.post(
  '/:tripId/uploads',
  upload.array('files', env.MAX_FILES_PER_UPLOAD),
  handler(async (req, res) => {
    const files = (req.files as Express.Multer.File[]) ?? [];
    try {
      const trip = await ownTrip(req, idParam(req, 'tripId'));
      if (!files.length) throw new AppError('No files received', 400, 'NO_FILES');
      const storage = getStorage();
      const created: string[] = [];
      for (const f of files) {
        const mediaId = crypto.randomUUID();
        const ext = path.extname(f.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 6);
        const stagingKey = storageKeys.staging(trip.userId, trip.id, mediaId, ext);
        await storage.putFile(stagingKey, f.path, f.mimetype);
        const { item } = await mediaRepo.upsertDiscovered({
          tripId: trip.id,
          userId: trip.userId,
          sourceId: null,
          provider: 'upload',
          sourceMediaId: mediaId,
          filename: f.originalname.slice(0, 200),
          mediaType: IMAGE_TYPES.has(f.mimetype.toLowerCase()) ? 'photo' : 'video',
          mimeType: f.mimetype.toLowerCase(),
          fileSize: f.size,
          stagingKey,
        });
        created.push(item.id);
      }
      await enqueue.process(created);
      await eventsRepo.log(trip.id, 'ingest', `Uploaded ${created.length} file${created.length === 1 ? '' : 's'}`);
      res.status(201).json({ mediaIds: created });
    } finally {
      await Promise.all(files.map((f) => fs.rm(f.path, { force: true })));
    }
  })
);
