import pino from 'pino';
import { env, isProd } from '../config/env';

/** Structured JSON logs in production, pretty logs in development. */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'climatesos' },
  redact: ['req.headers.authorization', 'password', 'passwordHash'],
  ...(isProd || env.NODE_ENV === 'test'
    ? {}
    : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } }),
});
