import fs from 'fs/promises';
import { getAIProvider } from '../aiRegistry.js';
import type { MediaAnalysis, MediaItemRecord, TripRecord } from '../../types/domain.js';
import { fromPublicUploadUrl } from '../../utils/fileHelpers.js';

export class VideoSceneAnalysisService {
  async analyzeVideo(media: MediaItemRecord, trip: TripRecord): Promise<MediaAnalysis> {
    const provider = getAIProvider();
    let imageBuffer: Buffer | undefined;
    let imageMimeType: string | undefined;

    if (!provider.isMock && media.thumbnailUrl) {
      try {
        const thumbPath = fromPublicUploadUrl(media.thumbnailUrl);
        imageBuffer = await fs.readFile(thumbPath);
        imageMimeType = 'image/jpeg';
      } catch {
        // Proceed with metadata context if thumbnail wasn't generated
      }
    }

    return provider.analyzeMediaFrame({
      media,
      trip,
      imageBuffer,
      imageMimeType,
    });
  }
}

export const videoSceneAnalysisService = new VideoSceneAnalysisService();
