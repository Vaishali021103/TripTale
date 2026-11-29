import type { Request, Response } from 'express';
import { z } from 'zod';
import { tripService } from '../services/tripService.js';

const createTripSchema = z.object({
  name: z.string().min(1, 'Trip name is required').max(120),
  destination: z.string().min(1, 'Destination is required').max(120),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
});

const updateTripSchema = createTripSchema.partial();

export const tripController = {
  async list(_req: Request, res: Response): Promise<void> {
    const trips = await tripService.listTripsWithStats();
    res.json({ trips });
  },

  async getOne(req: Request, res: Response): Promise<void> {
    const details = await tripService.getTripDetails(String(req.params.tripId));
    res.json(details);
  },

  async create(req: Request, res: Response): Promise<void> {
    const parsed = createTripSchema.parse(req.body);
    const trip = await tripService.createTrip(parsed);
    res.status(201).json({ trip });
  },

  async update(req: Request, res: Response): Promise<void> {
    const parsed = updateTripSchema.parse(req.body);
    const trip = await tripService.updateTrip(String(req.params.tripId), parsed);
    res.json({ trip });
  },

  async remove(req: Request, res: Response): Promise<void> {
    await tripService.deleteTrip(String(req.params.tripId));
    res.status(204).send();
  },
};
