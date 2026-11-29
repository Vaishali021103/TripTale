import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: ['req.headers.cookie', 'req.headers.authorization', '*.access_token', '*.refresh_token', '*.accessToken'],
    censor: '[redacted]',
  },
  base: undefined,
});

export function childLogger(module: string) {
  return logger.child({ module });
}
