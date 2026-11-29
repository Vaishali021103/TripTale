/** Standalone worker process (WORKER_MODE=separate). Scale horizontally by running more of these. */
import './providers/media/index.js';
import { runMigrations } from './db/migrate.js';
import { pool } from './db/pool.js';
import { closeQueues } from './jobs/queues.js';
import { startWorkers } from './jobs/workers.js';
import { logger } from './lib/logger.js';

async function main() {
  await runMigrations();
  const workers = startWorkers();
  const shutdown = async () => {
    await Promise.all(workers.map((w) => w.close()));
    await closeQueues();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  logger.error({ err }, 'Worker failed to start');
  process.exit(1);
});
