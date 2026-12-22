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
            'https://rsms.me',
          ],
          fontSrc: [
            "'self'",
            'data:',
            'https://fonts.gstatic.com',
            'https://assets.vercel.com',
            'https://rsms.me',
          ],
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
  app.use(express.raw({ type: 'application/gzip', limit: MAX_DATASET_BYTES }));
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  serveFrontend(app);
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
      req.method !== 'GET' ||
      req.path === '/api' ||
      req.path.startsWith('/api/')
    )
      return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(index);
  });
}
