import { mediaRepo, mediaSourcesRepo } from '../../db/repos/media.js';
import { query } from '../../db/pool.js';
import { getGoogleAccessToken } from '../../integrations/google/oauth.js';
import { PickerApiError, photosPicker } from '../../integrations/google/photosPicker.js';
import { childLogger } from '../../lib/logger.js';
import type { MediaItem } from '../../types/domain.js';
import type { MediaProvider } from './MediaProvider.js';

const log = childLogger('google-photos');
const BASE_URL_MAX_AGE_MS = 50 * 60_000; // Picker baseUrls are valid for ~60 minutes

export class SelectionExpiredError extends Error {
  constructor() {
    super('The Google Photos selection has expired. Re-open the picker to select these items again — already imported media is kept.');
  }
}

/**
 * Re-lists the picker session to refresh short-lived baseUrls for every pending item in it.
 * Returns false when the session no longer exists.
 */
async function refreshBaseUrls(userId: string, sourceId: string): Promise<boolean> {
  const source = await mediaSourcesRepo.get(sourceId);
  if (!source?.externalSessionId) return false;
  const token = await getGoogleAccessToken(userId);
  try {
    const items = await photosPicker.listAllMediaItems(token, source.externalSessionId);
    const now = new Date().toISOString();
    for (const it of items) {
      await query(
        `UPDATE media_items SET source_metadata = source_metadata || jsonb_build_object('baseUrl', $3::text, 'baseUrlFetchedAt', $4::text)
         WHERE source_id = $1 AND source_media_id = $2`,
        [sourceId, it.id, it.mediaFile.baseUrl, now]
      );
    }
    return true;
  } catch (err) {
    if (err instanceof PickerApiError && [400, 403, 404].includes(err.httpStatus)) return false;
    throw err;
  }
}

export class GooglePhotosProvider implements MediaProvider {
  readonly id = 'google_photos' as const;

  async fetchOriginal(item: MediaItem, destPath: string): Promise<void> {
    let current = item;
    const fetchedAt = Date.parse(String(current.sourceMetadata.baseUrlFetchedAt ?? ''));
    if (!current.sourceMetadata.baseUrl || !(Date.now() - fetchedAt < BASE_URL_MAX_AGE_MS)) {
      if (!current.sourceId || !(await refreshBaseUrls(item.userId, current.sourceId))) throw new SelectionExpiredError();
      current = (await mediaRepo.get(item.id))!;
    }
    const token = await getGoogleAccessToken(item.userId);
    const isVideo = item.mediaType === 'video';
    try {
      await photosPicker.download(token, { baseUrl: String(current.sourceMetadata.baseUrl), isVideo }, destPath);
    } catch (err) {
      // Expired/revoked baseUrl: refresh once and retry
      if (err instanceof PickerApiError && [401, 403, 404].includes(err.httpStatus) && current.sourceId) {
        log.info({ mediaId: item.id }, 'baseUrl rejected; refreshing from picker session');
        if (!(await refreshBaseUrls(item.userId, current.sourceId))) throw new SelectionExpiredError();
        const refreshed = (await mediaRepo.get(item.id))!;
        await photosPicker.download(token, { baseUrl: String(refreshed.sourceMetadata.baseUrl), isVideo }, destPath);
        return;
      }
      throw err;
    }
  }

  /** Nothing is stored for Google items; the picker session is deleted when the whole source finishes. */
  async releaseOriginal(): Promise<void> {}
}
