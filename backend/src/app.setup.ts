import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

/** Audio travels as base64 JSON; Express's 100 kb default would reject it. */
export const DEFAULT_BODY_LIMIT = '10mb';

/** Comma-separated list of allowed browser origins, e.g. "https://app.example.com". */
function parseOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

/** Shared HTTP setup so the real app and e2e tests behave the same. */
export function configureApp(app: INestApplication): void {
  // Behind Caddy: trust one proxy hop so req.ip is the real client (rate-limit key).
  (app as NestExpressApplication).set('trust proxy', 1);
  const limit = process.env.BODY_LIMIT || DEFAULT_BODY_LIMIT;
  (app as NestExpressApplication).useBodyParser('json', { limit });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const origins = parseOrigins(process.env.CORS_ORIGIN);
  // Without CORS_ORIGIN, cross-origin browser calls stay blocked (secure default).
  if (origins.length > 0) {
    // Browsers hide Retry-After from cross-origin scripts unless it is exposed.
    app.enableCors({ origin: origins, exposedHeaders: ['Retry-After'] });
  }
}
