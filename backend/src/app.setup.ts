import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import helmet from 'helmet';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { MAX_DATASET_BYTES } from './data-sources/data-sources.service';

/** Shared by main.ts and the e2e tests, so tests exercise the real middleware stack. */
export function configureApp(app: NestExpressApplication) {
  app.set('trust proxy', 1); // one hosting load balancer in front; needed for real client IPs
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // unsafe-eval: calculated fields are compiled in the browser with `new Function`
          scriptSrc: ["'self'", "'unsafe-eval'"],
          styleSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://fonts.googleapis.com',
          ],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          // The browser talks to the user's own Ollama directly
          connectSrc: [
            "'self'",
            'https:',
            'http://localhost:*',
            'http://127.0.0.1:*',
          ],
          workerSrc: ["'self'", 'blob:'],
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '5mb' }));
  app.use(limitUploadsInMemory);
  app.use(express.raw({ type: 'application/gzip', limit: MAX_DATASET_BYTES }));
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  serveFrontend(app);
}

/** Uploads wait in memory for their turn to be saved. More than this at once would end a 512 MB server. */
export const MAX_WAITING_BYTES = 4 * MAX_DATASET_BYTES;
let waitingBytes = 0;

function limitUploadsInMemory(req: Request, res: Response, next: NextFunction) {
  if (!req.is('application/gzip')) return next();
  // Without a length, count the most it can be
  const size = Math.min(
    Number(req.headers['content-length'] ?? MAX_DATASET_BYTES),
    MAX_DATASET_BYTES,
  );
  if (waitingBytes + size > MAX_WAITING_BYTES)
    return void res.status(503).json({
      statusCode: 503,
      message: 'The server is busy with other uploads. Try again in a minute.',
    });
  waitingBytes += size;
  res.on('close', () => (waitingBytes -= size));
  next();
}

/** Serves the built SPA from the same origin as the API: one process, no CORS, first-party cookies. */
function serveFrontend(app: NestExpressApplication) {
  const root = resolve(
    process.env.STATIC_DIR || join(__dirname, '..', '..', 'dist'),
  );
  const index = join(root, 'index.html');
  if (!existsSync(index)) return;
  app.use(
    '/assets',
    express.static(join(root, 'assets'), {
      immutable: true,
      maxAge: '1y',
      fallthrough: false,
    }),
  );
  app.use(express.static(root, { index: false }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (
      !['GET', 'HEAD'].includes(req.method) ||
      req.path === '/api' ||
      req.path.startsWith('/api/')
    )
      return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(index);
  });
}
