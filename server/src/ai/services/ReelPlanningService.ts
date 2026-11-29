import { getAIProvider } from '../aiRegistry.js';
import type { ReelPlanOutput } from '../AIProvider.js';
import type { AspectRatio, MediaItemRecord, TripRecord, VisualStyle } from '../../types/domain.js';

export class ReelPlanningService {
  async createPlan(
    trip: TripRecord,
    mediaItems: MediaItemRecord[],
    aspectRatio: AspectRatio,
    visualStyle: VisualStyle
  ): Promise<ReelPlanOutput> {
    const provider = getAIProvider();
    return provider.planReel({
      trip,
      mediaItems,
      aspectRatio,
      visualStyle,
    });
  }
}

export const reelPlanningService = new ReelPlanningService();
