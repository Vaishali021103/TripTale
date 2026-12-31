import { Worker, type Job } from 'bullmq';
import { env } from '../config/env.js';
import { childLogger } from '../lib/logger.js';
import { runStrategist } from '../strategist/strategistService.js';
import { analyzeMedia } from './processors/analyzeMedia.js';
import { ingestPickerSession } from './processors/ingest.js';
import { processMedia } from './processors/processMedia.js';
import { QUEUES, redisConnection, scheduleMaintenance, type IngestJob, type MediaJob, type ScoutScanJob, type StrategistJob } from './queues.js';
import { sweepExpiredPreviews } from './retention.js';
import { radarService } from '../trends/radar/radarService.js';
import { scoutService, sweepScoutData } from '../trends/scout/scoutService.js';

const log = childLogger('workers');

export function startWorkers(): Worker[] {
  const connection = redisConnection();
  const attemptsOf = (job: Job) => ({ attempt: job.attemptsMade + 1, max: job.opts.attempts ?? 1 });

  const workers = [
    new Worker<IngestJob>(QUEUES.ingest, (job) => ingestPickerSession(job.data.sourceId), { connection, concurrency: 2 }),
    new Worker<MediaJob>(
      QUEUES.process,
      (job) => {
        const { attempt, max } = attemptsOf(job);
        return processMedia(job.data.mediaId, attempt, max);
      },
      { connection, concurrency: env.PROCESS_CONCURRENCY }
    ),
    new Worker<MediaJob>(
      QUEUES.analyze,
      (job) => {
        const { attempt, max } = attemptsOf(job);
        return analyzeMedia(job.data.mediaId, attempt, max);
      },
      // Rate limiter smooths bursts against the AI provider's quota
      { connection, concurrency: env.ANALYZE_CONCURRENCY, limiter: { max: 30, duration: 60_000 } }
    ),
    new Worker<StrategistJob>(QUEUES.strategist, (job) => runStrategist(job.data.runId), { connection, concurrency: 2 }),
    new Worker(
      QUEUES.maintenance,
      async (job) => {
        if (job.name === 'radar-scan') return radarService.scanAll();
        if (job.name === 'scout-scan') {
          const data = job.data as ScoutScanJob;
          return scoutService.runScan(data.kind, { countries: data.countries, keywords: data.keywords });
        }
        if (job.name === 'scout-weekly') return scoutService.runWeekly();
        // Scout data expires even after the scout is switched off
        return { expired: await sweepExpiredPreviews(), scout: await sweepScoutData() };
      },
      { connection, concurrency: 1 }
    ),
  ];
  void scheduleMaintenance().catch((err) => log.error({ err: (err as Error).message }, 'Could not schedule maintenance'));

  for (const w of workers) {
    w.on('failed', (job, err) => log.warn({ queue: w.name, jobId: job?.id, attempts: job?.attemptsMade, err: err.message }, 'Job failed'));
    w.on('error', (err) => log.error({ queue: w.name, err: err.message }, 'Worker error'));
  }
  log.info({ concurrency: { process: env.PROCESS_CONCURRENCY, analyze: env.ANALYZE_CONCURRENCY } }, 'Workers started');
  return workers;
}
