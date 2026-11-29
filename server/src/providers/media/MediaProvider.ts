import type { MediaItem, MediaProviderId } from '../../types/domain.js';

/**
 * A media source. Discovery is provider-specific (Picker session, upload request, future Drive/Dropbox
 * listing). Once items are discovered, the processing pipeline only needs these operations.
 */
export interface MediaProvider {
  readonly id: MediaProviderId;
  /** Writes the item's original bytes to a local temp path. */
  fetchOriginal(item: MediaItem, destPath: string): Promise<void>;
  /** Called after processing succeeded and the original is no longer needed. */
  releaseOriginal(item: MediaItem): Promise<void>;
}

const registry = new Map<MediaProviderId, MediaProvider>();

export function registerMediaProvider(p: MediaProvider) {
  registry.set(p.id, p);
}

export function getMediaProvider(id: MediaProviderId): MediaProvider {
  const p = registry.get(id);
  if (!p) throw new Error(`No media provider registered for "${id}"`);
  return p;
}
