import type { Request, Response } from 'express';
import { mediaService } from '../services/mediaService.js';

export const mediaController = {
  async upload(req: Request, res: Response): Promise<void> {
    const files = (req.files as Express.Multer.File[]) || [];
    const media = await mediaService.uploadTripMedia(String(req.params.tripId), files);
    res.status(201).json({ media });
  },

  async listByTrip(req: Request, res: Response): Promise<void> {
    const media = await mediaService.listTripMedia(String(req.params.tripId));
    res.json({ media });
  },

  async remove(req: Request, res: Response): Promise<void> {
    await mediaService.deleteMedia(String(req.params.tripId), String(req.params.mediaId));
    res.status(204).send();
  },

  async analyzeTrip(req: Request, res: Response): Promise<void> {
    const result = await mediaService.analyzeTripMedia(String(req.params.tripId));
    res.json(result);
  },

  async analyzeItem(req: Request, res: Response): Promise<void> {
    const media = await mediaService.analyzeMediaItem(String(req.params.mediaId));
    res.json({ media });
  },
};
