import { mediaRepo } from '../../db/repos/media.js';
import { getStorage } from '../../storage/ObjectStorage.js';
import type { MediaItem } from '../../types/domain.js';
import type { MediaProvider } from './MediaProvider.js';

/** Direct browser upload. Originals are staged in object storage until processed, then deleted. */
export class UploadProvider implements MediaProvider {
  readonly id = 'upload' as const;

  async fetchOriginal(item: MediaItem, destPath: string): Promise<void> {
    if (!item.stagingKey) throw new Error('Uploaded original is no longer available. Please upload the file again.');
    await getStorage().downloadTo(item.stagingKey, destPath);
  }

  async releaseOriginal(item: MediaItem): Promise<void> {
    if (!item.stagingKey) return;
    await getStorage().delete(item.stagingKey);
    await mediaRepo.update(item.id, { stagingKey: null });
  }
}
