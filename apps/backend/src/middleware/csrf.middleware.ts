import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import { AppError } from '../errors/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireCsrfIfCookieAuth(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const hasAuthCookie = Boolean(req.cookies?.vyora_access || req.cookies?.vyora_refresh);
  if (!hasAuthCookie) {
    next();
    return;
  }

  const origin = req.headers.origin;
  if (origin) {
    const allowed = getEnv().allowedOriginsList;
    if (!allowed.includes(origin)) {
      next(new AppError(403, 'CSRF_ORIGIN_FORBIDDEN', 'Origin not allowed'));
      return;
    }
  }

  const cookieToken = req.cookies?.vyora_csrf as string | undefined;
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || typeof headerToken !== 'string' || !headerToken) {
    next(new AppError(403, 'CSRF_TOKEN_MISSING', 'CSRF verification failed'));
    return;
  }

  const cookieBuf = Buffer.from(cookieToken);
  const headerBuf = Buffer.from(headerToken);
  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    next(new AppError(403, 'CSRF_TOKEN_INVALID', 'CSRF verification failed'));
    return;
  }

  next();
}
