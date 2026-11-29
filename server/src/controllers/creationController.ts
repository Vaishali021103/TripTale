import type { Request, Response } from 'express';
import { z } from 'zod';
import { creationService } from '../services/creationService.js';

const createReelSchema = z.object({
  tripId: z.string().min(1),
  title: z.string().max(120).default('Travel Reel'),
  clips: z
    .array(
      z.object({
        mediaId: z.string().min(1),
        durationSec: z.number().min(1).max(20).default(3),
      })
    )
    .min(1),
  aspectRatio: z.enum(['9:16', '4:5', '1:1', '16:9']).default('9:16'),
  visualStyle: z
    .enum(['warm-film', 'crisp-editorial', 'golden-hour', 'minimal-mono', 'original'])
    .default('warm-film'),
  textOverlays: z
    .array(
      z.object({
        id: z.string(),
        text: z.string().max(80),
        position: z.enum(['top', 'center', 'bottom']).default('bottom'),
        startSec: z.number().min(0).default(0),
        endSec: z.number().min(0.5).default(3),
      })
    )
    .default([]),
  transitionStyle: z.enum(['fade', 'cut']).default('fade'),
  musicTrack: z.string().max(80).optional(),
});

const createPhotoSchema = z.object({
  tripId: z.string().min(1),
  mode: z.enum(['collage', 'carousel']),
  title: z.string().max(120).default('Photo Creation'),
  mediaIds: z.array(z.string().min(1)).min(1),
  layout: z.enum(['2-split', '3-editorial', '4-grid', 'polaroid-strip']).optional(),
  aspectRatio: z.enum(['9:16', '4:5', '1:1', '16:9']).default('4:5'),
  visualStyle: z
    .enum(['warm-film', 'crisp-editorial', 'golden-hour', 'minimal-mono', 'original'])
    .default('original'),
  adjustments: z
    .object({
      brightness: z.number().min(-50).max(50).default(0),
      contrast: z.number().min(-50).max(50).default(0),
      saturation: z.number().min(-50).max(50).default(0),
      warmth: z.number().min(-50).max(50).default(0),
    })
    .default({ brightness: 0, contrast: 0, saturation: 0, warmth: 0 }),
  slideCaptions: z.record(z.string()).optional(),
});

const saveCaptionSchema = z.object({
  tripId: z.string().min(1),
  title: z.string().max(120).default('Saved Caption'),
  mediaIds: z.array(z.string()).default([]),
  caption: z.string().min(1),
  hashtags: z.array(z.string()).default([]),
  tone: z.enum(['aesthetic', 'funny', 'emotional', 'minimal', 'storytelling']).default('aesthetic'),
  isMock: z.boolean().default(true),
});

export const creationController = {
  async list(req: Request, res: Response): Promise<void> {
    const tripId = typeof req.query.tripId === 'string' ? req.query.tripId : undefined;
    const creations = await creationService.listCreations(tripId);
    res.json({ creations });
  },

  async createReel(req: Request, res: Response): Promise<void> {
    const parsed = createReelSchema.parse(req.body);
    const creation = await creationService.createReel(parsed);
    res.status(201).json({ creation });
  },

  async createPhoto(req: Request, res: Response): Promise<void> {
    const parsed = createPhotoSchema.parse(req.body);
    const creation = await creationService.createPhotoCreation(parsed);
    res.status(201).json({ creation });
  },

  async saveCaption(req: Request, res: Response): Promise<void> {
    const parsed = saveCaptionSchema.parse(req.body);
    const creation = await creationService.saveCaptionCreation(parsed);
    res.status(201).json({ creation });
  },

  async remove(req: Request, res: Response): Promise<void> {
    await creationService.deleteCreation(String(req.params.creationId));
    res.status(204).send();
  },
};
