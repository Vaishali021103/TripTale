import { getRepository } from '../config/database.js';
import type { CreationRecord, MediaItemRecord, MomentRecord, TripRecord } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { fromPublicUploadUrl, safeRemoveFile } from '../utils/fileHelpers.js';

export interface TripWithStats extends TripRecord {
  photoCount: number;
  videoCount: number;
  creationCount: number;
}

export class TripService {
  async listTripsWithStats(): Promise<TripWithStats[]> {
    const repo = getRepository();
    const [trips, allMedia, allCreations] = await Promise.all([
      repo.listTrips(),
      repo.listAllMedia(),
      repo.listCreations(),
    ]);

    return trips.map((trip) => {
      const media = allMedia.filter((m) => m.tripId === trip.id);
      const creations = allCreations.filter((c) => c.tripId === trip.id);
      return {
        ...trip,
        photoCount: media.filter((m) => m.kind === 'image').length,
        videoCount: media.filter((m) => m.kind === 'video').length,
        creationCount: creations.length,
      };
    });
  }

  async getTripDetails(tripId: string): Promise<{
    trip: TripRecord;
    media: MediaItemRecord[];
    moments: MomentRecord[];
    creations: CreationRecord[];
  }> {
    const repo = getRepository();
    const trip = await repo.getTripById(tripId);
    if (!trip) {
      throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }

    const [media, moments, creations] = await Promise.all([
      repo.listMediaByTrip(tripId),
      repo.listMomentsByTrip(tripId),
      repo.listCreations(tripId),
    ]);

    return { trip, media, moments, creations };
  }

  async createTrip(input: {
    name: string;
    destination: string;
    startDate: string;
    endDate: string;
  }): Promise<TripRecord> {
    const repo = getRepository();
    return repo.createTrip({
      name: input.name.trim(),
      destination: input.destination.trim(),
      startDate: input.startDate,
      endDate: input.endDate,
    });
  }

  async updateTrip(tripId: string, patch: Partial<TripRecord>): Promise<TripRecord> {
    const repo = getRepository();
    const updated = await repo.updateTrip(tripId, patch);
    if (!updated) {
      throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }
    return updated;
  }

  async deleteTrip(tripId: string): Promise<void> {
    const repo = getRepository();
    const [media, creations] = await Promise.all([
      repo.listMediaByTrip(tripId),
      repo.listCreations(tripId),
    ]);

    const deleted = await repo.deleteTrip(tripId);
    if (!deleted) {
      throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }

    const filePaths = [
      ...media.flatMap((m) => [fromPublicUploadUrl(m.url), fromPublicUploadUrl(m.thumbnailUrl)]),
      ...creations.flatMap((c) => [
        c.outputUrl ? fromPublicUploadUrl(c.outputUrl) : '',
        c.thumbnailUrl ? fromPublicUploadUrl(c.thumbnailUrl) : '',
        ...(c.outputUrls || []).map(fromPublicUploadUrl),
      ]),
    ].filter(Boolean);

    await Promise.all(filePaths.map((p) => safeRemoveFile(p)));
  }
}

export const tripService = new TripService();
