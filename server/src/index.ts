import './providers/media/index.js';
import { createApp } from './app.js';
import { configReport, env } from './config/env.js';
import { startupHint } from './lib/startupHint.js';
import { runMigrations } from './db/migrate.js';
import { pool } from './db/pool.js';
import { sessionsRepo } from './db/repos/users.js';
import { closeQueues } from './jobs/queues.js';
import { startWorkers } from './jobs/workers.js';
import { logger } from './lib/logger.js';
import { seedEvergreenTrends } from './trends/trendService.js';

async function bootstrap() {
  for (const line of configReport()) logger.info(line);
  if (env.usingDevSecrets && !env.isProd) {
    logger.warn('SESSION_SECRET / TOKEN_ENCRYPTION_KEY not set: using development-only derived secrets.');
  }
  await runMigrations();
  await seedEvergreenTrends();
  const workers = env.WORKER_MODE === 'inline' ? startWorkers() : [];

  const server = createApp().listen(env.PORT, () => {
    logger.info(`TripTale API running at http://localhost:${env.PORT} (workers: ${env.WORKER_MODE})`);
  });
  const housekeeping = setInterval(() => sessionsRepo.purgeExpired().catch(() => undefined), 60 * 60_000);

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    clearInterval(housekeeping);
    server.close();
    await Promise.all(workers.map((w) => w.close()));
    await closeQueues();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  const hint = startupHint(err);
  if (hint) logger.error(hint);
  else logger.error({ err }, 'Failed to start TripTale API');
  process.exit(1);
});
