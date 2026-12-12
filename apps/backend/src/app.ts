import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { getEnv } from './config/env.js';
import { openApiSpec } from './config/swagger.js';
import { requireCsrfIfCookieAuth } from './middleware/csrf.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { createApiRateLimiter } from './middleware/rateLimit.middleware.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createBookingRouter } from './routes/booking.routes.js';
import { createEventRouter } from './routes/event.routes.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createOrganizerRouter } from './routes/organizer.routes.js';
import { createPaymentRouter } from './routes/payment.routes.js';
import { createTicketRouter } from './routes/ticket.routes.js';
import { logger } from './utils/logger.js';

const CSRF_EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/payments/webhook',
]);

export function createApp(): Express {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      frameguard: { action: 'deny' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'", ...env.allowedOriginsList],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, false);
          return;
        }
        if (env.allowedOriginsList.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(cookieParser());
  app.use('/api', createApiRateLimiter());

  app.use('/api', (req, res, next) => {
    if (CSRF_EXEMPT_PATHS.has(req.originalUrl.split('?')[0] ?? '')) {
      next();
      return;
    }
    requireCsrfIfCookieAuth(req, res, next);
  });

  app.use('/api', createHealthRouter());
  app.use(
    '/api/docs',
    (_req: Request, res: Response, next: NextFunction) => {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'",
      );
      next();
    },
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec),
  );
  app.use('/api/auth', createAuthRouter());
  app.use('/api/organizers', createOrganizerRouter());
  app.use('/api/events', createEventRouter());
  app.use('/api/bookings', createBookingRouter());
  app.use('/api/payments', createPaymentRouter());
  app.use('/api/tickets', createTicketRouter());
  app.use('/api/admin', createAdminRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
