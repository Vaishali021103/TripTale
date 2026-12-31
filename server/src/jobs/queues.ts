import { Queue, type JobsOptions } from 'bullmq';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export const QUEUES = {
  ingest: 'triptale-ingest',
  process: 'triptale-process',
  analyze: 'triptale-analyze',
  strategist: 'triptale-strategist',
  maintenance: 'triptale-maintenance',
} as const;

export interface IngestJob {
  sourceId: string;
}
export interface MediaJob {
  mediaId: string;
}
export interface StrategistJob {
  runId: string;
}
export interface ScoutScanJob {
  kind: 'trending_audio' | 'trending_reels' | 'reels_search';
  countries?: string[];
  keywords?: string[];
}

/**
 * A fresh ioredis client. BullMQ 6 treats ioredis as an optional peer and, under native ESM, requires an
 * already-constructed client (connection options alone fail to load it).
 */
export function redisConnection(): Redis {
  return new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
}

const defaultJobOptions: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5000 },
  removeOnComplete: { age: 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600 },
};

let queues: {
  ingest: Queue<IngestJob>;
  process: Queue<MediaJob>;
  analyze: Queue<MediaJob>;
  strategist: Queue<StrategistJob>;
  maintenance: Queue;
} | null = null;

export function getQueues() {
  if (!queues) {
    const connection = redisConnection();
    queues = {
      ingest: new Queue<IngestJob>(QUEUES.ingest, { connection, defaultJobOptions }),
      process: new Queue<MediaJob>(QUEUES.process, { connection, defaultJobOptions }),
      analyze: new Queue<MediaJob>(QUEUES.analyze, { connection, defaultJobOptions }),
      strategist: new Queue<StrategistJob>(QUEUES.strategist, {
        connection,
        defaultJobOptions: { ...defaultJobOptions, attempts: 3, backoff: { type: 'exponential', delay: 30_000 } },
      }),
      maintenance: new Queue(QUEUES.maintenance, { connection, defaultJobOptions: { ...defaultJobOptions, attempts: 1 } }),
    };
  }
  return queues;
}

/**
 * Job IDs make enqueueing idempotent: adding a job whose ID already exists (waiting/active) is a no-op,
 * so "resume" or duplicate clicks never double-process an item.
 */
export const enqueue = {
  ingest: (sourceId: string) => getQueues().ingest.add('ingest', { sourceId }, { jobId: `ingest-${sourceId}` }),
  process: (mediaIds: string[], priority?: number) =>
    getQueues().process.addBulk(
      mediaIds.map((mediaId) => ({ name: 'process', data: { mediaId }, opts: { jobId: `process-${mediaId}`, priority } }))
    ),
  analyze: (mediaIds: string[]) =>
    getQueues().analyze.addBulk(
      mediaIds.map((mediaId) => ({ name: 'analyze', data: { mediaId }, opts: { jobId: `analyze-${mediaId}-v${env.ANALYSIS_VERSION}` } }))
    ),
  strategist: (runId: string) => getQueues().strategist.add('strategist', { runId }, { jobId: `strategist-${runId}` }),
  /** One scout scan per kind per UTC day: repeated "Run now" clicks don't spend the budget twice. */
  scoutScan: (job: ScoutScanJob) =>
    getQueues().maintenance.add('scout-scan', job, { jobId: `scout-${job.kind}-${new Date().toISOString().slice(0, 10)}` }),
};

/** Mondays 06:00 UTC. */
export const SCOUT_WEEKLY_CRON = '0 6 * * 1';

/** Hourly maintenance (preview retention). A job scheduler runs it once per interval across all workers. */
export async function scheduleMaintenance() {
  await getQueues().maintenance.upsertJobScheduler('retention-sweep', { every: 60 * 60_000 }, { name: 'retention-sweep' });
  // Daily creator-radar scan (a no-op until Meta credentials are configured)
  await getQueues().maintenance.upsertJobScheduler('radar-scan', { every: 24 * 60 * 60_000 }, { name: 'radar-scan' });
  // Weekly trend scout (a no-op unless SCOUT_ENABLED and APIFY_TOKEN are set; budget-guarded per run).
  // A fixed cron time, not `every`: an `every` scheduler fires as soon as it is created, so enabling the
  // scout and restarting would spend on a full scan at once.
  await getQueues().maintenance.upsertJobScheduler('scout-weekly', { pattern: SCOUT_WEEKLY_CRON, tz: 'UTC' }, { name: 'scout-weekly' });
}

export async function closeQueues() {
  if (!queues) return;
  await Promise.all(Object.values(queues).map((q) => q.close()));
  queues = null;
}
