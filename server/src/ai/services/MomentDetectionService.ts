import { getAIProvider } from '../aiRegistry.js';
import type { DetectedMomentOutput } from '../AIProvider.js';
import type { MediaItemRecord, TripRecord } from '../../types/domain.js';

export class MomentDetectionService {
  async detectMoments(trip: TripRecord, mediaItems: MediaItemRecord[]): Promise<DetectedMomentOutput[]> {
    if (mediaItems.length === 0) return [];
    const provider = getAIProvider();
    return provider.detectMoments({ trip, mediaItems });
  }
}

export const momentDetectionService = new MomentDetectionService();
