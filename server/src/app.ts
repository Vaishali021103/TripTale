import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { getAIProvider } from './ai/registry.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { loadUser, requireAdmin, requireCsrfHeader, requireUser } from './http/auth.js';
import { adminRouter } from './http/routes/adminRoutes.js';
import { accountRouter } from './http/routes/accountRoutes.js';
import { authRouter } from './http/routes/authRoutes.js';
import { ideaRouter, strategistRouter } from './http/routes/ideaRoutes.js';
import { mediaRouter } from './http/routes/mediaRoutes.js';
import { trendRouter } from './http/routes/trendRoutes.js';
import { tripRouter } from './http/routes/tripRoutes.js';
import { handler } from './http/util.js';
import { logger } from './lib/logger.js';
import { checkFfmpeg } from './media/ffmpeg.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { getStorage } from './storage/ObjectStorage.js';

const SENSITIVE_QUERY = /([?&](?:code|state|access_token|refresh_token|id_token|token|key)=)[^&#]*/gi;

/** Strips secrets from a request URL before it is logged. */
export function redactUrl(url: string): string {
  return url.replace(SENSITIVE_QUERY, '$1[redacted]');
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: [env.CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    })
  );
  if (!env.isTest) {
    app.use(
      pinoHttp({
        logger,
        autoLogging: { ignore: (req) => /\/(thumbnail|preview|progress)$/.test(req.url ?? '') },
        // Minimal request logs: never headers (cookies) or OAuth query params (one-time codes, state)
        serializers: {
          req: (req: { id: unknown; method: string; url: string }) => ({ id: req.id, method: req.method, url: redactUrl(req.url) }),
          res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
        },
      })
    );
  }
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  const limiter = (windowMs: number, limit: number) =>
    rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, skip: () => env.isTest });
  const aiLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? '0.0.0.0'),
    message: { error: { code: 'RATE_LIMITED', message: 'Slow down a little — too many AI requests. Try again in a minute.' } },
    skip: () => env.isTest,
  });

  const api = express.Router();
  api.use(limiter(15 * 60_000, 3000));
  api.use(requireCsrfHeader);
  api.use(loadUser);

  api.get(
    '/health',
    handler(async (_req, res) => {
      let database = false;
      try {
        await pool.query('SELECT 1');
        database = true;
      } catch {
        database = false;
      }
      const ai = getAIProvider();
      res.json({
        status: database ? 'ok' : 'degraded',
        database,
        ai: { provider: ai.name, model: ai.model, isMock: ai.isMock },
        google: { configured: env.googleConfigured },
        media: await checkFfmpeg(),
        storage: getStorage().driver,
      });
    })
  );

  api.use('/auth', limiter(15 * 60_000, 100), authRouter);
  api.use(requireUser);
  api.use('/trips', tripRouter);
  api.use('/media/search', aiLimiter);
  api.use('/media', mediaRouter);
  api.post('/strategist/trips/:tripId/runs', aiLimiter);
  api.use('/strategist', strategistRouter);
  api.post('/ideas/:ideaId/regenerate', aiLimiter);
  api.use('/ideas', ideaRouter);
  api.use('/trends', trendRouter);
  api.use('/admin', requireAdmin, adminRouter);
  api.use('/', accountRouter);

  app.use('/api', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
