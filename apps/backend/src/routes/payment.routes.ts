import { Router } from 'express';
import { z } from 'zod';
import { failPaymentSchema, verifyPaymentSchema } from '@vyora/shared';
import * as paymentController from '../controllers/payment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const testAuthorizeSchema = z
  .object({
    bookingId: z.string().uuid(),
    orderId: z.string().trim().min(6).max(128),
    outcome: z.enum(['SUCCESS', 'FAILED', 'CANCELLED']).default('SUCCESS'),
  })
  .strict();

export function createPaymentRouter(): Router {
  const router = Router();

  // Webhook verified via X-Razorpay-Signature HMAC over raw body
  router.post('/webhook', asyncHandler(paymentController.razorpayWebhook));

  router.use(authenticate);
  router.get('/me', asyncHandler(paymentController.getMyPayments));
  router.post('/verify', validateBody(verifyPaymentSchema), asyncHandler(paymentController.verifyPayment));
  router.post('/fail', validateBody(failPaymentSchema), asyncHandler(paymentController.failPayment));
  router.post(
    '/test-authorize',
    validateBody(testAuthorizeSchema),
    asyncHandler(paymentController.testAuthorize),
  );

  return router;
}
