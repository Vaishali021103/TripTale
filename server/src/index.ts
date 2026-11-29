import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { ensureAppDirectories } from './utils/fileHelpers.js';

async function bootstrap() {
  await ensureAppDirectories();
  await connectDatabase();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[TripTale Server] Running at http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[TripTale Server] Failed to start:', err);
  process.exit(1);
});
