import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { sessionsRepo } from '../db/repos/users.js';
import { randomToken, sha256 } from '../lib/crypto.js';
import type { User } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';

export const SESSION_COOKIE = 'tt_session';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export async function startSession(res: Response, userId: string) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + env.SESSION_TTL_DAYS * 86_400_000);
  await sessionsRepo.create(sha256(token), userId, expires);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    expires,
    path: '/',
  });
}

export async function endSession(req: Request, res: Response) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) await sessionsRepo.delete(sha256(token));
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Loads req.user from the session cookie when present. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string' && token.length > 20) {
      req.user = (await sessionsRepo.findUser(sha256(token))) ?? undefined;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new AppError('Please sign in to continue.', 401, 'UNAUTHENTICATED'));
  next();
}

/**
 * CSRF defense for cookie-authenticated requests: state-changing calls must carry a custom header,
 * which browsers refuse to send cross-origin without a CORS preflight (and CORS only allows our client).
 */
export function requireCsrfHeader(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'triptale') {
    return next(new AppError('Missing X-Requested-With header', 403, 'CSRF_CHECK_FAILED'));
  }
  next();
}

/** Admin-only area: trend curation and the creator radar. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new AppError('Please sign in to continue.', 401, 'UNAUTHENTICATED'));
  if (req.user.role !== 'admin') return next(new AppError('This area is for TripTale admins.', 403, 'FORBIDDEN'));
  next();
}

export function userId(req: Request): string {
  if (!req.user) throw new AppError('Please sign in to continue.', 401, 'UNAUTHENTICATED');
  return req.user.id;
}
