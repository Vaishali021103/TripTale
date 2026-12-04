import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { eventsRepo } from '../db/repos/media.js';
import { childLogger } from '../lib/logger.js';
import { getStorage, storageKeys } from '../storage/ObjectStorage.js';

const log = childLogger('retention');

/**
 * Google Photos retention (decision B): thumbnails and previews of items imported through the Picker are
 * deleted PREVIEW_RETENTION_DAYS after they were generated. The AI analysis, segments and Google media
 * IDs are kept, so ideas stay intact; re-picking the items in Google Photos regenerates previews at no AI cost.
 * Direct uploads are the user's own files given to TripTale and are not affected.
 */
export async function sweepExpiredPreviews(retentionDays = env.PREVIEW_RETENTION_DAYS, batchSize = 200): Promise<number> {
  const storage = getStorage();
  let total = 0;
  for (;;) {
    const batch = await query<{ id: string; trip_id: string; user_id: string }>(
      `SELECT id, trip_id, user_id FROM media_items
       WHERE provider = 'google_photos'
         AND (thumbnail_key IS NOT NULL OR preview_key IS NOT NULL)
         AND COALESCE(previews_created_at, updated_at) < now() - make_interval(days => $1)
       ORDER BY previews_created_at NULLS FIRST
       LIMIT $2`,
      [retentionDays, batchSize]
    );
    if (!batch.length) break;
    for (const m of batch) {
      await storage.deletePrefix(storageKeys.mediaPrefix(m.user_id, m.trip_id, m.id));
      await query(
        `UPDATE media_items SET thumbnail_key = NULL, preview_key = NULL, previews_expired_at = now(), updated_at = now()
         WHERE id = $1`,
        [m.id]
      );
    }
    const perTrip = new Map<string, number>();
    for (const m of batch) perTrip.set(m.trip_id, (perTrip.get(m.trip_id) ?? 0) + 1);
    for (const [tripId, n] of perTrip) {
      await eventsRepo.log(
        tripId,
        'retention',
        `Removed previews of ${n} Google Photos item${n === 1 ? '' : 's'} after ${retentionDays} days. Your ideas and analysis are kept; re-select them in Google Photos to preview again.`
      );
    }
    total += batch.length;
    if (batch.length < batchSize) break;
  }
  if (total) log.info({ total, retentionDays }, 'Expired Google Photos previews');
  return total;
}
