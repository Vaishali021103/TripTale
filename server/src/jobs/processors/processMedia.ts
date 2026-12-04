import crypto from 'crypto';
import { createReadStream } from 'fs';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { UnrecoverableError } from 'bullmq';
import { env } from '../../config/env.js';
import { eventsRepo, mediaRepo } from '../../db/repos/media.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { GoogleReauthRequired } from '../../integrations/google/oauth.js';
import { childLogger } from '../../lib/logger.js';
import { extractFrame, probe, transcodePreview } from '../../media/ffmpeg.js';
import { getMediaProvider } from '../../providers/media/index.js';
import { SelectionExpiredError } from '../../providers/media/GooglePhotosProvider.js';
import { getStorage, storageKeys } from '../../storage/ObjectStorage.js';
import { enqueue } from '../queues.js';
import { finalizePickerSourceIfDone } from './ingest.js';

const log = childLogger('process-media');
const PREVIEW_MAX_SEC = 30 * 60;

async function hashFile(filePath: string): Promise<string> {
  const hash = crypto.createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

export async function processMedia(mediaId: string, attempt: number, maxAttempts: number): Promise<void> {
  const item = await mediaRepo.get(mediaId);
  if (!item) return; // deleted meanwhile
  if (item.status === 'ready' || item.status === 'duplicate') return; // idempotent

  await mediaRepo.update(mediaId, { status: 'processing', error: null });
  await mediaRepo.incrementAttempts(mediaId);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'triptale-'));
  const original = path.join(tmp, `original${path.extname(item.filename) || ''}`);
  const storage = getStorage();

  try {
    await getMediaProvider(item.provider).fetchOriginal(item, original);
    const stat = await fs.stat(original);

    // Duplicate detection within the trip (same bytes picked/uploaded twice)
    const contentHash = await hashFile(original);
    const dup = await mediaRepo.findByHash(item.tripId, contentHash, item.id);
    if (dup) {
      await mediaRepo.update(mediaId, { status: 'duplicate', duplicateOf: dup.id, contentHash, fileSize: stat.size });
      await getMediaProvider(item.provider).releaseOriginal(item);
      await eventsRepo.log(item.tripId, 'process', `Skipped ${item.filename}: duplicate of ${dup.filename}`, { mediaId });
      return;
    }

    const thumbKey = storageKeys.thumbnail(item.userId, item.tripId, item.id);
    const thumbPath = path.join(tmp, 'thumb.jpg');

    if (item.mediaType === 'photo') {
      const img = sharp(original, { failOn: 'error' }).rotate();
      const meta = await img.metadata();
      const swap = (meta.orientation ?? 1) >= 5;
      const previewPath = path.join(tmp, 'preview.jpg');
      await sharp(original).rotate().resize(480, 480, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toFile(thumbPath);
      await sharp(original).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84 }).toFile(previewPath);
      const previewKey = storageKeys.preview(item.userId, item.tripId, item.id, 'jpg');
      await storage.putFile(thumbKey, thumbPath, 'image/jpeg');
      await storage.putFile(previewKey, previewPath, 'image/jpeg');
      await mediaRepo.update(mediaId, {
        status: 'ready',
        contentHash,
        fileSize: stat.size,
        width: (swap ? meta.height : meta.width) ?? item.width,
        height: (swap ? meta.width : meta.height) ?? item.height,
        thumbnailKey: thumbKey,
        previewKey,
        previewsExpiredAt: null,
        previewsCreatedAt: new Date().toISOString(),
      });
    } else {
      const info = await probe(original);
      if (!info.durationSec) throw new UnrecoverableError('Could not read video duration — the file may be corrupt.');
      await extractFrame(original, Math.min(1, info.durationSec / 3), thumbPath, 480);
      const previewPath = path.join(tmp, 'preview.mp4');
      await transcodePreview(original, previewPath, PREVIEW_MAX_SEC);
      // Re-probe the proxy: timestamps are validated against what users will actually preview
      const proxyInfo = await probe(previewPath);
      const previewKey = storageKeys.preview(item.userId, item.tripId, item.id, 'mp4');
      await storage.putFile(thumbKey, thumbPath, 'image/jpeg');
      await storage.putFile(previewKey, previewPath, 'video/mp4');
      await mediaRepo.update(mediaId, {
        status: 'ready',
        contentHash,
        fileSize: stat.size,
        width: info.width,
        height: info.height,
        durationSec: Math.min(info.durationSec, proxyInfo.durationSec ?? info.durationSec),
        fps: info.fps,
        hasAudio: info.hasAudio,
        capturedAt: item.capturedAt ?? info.creationTime,
        thumbnailKey: thumbKey,
        previewKey,
        previewsExpiredAt: null,
        previewsCreatedAt: new Date().toISOString(),
      });
    }

    // Original bytes are not retained
    await getMediaProvider(item.provider).releaseOriginal(item);

    const trip = await tripsRepo.getById(item.tripId);
    if (trip && !trip.coverMediaId) await tripsRepo.update(trip.id, trip.userId, { coverMediaId: item.id });

    if (item.analysisStatus !== 'analyzed' || item.analysisVersion !== env.ANALYSIS_VERSION) {
      await mediaRepo.update(mediaId, { analysisStatus: 'queued' });
      await enqueue.analyze([mediaId]);
    }
    await finalizePickerSourceIfDone(item.sourceId);
  } catch (err) {
    const message = (err as Error).message;
    const permanent =
      err instanceof UnrecoverableError || err instanceof SelectionExpiredError || err instanceof GoogleReauthRequired;
    const final = permanent || attempt >= maxAttempts;
    log.warn({ mediaId, attempt, final, err: message }, 'Media processing failed');
    await mediaRepo.update(mediaId, { status: final ? 'failed' : 'pending', error: message.slice(0, 500) });
    if (final) {
      await eventsRepo.log(item.tripId, 'process', `Could not process ${item.filename}: ${message}`, { mediaId, level: 'error' });
      await finalizePickerSourceIfDone(item.sourceId);
    }
    if (permanent && !(err instanceof UnrecoverableError)) throw new UnrecoverableError(message);
    throw err;
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
