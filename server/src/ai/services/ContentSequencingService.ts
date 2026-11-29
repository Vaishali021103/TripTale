import { getAIProvider } from '../aiRegistry.js';
import type { ContentSequenceOutput } from '../AIProvider.js';
import type { MediaItemRecord, TripRecord } from '../../types/domain.js';

export class ContentSequencingService {
  async sequence(trip: TripRecord, mediaItems: MediaItemRecord[]): Promise<ContentSequenceOutput> {
    const provider = getAIProvider();
    return provider.sequenceContent({ trip, mediaItems });
  }
}

export const contentSequencingService = new ContentSequencingService();
