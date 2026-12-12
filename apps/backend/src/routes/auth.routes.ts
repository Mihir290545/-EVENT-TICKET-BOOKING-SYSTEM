import { Router } from 'express';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '@vyora/shared';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import {
  createIpLoginRateLimiter,
  createSensitiveAuthRateLimiter,
} from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createAuthRouter(): Router {
  const router = Router();
  const ipLoginLimiter = createIpLoginRateLimiter();
  const sensitiveLimiter = createSensitiveAuthRateLimiter();

  router.post(
    '/register',
    sensitiveLimiter,
    validateBody(registerSchema),
    asyncHandler(authController.register),
  );
  router.post(
    '/login',
    ipLoginLimiter,
    validateBody(loginSchema),
    asyncHandler(authController.login),
  );
  router.post('/refresh', asyncHandler(authController.refresh));
  router.post('/logout', asyncHandler(authController.logout));
  router.get('/me', authenticate, asyncHandler(authController.getMe));
  router.patch(
    '/me',
    authenticate,
    validateBody(updateProfileSchema),
    asyncHandler(authController.updateMe),
  );
  router.post(
    '/forgot-password',
    sensitiveLimiter,
    validateBody(forgotPasswordSchema),
    asyncHandler(authController.forgotPassword),
  );
  router.post(
    '/reset-password',
    sensitiveLimiter,
    validateBody(resetPasswordSchema),
    asyncHandler(authController.resetPassword),
  );

  return router;
}
