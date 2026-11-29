import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError, z } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError('API route not found', 404, 'NOT_FOUND'));
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid request input', details: z.flattenError(err) },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `File exceeds the ${env.MAX_UPLOAD_FILE_MB}MB upload limit.`
        : err.code === 'LIMIT_FILE_COUNT'
          ? `You can upload up to ${env.MAX_FILES_PER_UPLOAD} files at once.`
          : err.message;
    res.status(400).json({ error: { code: err.code, message } });
    return;
  }

  logger.error({ err, path: req.path }, 'Unhandled error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      // Don't leak internals in production
      message: env.isProd ? 'An unexpected error occurred.' : err instanceof Error ? err.message : 'Unexpected error',
    },
  });
}
