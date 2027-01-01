import { env } from '../../config/env.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import type { User, UserPreferences } from '../../types/domain.js';
import { mapRow } from '../mappers.js';
import { query, queryOne } from '../pool.js';

export interface OAuthConnection {
  id: string;
  userId: string;
  provider: string;
  providerAccountEmail: string | null;
  scopes: string[];
  accessToken: string | null;
  refreshToken: string | null;
  accessExpiresAt: string | null;
  status: 'active' | 'needs_reauth' | 'revoked';
  lastError: string | null;
  updatedAt: string;
}

/** Admin if the stored role says so or the email is listed in ADMIN_EMAILS. */
function toUser(row: Record<string, unknown>): User {
  const u = mapRow<User>(row);
  return { ...u, role: u.role === 'admin' || env.adminEmails.has(u.email.toLowerCase()) ? 'admin' : 'user' };
}

export const usersRepo = {
  async getById(id: string): Promise<User | null> {
    const row = await queryOne('SELECT id, email, name, avatar_url, role FROM users WHERE id = $1', [id]);
    return row ? toUser(row) : null;
  },

  async upsertByEmail(input: { email: string; name: string; avatarUrl?: string | null; googleSub?: string | null }) {
    const row = await queryOne(
      `INSERT INTO users (email, name, avatar_url, google_sub) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET
         name = COALESCE(NULLIF(EXCLUDED.name, ''), users.name),
         avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
         google_sub = COALESCE(EXCLUDED.google_sub, users.google_sub),
         updated_at = now()
       RETURNING id, email, name, avatar_url, role`,
      [input.email.toLowerCase(), input.name, input.avatarUrl ?? null, input.googleSub ?? null]
    );
    return toUser(row!);
  },

  async delete(id: string): Promise<void> {
    await query('DELETE FROM users WHERE id = $1', [id]);
  },

  async getPreferences(id: string): Promise<UserPreferences> {
    const row = await queryOne<{ preferences: Partial<UserPreferences> }>('SELECT preferences FROM users WHERE id = $1', [id]);
    return { ...DEFAULT_PREFERENCES, ...(row?.preferences ?? {}) };
  },

  /** Merges the given answers into the stored preferences and stamps when they were answered. */
  async setPreferences(id: string, patch: Partial<Omit<UserPreferences, 'answeredAt' | 'learned'>>): Promise<UserPreferences> {
    const row = await queryOne<{ preferences: Partial<UserPreferences> }>(
      `UPDATE users SET preferences = preferences || $2::jsonb || jsonb_build_object('answeredAt', now()), updated_at = now()
       WHERE id = $1 RETURNING preferences`,
      [id, JSON.stringify(patch)]
    );
    return { ...DEFAULT_PREFERENCES, ...(row?.preferences ?? {}) };
  },
};

/** Counts one "not my style" dismissal for an idea category; the strategist avoids repeat offenders. */
export async function learnNotMyStyle(id: string, category: string) {
  const prefs = await usersRepo.getPreferences(id);
  const notMyStyle = { ...(prefs.learned?.notMyStyle ?? {}) };
  notMyStyle[category] = (notMyStyle[category] ?? 0) + 1;
  await query("UPDATE users SET preferences = jsonb_set(preferences, '{learned}', $2::jsonb) WHERE id = $1", [id, JSON.stringify({ notMyStyle })]);
}

export async function resetLearned(id: string): Promise<UserPreferences> {
  const row = await queryOne<{ preferences: Partial<UserPreferences> }>(
    "UPDATE users SET preferences = preferences - 'learned', updated_at = now() WHERE id = $1 RETURNING preferences",
    [id]
  );
  return { ...DEFAULT_PREFERENCES, ...(row?.preferences ?? {}) };
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  platforms: [],
  postsPerWeek: null,
  goal: null,
  answeredAt: null,
  formats: [],
  tone: null,
  avoidTopics: [],
  learned: { notMyStyle: {} },
};

