import { Router } from 'express';
import { verifyQrSchema } from '@vyora/shared';
import * as bookingController from '../controllers/booking.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createTicketRouter(): Router {
  const router = Router();

  router.use(authenticate);
  router.post(
    '/verify',
    requireRole('ADMIN'),
    validateBody(verifyQrSchema),
    asyncHandler(bookingController.verifyTicketQr),
  );

  return router;
}
