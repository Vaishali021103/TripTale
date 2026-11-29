import { UnrecoverableError } from 'bullmq';
import { query } from '../../db/pool.js';
import { eventsRepo, mediaRepo, mediaSourcesRepo } from '../../db/repos/media.js';
import { getGoogleAccessToken, GoogleReauthRequired } from '../../integrations/google/oauth.js';
import { PickerApiError, photosPicker, type PickedMediaItem } from '../../integrations/google/photosPicker.js';
import { childLogger } from '../../lib/logger.js';
import { enqueue } from '../queues.js';

const log = childLogger('ingest');

const SUPPORTED = /^(image\/(jpeg|png|webp|heic|heif|gif|avif)|video\/(mp4|quicktime|webm|3gpp|x-msvideo|x-matroska|mpeg))$/i;

/** Lists everything picked in a Google Photos Picker session and registers it (idempotent). */
export async function ingestPickerSession(sourceId: string): Promise<void> {
  const source = await mediaSourcesRepo.get(sourceId);
  if (!source || source.provider !== 'google_photos' || !source.externalSessionId) {
    throw new UnrecoverableError('Unknown or invalid picker source');
  }
  await mediaSourcesRepo.update(sourceId, { status: 'importing' });

  let items: PickedMediaItem[];
  try {
    const token = await getGoogleAccessToken(source.userId);
    items = await photosPicker.listAllMediaItems(token, source.externalSessionId);
  } catch (err) {
    if (err instanceof GoogleReauthRequired || (err instanceof PickerApiError && [400, 403, 404].includes(err.httpStatus))) {
      await mediaSourcesRepo.update(sourceId, { status: 'failed', error: err.message });
      await eventsRepo.log(source.tripId, 'ingest', `Google Photos import failed: ${err.message}`, { level: 'error' });
      throw new UnrecoverableError(err.message);
    }
    throw err;
  }

  const fetchedAt = new Date().toISOString();
  const photos: string[] = [];
  const videos: string[] = [];
  let skipped = 0;
  for (const it of items) {
    const mime = it.mediaFile?.mimeType ?? '';
    const isVideo = it.type === 'VIDEO' || mime.startsWith('video/');
    if (!SUPPORTED.test(mime)) {
      skipped++;
      continue;
    }
    const meta = it.mediaFile.mediaFileMetadata;
    const { item, created } = await mediaRepo.upsertDiscovered({
      tripId: source.tripId,
      userId: source.userId,
      sourceId,
      provider: 'google_photos',
      sourceMediaId: it.id,
      filename: it.mediaFile.filename || `${it.id.slice(0, 12)}.${isVideo ? 'mp4' : 'jpg'}`,
      mediaType: isVideo ? 'video' : 'photo',
      mimeType: mime,
      width: meta?.width ?? null,
      height: meta?.height ?? null,
      capturedAt: it.createTime ?? null,
      sourceMetadata: {
        baseUrl: it.mediaFile.baseUrl,
        baseUrlFetchedAt: fetchedAt,
        cameraMake: meta?.cameraMake,
        cameraModel: meta?.cameraModel,
        videoProcessingStatus: meta?.videoMetadata?.processingStatus,
        fps: meta?.videoMetadata?.fps,
      },
    });
    if (created || item.status === 'pending') (isVideo ? videos : photos).push(item.id);
  }

  // Photos first (lower number = higher priority): they're quick and give the user something to look at sooner
  await enqueue.process(photos, 1);
  await enqueue.process(videos, 5);
  const queued = photos.length + videos.length;
  await mediaSourcesRepo.update(sourceId, { status: 'imported', itemsDiscovered: items.length });
  await eventsRepo.log(
    source.tripId,
    'ingest',
    `Found ${items.length} item${items.length === 1 ? '' : 's'} in your Google Photos selection` +
      (skipped ? ` (${skipped} unsupported format${skipped === 1 ? '' : 's'} skipped)` : '') +
      `. ${queued} queued for processing.`
  );
  log.info({ sourceId, discovered: items.length, queued }, 'Picker session ingested');
}

/** Deletes the picker session once no item from it still needs its baseUrl. */
export async function finalizePickerSourceIfDone(sourceId: string | null): Promise<void> {
  if (!sourceId) return;
  const source = await mediaSourcesRepo.get(sourceId);
  if (!source?.externalSessionId || source.status !== 'imported') return;
  const rows = await query<{ n: number }>(
    "SELECT count(*)::int AS n FROM media_items WHERE source_id = $1 AND status IN ('pending','processing')",
    [sourceId]
  );
  if (rows[0].n > 0) return;
  try {
    const token = await getGoogleAccessToken(source.userId);
    await photosPicker.deleteSession(token, source.externalSessionId);
  } catch (err) {
    log.warn({ err: (err as Error).message, sourceId }, 'Could not delete picker session (it may already be gone)');
  }
}
