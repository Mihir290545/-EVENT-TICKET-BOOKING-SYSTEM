import { Router } from 'express';
import { initiateCheckoutSchema } from '@vyora/shared';
import * as bookingController from '../controllers/booking.controller.js';
import * as paymentController from '../controllers/payment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createBookingRouter(): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/me', asyncHandler(bookingController.getMyBookings));
  router.post(
    '/initiate',
    validateBody(initiateCheckoutSchema),
    asyncHandler(paymentController.initiateCheckout),
  );
  router.get('/:id', asyncHandler(bookingController.getMyBookingById));
  router.post('/:id/cancel', asyncHandler(bookingController.cancelBooking));

  return router;
}
