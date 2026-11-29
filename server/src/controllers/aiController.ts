import type { Request, Response } from 'express';
import { z } from 'zod';
import { getRepository } from '../config/database.js';
import { captionGenerationService } from '../ai/services/CaptionGenerationService.js';
import { reelPlanningService } from '../ai/services/ReelPlanningService.js';
import { AppError } from '../utils/AppError.js';

const captionRequestSchema = z.object({
  tripId: z.string().min(1),
  mediaIds: z.array(z.string()).default([]),
  tone: z.enum(['aesthetic', 'funny', 'emotional', 'minimal', 'storytelling']).default('aesthetic'),
  customContext: z.string().max(400).optional(),
});

const reelPlanRequestSchema = z.object({
  tripId: z.string().min(1),
  mediaIds: z.array(z.string()).min(1, 'Select at least one media item for a reel plan.'),
  aspectRatio: z.enum(['9:16', '4:5', '1:1', '16:9']).default('9:16'),
  visualStyle: z
    .enum(['warm-film', 'crisp-editorial', 'golden-hour', 'minimal-mono', 'original'])
    .default('warm-film'),
});

export const aiController = {
  async generateCaptions(req: Request, res: Response): Promise<void> {
    const parsed = captionRequestSchema.parse(req.body);
    const repo = getRepository();
    const trip = await repo.getTripById(parsed.tripId);
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');

    const allMedia = await repo.listMediaByTrip(parsed.tripId);
    const selected =
      parsed.mediaIds.length > 0
        ? allMedia.filter((m) => parsed.mediaIds.includes(m.id))
        : allMedia.slice(0, 6);

    if (selected.length === 0) {
      throw new AppError('Upload media to this trip before generating captions.', 400, 'NO_MEDIA');
    }

    const result = await captionGenerationService.generate(
      trip,
      selected,
      parsed.tone,
      parsed.customContext
    );
    res.json(result);
  },

  async generateReelPlan(req: Request, res: Response): Promise<void> {
    const parsed = reelPlanRequestSchema.parse(req.body);
    const repo = getRepository();
    const trip = await repo.getTripById(parsed.tripId);
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');

    const allMedia = await repo.listMediaByTrip(parsed.tripId);
    const selected = allMedia.filter((m) => parsed.mediaIds.includes(m.id));
    if (selected.length === 0) {
      throw new AppError('Selected media items were not found in this trip.', 400, 'NO_MEDIA');
    }

    const plan = await reelPlanningService.createPlan(
      trip,
      selected,
      parsed.aspectRatio,
      parsed.visualStyle
    );
    res.json({ plan });
  },
};
