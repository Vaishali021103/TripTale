import fs from 'fs/promises';
import sharp from 'sharp';
import { getAIProvider } from '../aiRegistry.js';
import type { MediaAnalysis, MediaItemRecord, TripRecord } from '../../types/domain.js';
import { fromPublicUploadUrl } from '../../utils/fileHelpers.js';

export class ImageUnderstandingService {
  async analyzeImage(media: MediaItemRecord, trip: TripRecord): Promise<MediaAnalysis> {
    const provider = getAIProvider();
    let imageBuffer: Buffer | undefined;
    let imageMimeType: string | undefined;

    if (!provider.isMock) {
      const filePath = fromPublicUploadUrl(media.url);
      const rawBuffer = await fs.readFile(filePath);
      // Resize large images before sending to AI vision for fast, reliable payload size
      imageBuffer = await sharp(rawBuffer)
        .rotate()
        .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toBuffer();
      imageMimeType = 'image/jpeg';
    }

    return provider.analyzeMediaFrame({
      media,
      trip,
      imageBuffer,
      imageMimeType,
    });
  }
}

export const imageUnderstandingService = new ImageUnderstandingService();
