import { createReadStream } from 'fs';
import fs from 'fs/promises';
import path from 'path';
import type { Readable } from 'stream';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from '../config/env.js';

export interface StoredObject {
  stream: Readable;
  size: number;
  contentType: string;
  /** Present when a byte range was requested */
  range?: { start: number; end: number };
}

export interface ObjectStorage {
  readonly driver: string;
  putFile(key: string, filePath: string, contentType: string): Promise<void>;
  /** Downloads an object to a local path (used by workers). */
  downloadTo(key: string, filePath: string): Promise<void>;
  get(key: string, range?: { start: number; end?: number }): Promise<StoredObject | null>;
  stat(key: string): Promise<{ size: number; contentType: string } | null>;
  delete(key: string): Promise<void>;
  deletePrefix(prefix: string): Promise<void>;
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

function assertSafeKey(key: string) {
  if (!key || key.includes('..') || path.isAbsolute(key) || key.includes('\\')) {
    throw new Error(`Unsafe storage key: ${key}`);
  }
}

export class LocalDiskStorage implements ObjectStorage {
  readonly driver = 'local';
  constructor(private readonly root: string) {}

  private resolve(key: string) {
    assertSafeKey(key);
    return path.join(this.root, ...key.split('/'));
  }

  async putFile(key: string, filePath: string): Promise<void> {
    const dest = this.resolve(key);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(filePath, dest);
  }

  async downloadTo(key: string, filePath: string): Promise<void> {
    await fs.copyFile(this.resolve(key), filePath);
  }

  async stat(key: string) {
    try {
      const s = await fs.stat(this.resolve(key));
      return { size: s.size, contentType: CONTENT_TYPES[path.extname(key).toLowerCase()] ?? 'application/octet-stream' };
    } catch {
      return null;
    }
  }

  async get(key: string, range?: { start: number; end?: number }): Promise<StoredObject | null> {
    const info = await this.stat(key);
    if (!info) return null;
    if (range) {
      const end = Math.min(range.end ?? info.size - 1, info.size - 1);
      return {
        stream: createReadStream(this.resolve(key), { start: range.start, end }),
        size: info.size,
        contentType: info.contentType,
        range: { start: range.start, end },
      };
    }
    return { stream: createReadStream(this.resolve(key)), size: info.size, contentType: info.contentType };
  }

  async delete(key: string) {
    await fs.rm(this.resolve(key), { force: true });
  }

  async deletePrefix(prefix: string) {
    await fs.rm(this.resolve(prefix.replace(/\/$/, '')), { recursive: true, force: true });
  }
}

/** S3-compatible storage (AWS S3, Cloudflare R2, MinIO). */
export class S3Storage implements ObjectStorage {
  readonly driver = 's3';
  private readonly client: S3Client;
  constructor(private readonly bucket: string) {
    this.client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(env.S3_ENDPOINT),
      credentials:
        env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
          ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY }
          : undefined,
    });
  }

  async putFile(key: string, filePath: string, contentType: string) {
    assertSafeKey(key);
    const stat = await fs.stat(filePath);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: createReadStream(filePath),
        ContentType: contentType,
        ContentLength: stat.size,
      })
    );
  }

  async downloadTo(key: string, filePath: string) {
    const obj = await this.get(key);
    if (!obj) throw new Error(`Object not found: ${key}`);
    const { pipeline } = await import('stream/promises');
    const { createWriteStream } = await import('fs');
    await pipeline(obj.stream, createWriteStream(filePath));
  }

  async stat(key: string) {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: head.ContentLength ?? 0, contentType: head.ContentType ?? 'application/octet-stream' };
    } catch {
      return null;
    }
  }

  async get(key: string, range?: { start: number; end?: number }): Promise<StoredObject | null> {
    const info = await this.stat(key);
    if (!info) return null;
    const end = range ? Math.min(range.end ?? info.size - 1, info.size - 1) : undefined;
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: range ? `bytes=${range.start}-${end}` : undefined })
    );
    return {
      stream: res.Body as Readable,
      size: info.size,
      contentType: info.contentType,
      range: range ? { start: range.start, end: end! } : undefined,
    };
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async deletePrefix(prefix: string) {
    let token: string | undefined;
    do {
      const list = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token })
      );
      const objects = (list.Contents ?? []).map((o) => ({ Key: o.Key! }));
      if (objects.length) {
        await this.client.send(new DeleteObjectsCommand({ Bucket: this.bucket, Delete: { Objects: objects } }));
      }
      token = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (token);
  }
}

let instance: ObjectStorage | null = null;
export function getStorage(): ObjectStorage {
  if (!instance) {
    instance = env.STORAGE_DRIVER === 's3' ? new S3Storage(env.S3_BUCKET) : new LocalDiskStorage(env.STORAGE_LOCAL_ROOT);
  }
  return instance;
}

export const storageKeys = {
  tripPrefix: (userId: string, tripId: string) => `users/${userId}/trips/${tripId}/`,
  userPrefix: (userId: string) => `users/${userId}/`,
  thumbnail: (userId: string, tripId: string, mediaId: string) =>
    `users/${userId}/trips/${tripId}/media/${mediaId}/thumb.jpg`,
  preview: (userId: string, tripId: string, mediaId: string, ext: 'jpg' | 'mp4') =>
    `users/${userId}/trips/${tripId}/media/${mediaId}/preview.${ext}`,
  staging: (userId: string, tripId: string, mediaId: string, ext: string) =>
    `users/${userId}/trips/${tripId}/staging/${mediaId}${ext}`,
  mediaPrefix: (userId: string, tripId: string, mediaId: string) =>
    `users/${userId}/trips/${tripId}/media/${mediaId}/`,
};
