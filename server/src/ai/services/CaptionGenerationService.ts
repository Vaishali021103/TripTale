import { getAIProvider } from '../aiRegistry.js';
import type { CaptionGenerationOutput } from '../AIProvider.js';
import type { CaptionTone, MediaItemRecord, TripRecord } from '../../types/domain.js';

export class CaptionGenerationService {
  async generate(
    trip: TripRecord,
    mediaItems: MediaItemRecord[],
    tone: CaptionTone,
    customContext?: string
  ): Promise<CaptionGenerationOutput> {
    const provider = getAIProvider();
    return provider.generateCaptions({
      trip,
      mediaItems,
      tone,
      customContext,
    });
  }
}

export const captionGenerationService = new CaptionGenerationService();
