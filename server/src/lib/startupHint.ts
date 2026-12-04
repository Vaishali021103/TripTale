import { env } from '../config/env.js';

/** Turns connection failures to local infrastructure into an actionable message. */
export function startupHint(err: unknown, databaseUrl = env.DATABASE_URL, redisUrl = env.REDIS_URL): string | null {
  const e = err as { code?: string; port?: number; errors?: Array<{ code?: string; port?: number }> };
  if (e?.code !== 'ECONNREFUSED') return null;
  const refused = e.port ?? e.errors?.find((x) => x.port)?.port;
  const dbPort = Number(new URL(databaseUrl).port || 5432);
  const redisPort = Number(new URL(redisUrl).port || 6379);
  const what = refused === dbPort ? `PostgreSQL (port ${dbPort})` : refused === redisPort ? `Redis (port ${redisPort})` : `a service on port ${refused}`;
  return `Cannot reach ${what}. Start Docker Desktop, run "docker compose up -d" in the repository root, wait until "docker compose ps" shows postgres as healthy, then restart "npm run dev".`;
}

