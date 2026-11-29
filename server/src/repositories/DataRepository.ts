import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { TripModel, type ITripDocument } from '../models/Trip.js';
import { MediaItemModel, type IMediaItemDocument } from '../models/MediaItem.js';
import { MomentModel, type IMomentDocument } from '../models/Moment.js';
import { CreationModel, type ICreationDocument } from '../models/Creation.js';
import type {
  CreationRecord,
  MediaAnalysis,
  MediaCategory,
  MediaItemRecord,
  MomentRecord,
  TripRecord,
} from '../types/domain.js';

export interface IDataRepository {
  readonly mode: 'mongodb' | 'local-json-fallback';

  listTrips(): Promise<TripRecord[]>;
  getTripById(id: string): Promise<TripRecord | null>;
  createTrip(input: Omit<TripRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<TripRecord>;
  updateTrip(id: string, patch: Partial<TripRecord>): Promise<TripRecord | null>;
  deleteTrip(id: string): Promise<boolean>;

  listMediaByTrip(tripId: string): Promise<MediaItemRecord[]>;
  listAllMedia(): Promise<MediaItemRecord[]>;
  getMediaById(id: string): Promise<MediaItemRecord | null>;
  createMedia(input: Omit<MediaItemRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<MediaItemRecord>;
  updateMediaAnalysis(
    id: string,
    analysis: MediaAnalysis,
    category: MediaCategory
  ): Promise<MediaItemRecord | null>;
  deleteMedia(id: string): Promise<boolean>;

  listMomentsByTrip(tripId: string): Promise<MomentRecord[]>;
  replaceMomentsForTrip(
    tripId: string,
    moments: Array<Omit<MomentRecord, 'id' | 'createdAt'>>
  ): Promise<MomentRecord[]>;

  listCreations(tripId?: string): Promise<CreationRecord[]>;
  getCreationById(id: string): Promise<CreationRecord | null>;
  createCreation(input: Omit<CreationRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<CreationRecord>;
  deleteCreation(id: string): Promise<boolean>;
}

function mapTrip(doc: ITripDocument): TripRecord {
  return {
    id: String(doc._id),
    name: doc.name,
    destination: doc.destination,
    startDate: doc.startDate,
    endDate: doc.endDate,
    coverImageUrl: doc.coverImageUrl,
    aiSummary: doc.aiSummary,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function mapMedia(doc: IMediaItemDocument): MediaItemRecord {
  return {
    id: String(doc._id),
    tripId: String(doc.tripId),
    kind: doc.kind,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    url: doc.url,
    thumbnailUrl: doc.thumbnailUrl,
    width: doc.width,
    height: doc.height,
    durationSec: doc.durationSec,
    category: doc.category,
    analysis: doc.analysis,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function mapMoment(doc: IMomentDocument): MomentRecord {
  return {
    id: String(doc._id),
    tripId: String(doc.tripId),
    title: doc.title,
    category: doc.category,
    description: doc.description,
    mediaIds: doc.mediaIds,
    suggestedCaption: doc.suggestedCaption,
    confidence: doc.confidence,
    provider: doc.provider,
    isMock: doc.isMock,
    createdAt: doc.createdAt.toISOString(),
  };
}

function mapCreation(doc: ICreationDocument): CreationRecord {
  return {
    id: String(doc._id),
    tripId: String(doc.tripId),
    type: doc.type,
    title: doc.title,
    mediaIds: doc.mediaIds,
    aspectRatio: doc.aspectRatio,
    visualStyle: doc.visualStyle,
    outputUrl: doc.outputUrl,
    outputUrls: doc.outputUrls,
    thumbnailUrl: doc.thumbnailUrl,
    format: doc.format,
    caption: doc.caption,
    hashtags: doc.hashtags,
    tone: doc.tone,
    config: doc.config || {},
    renderedWith: doc.renderedWith,
    isMock: doc.isMock,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export class MongooseDataRepository implements IDataRepository {
  public readonly mode = 'mongodb' as const;

  private isValidId(id: string): boolean {
    return mongoose.Types.ObjectId.isValid(id);
  }

  async listTrips(): Promise<TripRecord[]> {
    const docs = await TripModel.find().sort({ createdAt: -1 });
    return docs.map(mapTrip);
  }

  async getTripById(id: string): Promise<TripRecord | null> {
    if (!this.isValidId(id)) return null;
    const doc = await TripModel.findById(id);
    return doc ? mapTrip(doc) : null;
  }

  async createTrip(input: Omit<TripRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<TripRecord> {
    const doc = await TripModel.create(input);
    return mapTrip(doc);
  }

  async updateTrip(id: string, patch: Partial<TripRecord>): Promise<TripRecord | null> {
    if (!this.isValidId(id)) return null;
    const doc = await TripModel.findByIdAndUpdate(id, patch, { new: true });
    return doc ? mapTrip(doc) : null;
  }

  async deleteTrip(id: string): Promise<boolean> {
    if (!this.isValidId(id)) return false;
    const res = await TripModel.findByIdAndDelete(id);
    if (!res) return false;
    await MediaItemModel.deleteMany({ tripId: id });
    await MomentModel.deleteMany({ tripId: id });
    await CreationModel.deleteMany({ tripId: id });
    return true;
  }

  async listMediaByTrip(tripId: string): Promise<MediaItemRecord[]> {
    if (!this.isValidId(tripId)) return [];
    const docs = await MediaItemModel.find({ tripId }).sort({ createdAt: 1 });
    return docs.map(mapMedia);
  }

  async listAllMedia(): Promise<MediaItemRecord[]> {
    const docs = await MediaItemModel.find().sort({ createdAt: -1 });
    return docs.map(mapMedia);
  }

  async getMediaById(id: string): Promise<MediaItemRecord | null> {
    if (!this.isValidId(id)) return null;
    const doc = await MediaItemModel.findById(id);
    return doc ? mapMedia(doc) : null;
  }

  async createMedia(input: Omit<MediaItemRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<MediaItemRecord> {
    const doc = await MediaItemModel.create(input);
    return mapMedia(doc);
  }

  async updateMediaAnalysis(
    id: string,
    analysis: MediaAnalysis,
    category: MediaCategory
  ): Promise<MediaItemRecord | null> {
    if (!this.isValidId(id)) return null;
    const doc = await MediaItemModel.findByIdAndUpdate(id, { analysis, category }, { new: true });
    return doc ? mapMedia(doc) : null;
  }

  async deleteMedia(id: string): Promise<boolean> {
    if (!this.isValidId(id)) return false;
    const res = await MediaItemModel.findByIdAndDelete(id);
    return Boolean(res);
  }

  async listMomentsByTrip(tripId: string): Promise<MomentRecord[]> {
    if (!this.isValidId(tripId)) return [];
    const docs = await MomentModel.find({ tripId }).sort({ confidence: -1 });
    return docs.map(mapMoment);
  }

  async replaceMomentsForTrip(
    tripId: string,
    moments: Array<Omit<MomentRecord, 'id' | 'createdAt'>>
  ): Promise<MomentRecord[]> {
    if (!this.isValidId(tripId)) return [];
    await MomentModel.deleteMany({ tripId });
    if (moments.length === 0) return [];
    const docs = await MomentModel.insertMany(moments);
    return docs.map((d) => mapMoment(d as unknown as IMomentDocument));
  }

  async listCreations(tripId?: string): Promise<CreationRecord[]> {
    const filter = tripId && this.isValidId(tripId) ? { tripId } : tripId ? { _id: null } : {};
    const docs = await CreationModel.find(filter).sort({ createdAt: -1 });
    return docs.map(mapCreation);
  }

  async getCreationById(id: string): Promise<CreationRecord | null> {
    if (!this.isValidId(id)) return null;
    const doc = await CreationModel.findById(id);
    return doc ? mapCreation(doc) : null;
  }

  async createCreation(
    input: Omit<CreationRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<CreationRecord> {
    const doc = await CreationModel.create(input);
    return mapCreation(doc);
  }

  async deleteCreation(id: string): Promise<boolean> {
    if (!this.isValidId(id)) return false;
    const res = await CreationModel.findByIdAndDelete(id);
    return Boolean(res);
  }
}

interface LocalStoreShape {
  trips: TripRecord[];
  media: MediaItemRecord[];
  moments: MomentRecord[];
  creations: CreationRecord[];
}

export class LocalFileDataRepository implements IDataRepository {
  public readonly mode = 'local-json-fallback' as const;
  private readonly dbFilePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dbFilePath = path.join(env.dataRoot, 'db.json')) {
    this.dbFilePath = dbFilePath;
  }

  private async readStore(): Promise<LocalStoreShape> {
    try {
      const raw = await fs.readFile(this.dbFilePath, 'utf-8');
      return JSON.parse(raw) as LocalStoreShape;
    } catch {
      return { trips: [], media: [], moments: [], creations: [] };
    }
  }

  private async writeStore(data: LocalStoreShape): Promise<void> {
    await fs.mkdir(path.dirname(this.dbFilePath), { recursive: true });
    await fs.writeFile(this.dbFilePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  private async mutate<T>(fn: (store: LocalStoreShape) => T | Promise<T>): Promise<T> {
    let result!: T;
    this.writeQueue = this.writeQueue.then(async () => {
      const store = await this.readStore();
      result = await fn(store);
      await this.writeStore(store);
    });
    await this.writeQueue;
    return result;
  }

  async listTrips(): Promise<TripRecord[]> {
    const store = await this.readStore();
    return [...store.trips].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getTripById(id: string): Promise<TripRecord | null> {
    const store = await this.readStore();
    return store.trips.find((t) => t.id === id) || null;
  }

  async createTrip(input: Omit<TripRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<TripRecord> {
    return this.mutate((store) => {
      const now = new Date().toISOString();
      const trip: TripRecord = { ...input, id: uuidv4(), createdAt: now, updatedAt: now };
      store.trips.push(trip);
      return trip;
    });
  }

  async updateTrip(id: string, patch: Partial<TripRecord>): Promise<TripRecord | null> {
    return this.mutate((store) => {
      const idx = store.trips.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      store.trips[idx] = { ...store.trips[idx], ...patch, id, updatedAt: new Date().toISOString() };
      return store.trips[idx];
    });
  }

  async deleteTrip(id: string): Promise<boolean> {
    return this.mutate((store) => {
      const before = store.trips.length;
      store.trips = store.trips.filter((t) => t.id !== id);
      if (store.trips.length === before) return false;
      store.media = store.media.filter((m) => m.tripId !== id);
      store.moments = store.moments.filter((m) => m.tripId !== id);
      store.creations = store.creations.filter((c) => c.tripId !== id);
      return true;
    });
  }

  async listMediaByTrip(tripId: string): Promise<MediaItemRecord[]> {
    const store = await this.readStore();
    return store.media
      .filter((m) => m.tripId === tripId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async listAllMedia(): Promise<MediaItemRecord[]> {
    const store = await this.readStore();
    return [...store.media].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getMediaById(id: string): Promise<MediaItemRecord | null> {
    const store = await this.readStore();
    return store.media.find((m) => m.id === id) || null;
  }

  async createMedia(input: Omit<MediaItemRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<MediaItemRecord> {
    return this.mutate((store) => {
      const now = new Date().toISOString();
      const item: MediaItemRecord = { ...input, id: uuidv4(), createdAt: now, updatedAt: now };
      store.media.push(item);
      return item;
    });
  }

  async updateMediaAnalysis(
    id: string,
    analysis: MediaAnalysis,
    category: MediaCategory
  ): Promise<MediaItemRecord | null> {
    return this.mutate((store) => {
      const idx = store.media.findIndex((m) => m.id === id);
      if (idx === -1) return null;
      store.media[idx] = {
        ...store.media[idx],
        analysis,
        category,
        updatedAt: new Date().toISOString(),
      };
      return store.media[idx];
    });
  }

  async deleteMedia(id: string): Promise<boolean> {
    return this.mutate((store) => {
      const before = store.media.length;
      store.media = store.media.filter((m) => m.id !== id);
      return store.media.length < before;
    });
  }

  async listMomentsByTrip(tripId: string): Promise<MomentRecord[]> {
    const store = await this.readStore();
    return store.moments
      .filter((m) => m.tripId === tripId)
      .sort((a, b) => b.confidence - a.confidence);
  }

  async replaceMomentsForTrip(
    tripId: string,
    moments: Array<Omit<MomentRecord, 'id' | 'createdAt'>>
  ): Promise<MomentRecord[]> {
    return this.mutate((store) => {
      store.moments = store.moments.filter((m) => m.tripId !== tripId);
      const now = new Date().toISOString();
      const created = moments.map((m) => ({ ...m, id: uuidv4(), createdAt: now }));
      store.moments.push(...created);
      return created;
    });
  }

  async listCreations(tripId?: string): Promise<CreationRecord[]> {
    const store = await this.readStore();
    const list = tripId ? store.creations.filter((c) => c.tripId === tripId) : store.creations;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getCreationById(id: string): Promise<CreationRecord | null> {
    const store = await this.readStore();
    return store.creations.find((c) => c.id === id) || null;
  }

  async createCreation(
    input: Omit<CreationRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<CreationRecord> {
    return this.mutate((store) => {
      const now = new Date().toISOString();
      const item: CreationRecord = { ...input, id: uuidv4(), createdAt: now, updatedAt: now };
      store.creations.push(item);
      return item;
    });
  }

  async deleteCreation(id: string): Promise<boolean> {
    return this.mutate((store) => {
      const before = store.creations.length;
      store.creations = store.creations.filter((c) => c.id !== id);
      return store.creations.length < before;
    });
  }
}
