import { Router, type Response } from 'express';
import { z } from 'zod';
import { MEDIA_CATEGORIES } from '../../types/domain.js';
import { query } from '../../db/pool.js';
import { mediaRepo } from '../../db/repos/media.js';
import { enqueue } from '../../jobs/queues.js';
import { searchMedia } from '../../search/searchService.js';
import { getStorage, storageKeys } from '../../storage/ObjectStorage.js';
import { AppError } from '../../utils/AppError.js';
import { userId } from '../auth.js';
import { handler, idParam } from '../util.js';

export const mediaRouter = Router();

const ListQuery = z.object({
  tripId: z.string().uuid().optional(),
  mediaType: z.enum(['photo', 'video']).optional(),
  status: z.enum(['pending', 'processing', 'ready', 'failed']).optional(),
  category: z.enum(MEDIA_CATEGORIES).optional(),
  used: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true')),
  limit: z.coerce.number().int().min(1).max(200).default(60),
  offset: z.coerce.number().int().min(0).default(0),
});

mediaRouter.get(
  '/',
  handler(async (req, res) => {
    const f = ListQuery.parse(req.query);
    res.json(await mediaRepo.listForUser(userId(req), f));
  })
);

const SearchQuery = z.object({
  q: z.string().trim().min(1).max(300),
  tripId: z.string().uuid().optional(),
  destination: z.string().max(120).optional(),
  mediaType: z.enum(['photo', 'video']).optional(),
  category: z.enum(MEDIA_CATEGORIES).optional(),
  visualQuality: z.enum(['low', 'medium', 'high']).optional(),
  contentPotential: z.string().max(80).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  minHook: z.coerce.number().int().min(0).max(100).optional(),
  verticalSafe: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  used: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true')),
  /** keyword: full-text only, no embedding call (instant, free); full: hybrid with semantic matching */
  mode: z.enum(['keyword', 'full']).default('full'),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});

mediaRouter.get(
  '/search',
  handler(async (req, res) => {
    const { q, ...filters } = SearchQuery.parse(req.query);
    res.json(await searchMedia(userId(req), q, filters));
  })
);

mediaRouter.get(
  '/:mediaId',
  handler(async (req, res) => {
    const item = await mediaRepo.getForUser(idParam(req, 'mediaId'), userId(req));
    if (!item) throw new AppError('Media not found', 404, 'MEDIA_NOT_FOUND');
    res.json({ media: item });
  })
);

/** Streams a stored derivative (thumbnail/preview) with HTTP Range support so videos can seek to timestamps. */
async function streamObject(key: string, rangeHeader: string | undefined, res: Response) {
  const storage = getStorage();
  const match = rangeHeader?.match(/^bytes=(\d*)-(\d*)$/);
  let obj;
  if (match) {
    const info = await storage.stat(key);
    if (!info) throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
    let start = match[1] ? Number(match[1]) : NaN;
    let end = match[2] ? Number(match[2]) : undefined;
    if (Number.isNaN(start)) {
      // suffix range: last N bytes
      start = Math.max(0, info.size - Number(match[2]));
      end = undefined;
    }
    if (start >= info.size) {
      res.status(416).setHeader('Content-Range', `bytes */${info.size}`).end();
      return;
    }
    obj = await storage.get(key, { start, end });
  } else {
    obj = await storage.get(key);
  }
  if (!obj) throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  res.setHeader('Content-Type', obj.contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  if (obj.range) {
    res.status(206);
    res.setHeader('Content-Range', `bytes ${obj.range.start}-${obj.range.end}/${obj.size}`);
    res.setHeader('Content-Length', String(obj.range.end - obj.range.start + 1));
  } else {
    res.setHeader('Content-Length', String(obj.size));
  }
  obj.stream.on('error', () => res.destroy());
  obj.stream.pipe(res);
}

mediaRouter.get(
  '/:mediaId/thumbnail',
  handler(async (req, res) => {
    const item = await mediaRepo.getForUser(idParam(req, 'mediaId'), userId(req));
    if (!item?.thumbnailKey) throw new AppError('Thumbnail not available yet', 404, 'NO_THUMBNAIL');
    await streamObject(item.thumbnailKey, undefined, res);
  })
);

mediaRouter.get(
  '/:mediaId/preview',
  handler(async (req, res) => {
    const item = await mediaRepo.getForUser(idParam(req, 'mediaId'), userId(req));
    if (!item?.previewKey) throw new AppError('Preview not available yet', 404, 'NO_PREVIEW');
    await streamObject(item.previewKey, req.headers.range, res);
  })
);

mediaRouter.post(
  '/:mediaId/retry',
  handler(async (req, res) => {
    const item = await mediaRepo.getForUser(idParam(req, 'mediaId'), userId(req));
    if (!item) throw new AppError('Media not found', 404, 'MEDIA_NOT_FOUND');
    if (item.status === 'failed') {
      await mediaRepo.update(item.id, { status: 'pending', error: null });
      await enqueue.process([item.id]);
    } else if (item.status === 'ready' && ['failed', 'skipped', 'pending'].includes(item.analysisStatus)) {
      await mediaRepo.update(item.id, { analysisStatus: 'queued', error: null });
      await enqueue.analyze([item.id]);
    }
    res.json({ media: await mediaRepo.getForUser(item.id, item.userId) });
  })
);

mediaRouter.delete(
  '/:mediaId',
  handler(async (req, res) => {
    const item = await mediaRepo.delete(idParam(req, 'mediaId'), userId(req));
    if (!item) throw new AppError('Media not found', 404, 'MEDIA_NOT_FOUND');
    const storage = getStorage();
    await storage.deletePrefix(storageKeys.mediaPrefix(item.userId, item.tripId, item.id));
    if (item.stagingKey) await storage.delete(item.stagingKey);
    // The cover falls back to the trip's first remaining thumbnail
    await query('UPDATE trips SET cover_media_id = NULL WHERE id = $1 AND cover_media_id = $2', [item.tripId, item.id]);
    // An idea that lost all of its clips no longer points at real footage
    await query('DELETE FROM content_ideas i WHERE i.trip_id = $1 AND NOT EXISTS (SELECT 1 FROM idea_clips c WHERE c.idea_id = i.id)', [item.tripId]);
    res.status(204).end();
  })
);
