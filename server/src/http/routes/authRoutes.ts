import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { connectionsRepo, oauthStatesRepo, usersRepo } from '../../db/repos/users.js';
import {
  GOOGLE_SCOPES,
  assertGoogleConfigured,
  buildAuthUrl,
  exchangeCode,
  fetchUserInfo,
  revokeToken,
} from '../../integrations/google/oauth.js';
import { pkceChallenge, randomToken } from '../../lib/crypto.js';
import { childLogger } from '../../lib/logger.js';
import { AppError } from '../../utils/AppError.js';
import { endSession, requireUser, startSession, userId } from '../auth.js';
import { handler, safeReturnPath } from '../util.js';

const log = childLogger('auth');
export const authRouter = Router();

async function connectionSummary(uid: string) {
  const conn = await connectionsRepo.get(uid, 'google');
  return {
    connected: Boolean(conn && conn.status !== 'revoked'),
    status: conn?.status ?? 'not_connected',
    email: conn?.providerAccountEmail ?? null,
    photosGranted: Boolean(conn?.scopes.includes(GOOGLE_SCOPES.photosPicker[0]) && conn.status === 'active'),
    lastError: conn?.lastError ?? null,
  };
}

authRouter.get(
  '/me',
  handler(async (req, res) => {
    if (!req.user) {
      res.json({ user: null, auth: { devLogin: env.DEV_AUTH, google: env.googleConfigured } });
      return;
    }
    res.json({
      user: req.user,
      preferences: await usersRepo.getPreferences(req.user.id),
      google: await connectionSummary(req.user.id),
      auth: { devLogin: env.DEV_AUTH, google: env.googleConfigured },
    });
  })
);

authRouter.post(
  '/dev-login',
  handler(async (req, res) => {
    if (!env.DEV_AUTH) throw new AppError('Development login is disabled', 403, 'DEV_AUTH_DISABLED');
    const body = z
      .object({ email: z.string().email().default('traveler@triptale.local'), name: z.string().max(80).default('Traveler') })
      .parse(req.body ?? {});
    const user = await usersRepo.upsertByEmail({ email: body.email, name: body.name });
    await startSession(res, user.id);
    res.json({ user });
  })
);

authRouter.post(
  '/logout',
  handler(async (req, res) => {
    await endSession(req, res);
    res.status(204).end();
  })
);

/** Starts the OAuth authorization-code + PKCE flow. purpose=login (identity) or photos (Picker scope, incremental). */
authRouter.get(
  '/google/start',
  handler(async (req, res) => {
    assertGoogleConfigured();
    const purpose = req.query.purpose === 'photos' ? 'photos' : 'login';
    if (purpose === 'photos' && !req.user) throw new AppError('Sign in before connecting Google Photos.', 401, 'UNAUTHENTICATED');
    const state = randomToken(24);
    const verifier = randomToken(48);
    await oauthStatesRepo.create({
      state,
      userId: req.user?.id ?? null,
      purpose,
      returnTo: safeReturnPath(req.query.returnTo),
      codeVerifier: verifier,
    });
    const scopes = purpose === 'photos' ? [...GOOGLE_SCOPES.login, ...GOOGLE_SCOPES.photosPicker] : GOOGLE_SCOPES.login;
    res.redirect(
      buildAuthUrl({
        scopes,
        state,
        codeChallenge: pkceChallenge(verifier),
        loginHint: req.user?.email,
        // Force consent for Photos so Google issues a refresh token for background imports
        forceConsent: purpose === 'photos',
      })
    );
  })
);

authRouter.get(
  '/google/callback',
  handler(async (req, res) => {
    const back = (path: string, params: Record<string, string> = {}) => {
      const url = new URL(path, env.CLIENT_URL);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
      res.redirect(url.toString());
    };
    const state = typeof req.query.state === 'string' ? await oauthStatesRepo.consume(req.query.state) : null;
    if (!state) return back('/login', { google_error: 'invalid_state' });
    if (typeof req.query.error === 'string') return back(state.return_to, { google_error: req.query.error });
    if (typeof req.query.code !== 'string') return back(state.return_to, { google_error: 'missing_code' });

    try {
      const tokens = await exchangeCode(req.query.code, state.code_verifier);
      const granted = tokens.scope.split(' ');
      const profile = await fetchUserInfo(tokens.access_token);
      if (!profile.email || profile.email_verified === false) return back(state.return_to, { google_error: 'unverified_email' });

      let uid = state.user_id;
      if (state.purpose === 'login' || !uid) {
        const user = await usersRepo.upsertByEmail({
          email: profile.email,
          name: profile.name ?? '',
          avatarUrl: profile.picture ?? null,
          googleSub: profile.sub,
        });
        uid = user.id;
        await startSession(res, uid);
      }
      await connectionsRepo.upsert({
        userId: uid,
        provider: 'google',
        email: profile.email,
        scopes: granted,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token ?? null,
        expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
      });
      if (state.purpose === 'photos' && !granted.includes(GOOGLE_SCOPES.photosPicker[0])) {
        // The consent screen lets users untick individual permissions
        return back(state.return_to, { google_error: 'photos_permission_not_granted' });
      }
      return back(state.return_to, state.purpose === 'photos' ? { google_connected: '1' } : {});
    } catch (err) {
      log.warn({ err: (err as Error).message }, 'Google OAuth callback failed');
      return back(state.return_to, { google_error: 'token_exchange_failed' });
    }
  })
);

/** Disconnect Google: revoke tokens at Google and delete them here. Imported media stays unless deleted. */
authRouter.post(
  '/google/disconnect',
  requireUser,
  handler(async (req, res) => {
    const uid = userId(req);
    const conn = await connectionsRepo.get(uid, 'google');
    if (conn) {
      const token = conn.refreshToken ?? conn.accessToken;
      if (token) await revokeToken(token);
      await connectionsRepo.delete(uid, 'google');
    }
    res.json({ google: await connectionSummary(uid) });
  })
);
