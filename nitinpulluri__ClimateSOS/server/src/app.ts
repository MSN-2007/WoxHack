import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { corsOrigins, isProd } from './config/env';
import { logger } from './utils/logger';
import { api } from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

const here = path.dirname(fileURLToPath(import.meta.url));
/** The built React app. In production one process serves the API, sockets and the UI. */
const clientDist = [path.resolve(here, '../../client/dist'), path.resolve(here, '../client/dist')].find((p) =>
  fs.existsSync(path.join(p, 'index.html')),
);

export function createApp() {
  const app = express();
  // Behind cloudflared / ngrok the real client IP is in X-Forwarded-For.
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org', 'https://server.arcgisonline.com'],
          'connect-src': ["'self'", 'ws:', 'wss:'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
          'upgrade-insecure-requests': null,
        },
      },
      crossOriginEmbedderPolicy: false,
      // OSM/CARTO tile servers reject requests with no Referer.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use(cors(isProd ? { origin: false } : { origin: corsOrigins, credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => !req.url?.startsWith('/api') || req.url === '/api/health' },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
    }),
  );

  // Generous limit: a whole demo room may share one tunnel IP.
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 1500, standardHeaders: 'draft-7', legacyHeaders: false }));
  app.use('/api', api);
  app.use('/api', notFoundHandler);

  if (clientDist) {
    // Hashed build files never change, so they can be cached for a long time.
    app.use(express.static(clientDist, { maxAge: '1y', immutable: true, index: false }));
    // A missing build file must be a 404, not index.html, or an old open page breaks blank.
    app.get(/^\/assets\//, (_req, res) => res.status(404).end());
    // SPA fallback: every non-API route renders the React app. index.html is never cached,
    // so phones always pick up the latest build after an update.
    app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
