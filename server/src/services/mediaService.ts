import { getRepository } from '../config/database.js';
import { imageUnderstandingService } from '../ai/services/ImageUnderstandingService.js';
import { momentDetectionService } from '../ai/services/MomentDetectionService.js';
import { videoSceneAnalysisService } from '../ai/services/VideoSceneAnalysisService.js';
import { ALLOWED_IMAGE_MIME_TYPES } from '../middleware/upload.js';
import type { MediaItemRecord, MomentRecord } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { fromPublicUploadUrl, safeRemoveFile, toPublicUploadUrl } from '../utils/fileHelpers.js';
import { imageProcessingService } from './imageProcessingService.js';
import { videoProcessingService } from './videoProcessingService.js';

export class MediaService {
  async uploadTripMedia(tripId: string, files: Express.Multer.File[]): Promise<MediaItemRecord[]> {
    const repo = getRepository();
    const trip = await repo.getTripById(tripId);
    if (!trip) {
      await Promise.all(files.map((f) => safeRemoveFile(f.path)));
      throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }

    if (!files || files.length === 0) {
      throw new AppError('No media files provided', 400, 'NO_FILES');
    }

    const created: MediaItemRecord[] = [];
    for (const file of files) {
      const isImage = ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype.toLowerCase());
      const kind = isImage ? 'image' : 'video';
      const url = toPublicUploadUrl(file.path);

      const meta = isImage
        ? await imageProcessingService.extractMetadataAndThumbnail(file.path)
        : await videoProcessingService.extractMetadataAndThumbnail(file.path, file.originalname);

      const item = await repo.createMedia({
        tripId,
        kind,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        url,
        thumbnailUrl: meta.thumbnailUrl,
        width: meta.width,
        height: meta.height,
        durationSec: 'durationSec' in meta ? meta.durationSec : undefined,
        category: 'general',
      });
      created.push(item);
    }

    // Set trip cover photo automatically if none set yet
    if (!trip.coverImageUrl) {
      const firstVisual = created.find((c) => c.thumbnailUrl) || created[0];
      if (firstVisual) {
        await repo.updateTrip(tripId, { coverImageUrl: firstVisual.thumbnailUrl });
      }
    }

    return created;
  }

  async listTripMedia(tripId: string): Promise<MediaItemRecord[]> {
    const repo = getRepository();
    const trip = await repo.getTripById(tripId);
    if (!trip) {
      throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }
    return repo.listMediaByTrip(tripId);
  }

  async deleteMedia(tripId: string, mediaId: string): Promise<void> {
    const repo = getRepository();
    const item = await repo.getMediaById(mediaId);
    if (!item || item.tripId !== tripId) {
      throw new AppError('Media item not found', 404, 'MEDIA_NOT_FOUND');
    }

    await repo.deleteMedia(mediaId);
    await Promise.all([
      safeRemoveFile(fromPublicUploadUrl(item.url)),
      safeRemoveFile(fromPublicUploadUrl(item.thumbnailUrl)),
    ]);
  }

  async analyzeMediaItem(mediaId: string): Promise<MediaItemRecord> {
    const repo = getRepository();
    const item = await repo.getMediaById(mediaId);
    if (!item) {
      throw new AppError('Media item not found', 404, 'MEDIA_NOT_FOUND');
    }
    const trip = await repo.getTripById(item.tripId);
    if (!trip) {
      throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }

    const analysis =
      item.kind === 'image'
        ? await imageUnderstandingService.analyzeImage(item, trip)
        : await videoSceneAnalysisService.analyzeVideo(item, trip);

    const updated = await repo.updateMediaAnalysis(item.id, analysis, analysis.category);
    if (!updated) {
      throw new AppError('Failed to persist media analysis', 500, 'UPDATE_FAILED');
    }
    return updated;
  }

  async analyzeTripMedia(tripId: string): Promise<{
    media: MediaItemRecord[];
    moments: MomentRecord[];
  }> {
    const repo = getRepository();
    const trip = await repo.getTripById(tripId);
    if (!trip) {
      throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }

    const items = await repo.listMediaByTrip(tripId);
    if (items.length === 0) {
      throw new AppError('Upload at least one photo or video before running AI analysis.', 400, 'NO_MEDIA');
    }

    const analyzed: MediaItemRecord[] = [];
    for (const item of items) {
      const updated = await this.analyzeMediaItem(item.id);
      analyzed.push(updated);
    }

    const detected = await momentDetectionService.detectMoments(trip, analyzed);
    const savedMoments = await repo.replaceMomentsForTrip(
      tripId,
      detected.map((m) => ({
        tripId,
        title: m.title,
        category: m.category,
        description: m.description,
        mediaIds: m.mediaIds,
        suggestedCaption: m.suggestedCaption,
        confidence: m.confidence,
        provider: m.provider,
        isMock: m.isMock,
      }))
    );

    const summary =
      savedMoments.length > 0
        ? `Identified ${savedMoments.length} memorable moments across ${analyzed.length} items (${savedMoments.map((m) => m.title).join(', ')}).`
        : `Analyzed ${analyzed.length} uploaded travel items.`;

    await repo.updateTrip(tripId, { aiSummary: summary });

    return {
      media: analyzed,
      moments: savedMoments,
    };
  }
}

export const mediaService = new MediaService();
