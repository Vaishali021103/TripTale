import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env.js';

export const UPLOAD_SUBDIRS = {
  media: path.join(env.uploadsRoot, 'media'),
  thumbnails: path.join(env.uploadsRoot, 'thumbnails'),
  exports: path.join(env.uploadsRoot, 'exports'),
  temp: path.join(env.uploadsRoot, 'temp'),
};

export async function ensureAppDirectories(): Promise<void> {
  await Promise.all([
    fs.mkdir(env.uploadsRoot, { recursive: true }),
    fs.mkdir(UPLOAD_SUBDIRS.media, { recursive: true }),
    fs.mkdir(UPLOAD_SUBDIRS.thumbnails, { recursive: true }),
    fs.mkdir(UPLOAD_SUBDIRS.exports, { recursive: true }),
    fs.mkdir(UPLOAD_SUBDIRS.temp, { recursive: true }),
    fs.mkdir(env.dataRoot, { recursive: true }),
  ]);
}

export function toPublicUploadUrl(absolutePath: string): string {
  const relative = path.relative(env.uploadsRoot, absolutePath).replace(/\\/g, '/');
  return `/uploads/${relative}`;
}

export function fromPublicUploadUrl(publicUrl: string): string {
  const cleaned = publicUrl.replace(/^\/uploads\//, '').replace(/\.\./g, '');
  return path.join(env.uploadsRoot, cleaned);
}

export async function safeRemoveFile(filePath?: string | null): Promise<void> {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore missing files during cleanup
  }
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}
