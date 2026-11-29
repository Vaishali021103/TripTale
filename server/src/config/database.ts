import mongoose from 'mongoose';
import { env } from './env.js';
import {
  LocalFileDataRepository,
  MongooseDataRepository,
  type IDataRepository,
} from '../repositories/DataRepository.js';

let activeRepository: IDataRepository | null = null;

export async function connectDatabase(): Promise<IDataRepository> {
  if (activeRepository) return activeRepository;

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 2500,
    });
    console.log(`[DB] Connected to MongoDB at ${env.mongodbUri}`);
    activeRepository = new MongooseDataRepository();
    return activeRepository;
  } catch (err) {
    if (!env.dbFallback) {
      throw err;
    }
    console.warn(
      '[DB] MongoDB is unavailable locally. Using isolated LocalFileDataRepository (server/data/db.json). Set MONGODB_URI to use MongoDB.'
    );
    activeRepository = new LocalFileDataRepository();
    return activeRepository;
  }
}

export function getRepository(): IDataRepository {
  if (!activeRepository) {
    throw new Error('Database repository not initialized yet.');
  }
  return activeRepository;
}
