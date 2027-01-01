import crypto from 'crypto';
import fs from 'fs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { parseOverride } from '../trends/scout/inputOverrides.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

/**
 * Loads server/.env, then the repository-root .env. Real environment variables win, then the first
 * file with a NON-EMPTY value: an empty `KEY=` (e.g. a copied .env.example) never hides a real value
 * set in the other file.
 */
const ENV_FILES = [path.join(serverRoot, '.env'), path.resolve(serverRoot, '../.env')];
const loadedEnvFiles: string[] = [];
for (const file of ENV_FILES) {
  if (!fs.existsSync(file)) continue;
  loadedEnvFiles.push(file);
  for (const [key, value] of Object.entries(dotenv.parse(fs.readFileSync(file)))) {
    if ((process.env[key] === undefined || process.env[key] === '') && value !== '') process.env[key] = value;
  }
}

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
  // v2: Instagram shot intelligence (hook strength, crop safety, text space, format fit)
  ANALYSIS_VERSION: z.coerce.number().int().default(2),
  /** Google Photos thumbnails/previews are deleted after this many days (analysis + IDs are kept). */
  PREVIEW_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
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
  /** Comma-separated emails that get the admin role (trend curation, creator radar). */
  ADMIN_EMAILS: z.string().default(''),
  /** Days a verified trend stays live after an admin verifies it. */
  TREND_VERIFIED_DAYS: z.coerce.number().int().min(1).default(21),
  /** A creator's Reel is an outlier when its views (or likes) reach this multiple of the creator's median. */
  RADAR_OUTLIER_RATIO: z.coerce.number().min(1.5).default(3),

  // Trend scout (admin-only, third-party Apify actors). Off unless SCOUT_ENABLED=true AND APIFY_TOKEN is set.
  SCOUT_ENABLED: bool(false),
  APIFY_TOKEN: z.string().default(''),
  APIFY_BASE_URL: z.string().url().default('https://api.apify.com'),
  /** Actor IDs ("username/actor-name") live in env so a broken actor can be swapped without a deploy. */
  SCOUT_ACTOR_TRENDING_REELS: z.string().default('instagram-data-api/instagram-trending-reels-scraper'),
  SCOUT_ACTOR_TRENDING_AUDIO: z.string().default('seemuapps/instagram-trending-reels-audio'),
  SCOUT_ACTOR_REELS_SEARCH: z.string().default('memo23/instagram-reels-search-scraper'),
  SCOUT_COUNTRIES: z.string().default('US,GB,IN'),
  SCOUT_KEYWORDS: z.string().default('travel reels,bali travel,europe travel,road trip,solo travel,hidden gems'),
  SCOUT_MAX_ITEMS_PER_RUN: z.coerce.number().int().min(1).max(1000).default(150),
  /** Passed to Apify as maxTotalChargeUsd: the actor stops charging past this. */
  SCOUT_MAX_USD_PER_RUN: z.coerce.number().positive().max(20).default(1),
  /** TripTale refuses to start a run that could take this calendar month's spend past this. */
  SCOUT_MONTHLY_BUDGET_USD: z.coerce.number().min(0).default(10),
  SCOUT_VIRAL_RATIO: z.coerce.number().min(1).default(5),
  SCOUT_RETENTION_DAYS: z.coerce.number().int().min(1).default(60),
  /** Give up on (and abort) an Apify run after this long. */
  SCOUT_RUN_TIMEOUT_SEC: z.coerce.number().int().min(30).max(3600).default(600),
  /** Most viral travel Reels sent to the AI per format-suggestion pass. */
  SCOUT_CLUSTER_MAX_REELS: z.coerce.number().int().min(3).max(100).default(40),
  /** JSON merged over each actor's built-in input (fix a renamed input field without a deploy). */
  SCOUT_INPUT_TRENDING_AUDIO: z.string().default(''),
  SCOUT_INPUT_TRENDING_REELS: z.string().default(''),
  SCOUT_INPUT_REELS_SEARCH: z.string().default(''),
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

function csv(v: string): string[] {
  return [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))];
}

function scoutInputOverrides() {
  try {
    return {
      trending_audio: parseOverride('SCOUT_INPUT_TRENDING_AUDIO', raw.SCOUT_INPUT_TRENDING_AUDIO),
      trending_reels: parseOverride('SCOUT_INPUT_TRENDING_REELS', raw.SCOUT_INPUT_TRENDING_REELS),
      reels_search: parseOverride('SCOUT_INPUT_REELS_SEARCH', raw.SCOUT_INPUT_REELS_SEARCH),
    };
  } catch (err) {
    console.error(`Invalid trend scout configuration: ${(err as Error).message}`);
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
  scoutCountries: csv(raw.SCOUT_COUNTRIES).map((c) => c.toUpperCase()),
  scoutKeywords: csv(raw.SCOUT_KEYWORDS),
  scoutInputOverrides: scoutInputOverrides(),
  strategistModel: raw.GEMINI_STRATEGIST_MODEL || raw.GEMINI_MODEL,
  googleRedirectUri: `${raw.PUBLIC_API_URL}/api/auth/google/callback`,
  adminEmails: new Set(raw.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),
  migrationsDir: path.join(serverRoot, 'migrations'),
  loadedEnvFiles,
};

/** Startup diagnostics: where config came from and what each integration is missing (never values). */
export function configReport(): string[] {
  const missing = (...keys: Array<keyof typeof raw>) => keys.filter((k) => !raw[k]);
  const line = (name: string, keys: Array<keyof typeof raw>, fallback: string) => {
    const m = missing(...keys);
    return m.length ? `${name}: NOT configured (missing ${m.join(', ')}) — ${fallback}` : `${name}: configured`;
  };
  return [
    loadedEnvFiles.length
      ? `Config loaded from: ${loadedEnvFiles.join(', ')}`
      : `No .env file found. Looked for: ${ENV_FILES.join(', ')} (on Windows, check the file isn't named ".env.txt")`,
    line('Google sign-in / Photos', ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'], 'dev login and uploads only'),
    raw.AI_FORCE_MOCK ? 'AI: mock forced (AI_FORCE_MOCK=true)' : line('Gemini AI', ['GEMINI_API_KEY'], 'using the labeled mock provider'),
    line('Instagram live trends', ['INSTAGRAM_GRAPH_ACCESS_TOKEN', 'INSTAGRAM_BUSINESS_ACCOUNT_ID'], 'evergreen + admin trends only'),
    !raw.SCOUT_ENABLED
      ? 'Trend scout: off (SCOUT_ENABLED=false)'
      : !raw.APIFY_TOKEN
        ? 'Trend scout: NOT configured (missing APIFY_TOKEN) — scans are skipped'
        : `Trend scout: enabled (budget $${raw.SCOUT_MONTHLY_BUDGET_USD}/month, max $${raw.SCOUT_MAX_USD_PER_RUN}/run)`,
    `Google Photos previews are kept ${raw.PREVIEW_RETENTION_DAYS} days`,
  ];
}

export type Env = typeof env;
