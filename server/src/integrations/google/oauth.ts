import { env } from '../../config/env.js';
import { connectionsRepo } from '../../db/repos/users.js';
import { childLogger } from '../../lib/logger.js';
import { AppError } from '../../utils/AppError.js';

const log = childLogger('google-oauth');

export const GOOGLE_SCOPES = {
  login: ['openid', 'email', 'profile'],
  /** Only scope needed for the Photos Picker: read access to items the user explicitly picks. */
  photosPicker: ['https://www.googleapis.com/auth/photospicker.mediaitems.readonly'],
};

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
  id_token?: string;
}

export function assertGoogleConfigured() {
  if (!env.googleConfigured) {
    throw new AppError(
      'Google sign-in is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
      503,
      'GOOGLE_NOT_CONFIGURED'
    );
  }
}

export function buildAuthUrl(opts: { scopes: string[]; state: string; codeChallenge: string; loginHint?: string; forceConsent?: boolean }) {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.googleRedirectUri,
    response_type: 'code',
    scope: opts.scopes.join(' '),
    state: opts.state,
    access_type: 'offline',
    include_granted_scopes: 'true', // incremental authorization
    code_challenge: opts.codeChallenge,
    code_challenge_method: 'S256',
  });
  if (opts.loginHint) params.set('login_hint', opts.loginHint);
  if (opts.forceConsent) params.set('prompt', 'consent');
  return `${AUTH_URL}?${params.toString()}`;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...body }),
  });
  const data = (await res.json().catch(() => ({}))) as TokenResponse & { error?: string; error_description?: string };
  if (!res.ok) {
    const err = new AppError(data.error_description || data.error || 'Google token request failed', 401, 'GOOGLE_TOKEN_ERROR');
    (err as AppError & { oauthError?: string }).oauthError = data.error;
    throw err;
  }
  return data;
}

export function exchangeCode(code: string, codeVerifier: string) {
  return tokenRequest({ grant_type: 'authorization_code', code, code_verifier: codeVerifier, redirect_uri: env.googleRedirectUri });
}

export async function fetchUserInfo(accessToken: string) {
  const res = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new AppError('Could not read Google profile', 401, 'GOOGLE_PROFILE_ERROR');
  return (await res.json()) as { sub: string; email: string; email_verified?: boolean; name?: string; picture?: string };
}

export async function revokeToken(token: string) {
  await fetch(REVOKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
  }).catch((err) => log.warn({ err }, 'Token revocation request failed'));
}

export class GoogleReauthRequired extends AppError {
  constructor(message = 'Your Google connection has expired. Please reconnect Google Photos.') {
    super(message, 401, 'GOOGLE_REAUTH_REQUIRED');
  }
}

/** Returns a usable access token, refreshing it if it expires within 2 minutes. */
export async function getGoogleAccessToken(userId: string, requiredScopes: string[] = GOOGLE_SCOPES.photosPicker): Promise<string> {
  const conn = await connectionsRepo.get(userId, 'google');
  if (!conn || conn.status === 'revoked') throw new GoogleReauthRequired('Google Photos is not connected yet.');
  const missing = requiredScopes.filter((s) => !conn.scopes.includes(s));
  if (missing.length) throw new GoogleReauthRequired('Google Photos permission has not been granted yet.');

  const expiresAt = conn.accessExpiresAt ? new Date(conn.accessExpiresAt).getTime() : 0;
  if (conn.accessToken && conn.status === 'active' && expiresAt - Date.now() > 120_000) return conn.accessToken;

  if (!conn.refreshToken) {
    await connectionsRepo.markNeedsReauth(userId, 'google', 'No refresh token available');
    throw new GoogleReauthRequired();
  }
  try {
    const tokens = await tokenRequest({ grant_type: 'refresh_token', refresh_token: conn.refreshToken });
    await connectionsRepo.updateAccessToken(userId, 'google', tokens.access_token, new Date(Date.now() + tokens.expires_in * 1000));
    return tokens.access_token;
  } catch (err) {
    const oauthError = (err as { oauthError?: string }).oauthError;
    if (oauthError === 'invalid_grant' || oauthError === 'unauthorized_client') {
      await connectionsRepo.markNeedsReauth(userId, 'google', `Refresh failed: ${oauthError}`);
      throw new GoogleReauthRequired();
    }
    throw err; // transient: let the job retry
  }
}
