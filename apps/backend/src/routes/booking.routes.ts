import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createBookingRouter(): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/me', asyncHandler(bookingController.getMyBookings));
  router.get('/:id', asyncHandler(bookingController.getMyBookingById));
  router.post('/:id/cancel', asyncHandler(bookingController.cancelBooking));

  return router;
}
