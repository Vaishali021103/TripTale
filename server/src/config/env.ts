import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

// server/.env takes precedence over the repository root .env
dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });
dotenv.config({ path: path.join(serverRoot, '../.env'), quiet: true });

const bool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : ['1', 'true', 'yes'].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(5000),
  PUBLIC_API_URL: z.string().url().default('http://localhost:5000'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  LOG_LEVEL: z.string().default('info'),

  DATABASE_URL: z.string().default('postgres://triptale:triptale@localhost:5433/triptale'),
  REDIS_URL: z.string().default('redis://localhost:6380'),
  /** inline: API process also runs workers. separate: run `npm run worker`. */
  WORKER_MODE: z.enum(['inline', 'separate']).default('inline'),

  SESSION_SECRET: z.string().default(''),
  TOKEN_ENCRYPTION_KEY: z.string().default(''),
  SESSION_TTL_DAYS: z.coerce.number().default(30),
  /** Allows passwordless single-user login for local development. Never enable in production. */
  DEV_AUTH: bool(true),

  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_PICKER_MAX_ITEMS: z.coerce.number().int().min(1).max(2000).default(2000),

  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_STRATEGIST_MODEL: z.string().default(''),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-2'),
  /** Force the mock provider even when a key is set (tests). */
  AI_FORCE_MOCK: bool(false),
  ANALYSIS_VERSION: z.coerce.number().int().default(1),
  AI_DAILY_TOKEN_BUDGET: z.coerce.number().int().default(2_000_000),
  AI_MAX_ANALYZED_ITEMS_PER_TRIP: z.coerce.number().int().default(3000),
  VIDEO_MAX_ANALYSIS_SEC: z.coerce.number().default(600),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_ROOT: z.string().default(path.join(serverRoot, 'storage')),
  S3_BUCKET: z.string().default(''),
  S3_REGION: z.string().default('auto'),
  S3_ENDPOINT: z.string().default(''),
  S3_ACCESS_KEY_ID: z.string().default(''),
  S3_SECRET_ACCESS_KEY: z.string().default(''),

  FFMPEG_PATH: z.string().default(''),
  FFPROBE_PATH: z.string().default(''),
  MAX_UPLOAD_FILE_MB: z.coerce.number().default(500),
  MAX_FILES_PER_UPLOAD: z.coerce.number().int().default(50),
  PROCESS_CONCURRENCY: z.coerce.number().int().default(3),
  ANALYZE_CONCURRENCY: z.coerce.number().int().default(2),

  INSTAGRAM_GRAPH_ACCESS_TOKEN: z.string().default(''),
  INSTAGRAM_BUSINESS_ACCOUNT_ID: z.string().default(''),
  INSTAGRAM_GRAPH_VERSION: z.string().default('v23.0'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', z.prettifyError(parsed.error));
  process.exit(1);
}
const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  const missing = ['SESSION_SECRET', 'TOKEN_ENCRYPTION_KEY'].filter((k) => !raw[k as keyof typeof raw]);
  if (missing.length) {
    console.error(`Missing required production secrets: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (raw.DEV_AUTH) {
    console.error('DEV_AUTH must be false in production.');
    process.exit(1);
  }
}

const sessionSecret = raw.SESSION_SECRET || 'triptale-dev-only-session-secret';

/** 32-byte key used for AES-256-GCM encryption of OAuth tokens. */
function resolveEncryptionKey(): Buffer {
  if (raw.TOKEN_ENCRYPTION_KEY) {
    const key = Buffer.from(raw.TOKEN_ENCRYPTION_KEY, 'base64');
    if (key.length !== 32) {
      console.error('TOKEN_ENCRYPTION_KEY must be 32 bytes encoded as base64 (openssl rand -base64 32).');
      process.exit(1);
    }
    return key;
  }
  return crypto.createHash('sha256').update(`token-key:${sessionSecret}`).digest();
}

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  serverRoot,
  sessionSecret,
  tokenEncryptionKey: resolveEncryptionKey(),
  usingDevSecrets: !raw.SESSION_SECRET || !raw.TOKEN_ENCRYPTION_KEY,
  googleConfigured: Boolean(raw.GOOGLE_CLIENT_ID && raw.GOOGLE_CLIENT_SECRET),
  geminiConfigured: Boolean(raw.GEMINI_API_KEY) && !raw.AI_FORCE_MOCK,
  instagramConfigured: Boolean(raw.INSTAGRAM_GRAPH_ACCESS_TOKEN && raw.INSTAGRAM_BUSINESS_ACCOUNT_ID),
  strategistModel: raw.GEMINI_STRATEGIST_MODEL || raw.GEMINI_MODEL,
  googleRedirectUri: `${raw.PUBLIC_API_URL}/api/auth/google/callback`,
  migrationsDir: path.join(serverRoot, 'migrations'),
};

export type Env = typeof env;
