import { getRepository } from '../config/database.js';
import type {
  AspectRatio,
  CaptionTone,
  CreationRecord,
  ImageAdjustments,
  ReelTextOverlay,
  VisualStyle,
} from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { fromPublicUploadUrl, safeRemoveFile } from '../utils/fileHelpers.js';
import { imageProcessingService } from './imageProcessingService.js';
import { videoProcessingService } from './videoProcessingService.js';

export class CreationService {
  async listCreations(tripId?: string): Promise<CreationRecord[]> {
    const repo = getRepository();
    return repo.listCreations(tripId);
  }

  async createReel(input: {
    tripId: string;
    title: string;
    clips: Array<{ mediaId: string; durationSec: number }>;
    aspectRatio: AspectRatio;
    visualStyle: VisualStyle;
    textOverlays: ReelTextOverlay[];
    transitionStyle: 'fade' | 'cut';
    musicTrack?: string;
  }): Promise<CreationRecord> {
    const repo = getRepository();
    const trip = await repo.getTripById(input.tripId);
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');

    const mediaRecords = await Promise.all(input.clips.map((c) => repo.getMediaById(c.mediaId)));
    const validClips = input.clips
      .map((clip, i) => ({ clip, record: mediaRecords[i] }))
      .filter((entry): entry is { clip: { mediaId: string; durationSec: number }; record: NonNullable<typeof entry.record> } =>
        Boolean(entry.record && entry.record.tripId === input.tripId)
      );

    if (validClips.length === 0) {
      throw new AppError('Select at least one valid clip from this trip.', 400, 'NO_CLIPS_SELECTED');
    }

    const renderResult = await videoProcessingService.renderReel({
      clips: validClips.map(({ clip, record }) => ({
        filePath: fromPublicUploadUrl(record.url),
        kind: record.kind,
        durationSec: clip.durationSec,
      })),
      aspectRatio: input.aspectRatio,
      visualStyle: input.visualStyle,
      textOverlays: input.textOverlays,
      transitionStyle: input.transitionStyle,
    });

    return repo.createCreation({
      tripId: input.tripId,
      type: 'reel',
      title: input.title.trim() || `${trip.destination} Reel`,
      mediaIds: validClips.map((v) => v.record.id),
      aspectRatio: input.aspectRatio,
      visualStyle: input.visualStyle,
      outputUrl: renderResult.outputUrl || validClips[0].record.url,
      thumbnailUrl: validClips[0].record.thumbnailUrl,
      format: 'mp4',
      config: {
        clips: input.clips,
        textOverlays: input.textOverlays,
        transitionStyle: input.transitionStyle,
        musicTrack: input.musicTrack || 'Acoustic Breeze',
      },
      renderedWith: renderResult.renderedWith,
      isMock: renderResult.isMock,
      status: 'ready',
    });
  }

  async createPhotoCreation(input: {
    tripId: string;
    mode: 'collage' | 'carousel';
    title: string;
    mediaIds: string[];
    layout?: '2-split' | '3-editorial' | '4-grid' | 'polaroid-strip';
    aspectRatio: AspectRatio;
    visualStyle: VisualStyle;
    adjustments: ImageAdjustments;
    slideCaptions?: Record<string, string>;
  }): Promise<CreationRecord> {
    const repo = getRepository();
    const trip = await repo.getTripById(input.tripId);
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');

    const mediaRecords = await Promise.all(input.mediaIds.map((id) => repo.getMediaById(id)));
    const photos = mediaRecords.filter(
      (m): m is NonNullable<typeof m> => Boolean(m && m.tripId === input.tripId && m.kind === 'image')
    );

    if (photos.length === 0) {
      throw new AppError('Select at least one photo from this trip.', 400, 'NO_PHOTOS_SELECTED');
    }

    if (input.mode === 'collage') {
      const rendered = await imageProcessingService.renderCollage({
        imagePaths: photos.map((p) => fromPublicUploadUrl(p.url)),
        layout: input.layout || '3-editorial',
        aspectRatio: input.aspectRatio,
        adjustments: input.adjustments,
        visualStyle: input.visualStyle,
        title: input.title,
      });

      return repo.createCreation({
        tripId: input.tripId,
        type: 'collage',
        title: input.title.trim() || `${trip.destination} Collage`,
        mediaIds: photos.map((p) => p.id),
        aspectRatio: input.aspectRatio,
        visualStyle: input.visualStyle,
        outputUrl: rendered.outputUrl,
        thumbnailUrl: rendered.thumbnailUrl,
        format: 'jpg',
        config: {
          layout: input.layout || '3-editorial',
          adjustments: input.adjustments,
        },
        renderedWith: 'sharp',
        isMock: false,
        status: 'ready',
      });
    }

    const rendered = await imageProcessingService.renderCarouselSlides({
      slides: photos.map((p) => ({
        imagePath: fromPublicUploadUrl(p.url),
        caption: input.slideCaptions?.[p.id] || '',
      })),
      aspectRatio: input.aspectRatio,
      adjustments: input.adjustments,
      visualStyle: input.visualStyle,
    });

    return repo.createCreation({
      tripId: input.tripId,
      type: 'carousel',
      title: input.title.trim() || `${trip.destination} Carousel`,
      mediaIds: photos.map((p) => p.id),
      aspectRatio: input.aspectRatio,
      visualStyle: input.visualStyle,
      outputUrl: rendered.outputUrls[0],
      outputUrls: rendered.outputUrls,
      thumbnailUrl: rendered.thumbnailUrl,
      format: 'jpg',
      config: {
        adjustments: input.adjustments,
        slideCaptions: input.slideCaptions || {},
      },
      renderedWith: 'sharp',
      isMock: false,
      status: 'ready',
    });
  }

  async saveCaptionCreation(input: {
    tripId: string;
    title: string;
    mediaIds: string[];
    caption: string;
    hashtags: string[];
    tone: CaptionTone;
    isMock: boolean;
  }): Promise<CreationRecord> {
    const repo = getRepository();
    const trip = await repo.getTripById(input.tripId);
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');

    const firstMedia = input.mediaIds[0] ? await repo.getMediaById(input.mediaIds[0]) : null;

    return repo.createCreation({
      tripId: input.tripId,
      type: 'caption',
      title: input.title.trim() || `${trip.destination} Caption (${input.tone})`,
      mediaIds: input.mediaIds,
      thumbnailUrl: firstMedia?.thumbnailUrl || trip.coverImageUrl,
      format: 'txt',
      caption: input.caption,
      hashtags: input.hashtags,
      tone: input.tone,
      config: {},
      renderedWith: input.isMock ? 'mock' : 'ai-text',
      isMock: input.isMock,
      status: 'ready',
    });
  }

  async deleteCreation(id: string): Promise<void> {
    const repo = getRepository();
    const existing = await repo.getCreationById(id);
    if (!existing) throw new AppError('Creation not found', 404, 'CREATION_NOT_FOUND');

    await repo.deleteCreation(id);
    const filesToRemove = [
      existing.outputUrl ? fromPublicUploadUrl(existing.outputUrl) : '',
      ...(existing.outputUrls || []).map(fromPublicUploadUrl),
    ].filter(Boolean);

    await Promise.all(filesToRemove.map((f) => safeRemoveFile(f)));
  }
}

export const creationService = new CreationService();