export const sessionsRepo = {
  async create(tokenHash: string, userId: string, expiresAt: Date) {
    await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
      tokenHash,
      userId,
      expiresAt,
    ]);
  },
  async findUser(tokenHash: string): Promise<User | null> {
    const row = await queryOne(
      `SELECT u.id, u.email, u.name, u.avatar_url, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash]
    );
    return row ? toUser(row) : null;
  },
  async delete(tokenHash: string) {
    await query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  },
  async purgeExpired() {
    await query('DELETE FROM sessions WHERE expires_at < now()');
    await query('DELETE FROM oauth_states WHERE expires_at < now()');
  },
};

export const oauthStatesRepo = {
  async create(input: { state: string; userId: string | null; purpose: string; returnTo: string; codeVerifier: string }) {
    await query(
      `INSERT INTO oauth_states (state, user_id, purpose, return_to, code_verifier, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + interval '10 minutes')`,
      [input.state, input.userId, input.purpose, input.returnTo, input.codeVerifier]
    );
  },
  /** Single-use: deletes and returns the state if valid. */
  async consume(state: string) {
    const row = await queryOne<{ user_id: string | null; purpose: string; return_to: string; code_verifier: string }>(
      'DELETE FROM oauth_states WHERE state = $1 AND expires_at > now() RETURNING user_id, purpose, return_to, code_verifier',
      [state]
    );
    return row;
  },
};

function decodeConnection(row: Record<string, unknown>): OAuthConnection {
  const base = mapRow<Omit<OAuthConnection, 'accessToken' | 'refreshToken'>>(row);
  const dec = (v: unknown) => {
    if (typeof v !== 'string' || !v) return null;
    try {
      return decryptSecret(v);
    } catch {
      return null; // key rotated or corrupted: treated as needing re-auth
    }
  };
  return { ...base, accessToken: dec(row.access_token_enc), refreshToken: dec(row.refresh_token_enc) };
}

export const connectionsRepo = {
  async get(userId: string, provider: string): Promise<OAuthConnection | null> {
    const row = await queryOne('SELECT * FROM oauth_connections WHERE user_id = $1 AND provider = $2', [
      userId,
      provider,
    ]);
    return row ? decodeConnection(row) : null;
  },

  async upsert(input: {
    userId: string;
    provider: string;
    email?: string | null;
    scopes: string[];
    accessToken: string;
    refreshToken?: string | null;
    expiresAt: Date;
  }) {
    await query(
      `INSERT INTO oauth_connections (user_id, provider, provider_account_email, scopes, access_token_enc,
         refresh_token_enc, access_expires_at, status, last_error)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', NULL)
       ON CONFLICT (user_id, provider) DO UPDATE SET
         provider_account_email = COALESCE(EXCLUDED.provider_account_email, oauth_connections.provider_account_email),
         scopes = (SELECT ARRAY(SELECT DISTINCT unnest(oauth_connections.scopes || EXCLUDED.scopes))),
         access_token_enc = EXCLUDED.access_token_enc,
         -- Google only returns a refresh token on first consent; keep the existing one otherwise
         refresh_token_enc = COALESCE(EXCLUDED.refresh_token_enc, oauth_connections.refresh_token_enc),
         access_expires_at = EXCLUDED.access_expires_at,
         status = 'active', last_error = NULL, updated_at = now()`,
      [
        input.userId,
        input.provider,
        input.email ?? null,
        input.scopes,
        encryptSecret(input.accessToken),
        input.refreshToken ? encryptSecret(input.refreshToken) : null,
        input.expiresAt,
      ]
    );
  },

  async updateAccessToken(userId: string, provider: string, accessToken: string, expiresAt: Date) {
    await query(
      `UPDATE oauth_connections SET access_token_enc = $3, access_expires_at = $4, status = 'active',
         last_error = NULL, updated_at = now() WHERE user_id = $1 AND provider = $2`,
      [userId, provider, encryptSecret(accessToken), expiresAt]
    );
  },

  async markNeedsReauth(userId: string, provider: string, error: string) {
    await query(
      `UPDATE oauth_connections SET status = 'needs_reauth', last_error = $3, updated_at = now()
       WHERE user_id = $1 AND provider = $2`,
      [userId, provider, error.slice(0, 500)]
    );
  },

  async delete(userId: string, provider: string) {
    await query('DELETE FROM oauth_connections WHERE user_id = $1 AND provider = $2', [userId, provider]);
  },
};
