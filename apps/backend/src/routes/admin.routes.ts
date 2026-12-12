import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createAdminRouter(): Router {
  const router = Router();

  router.use(authenticate, requireRole('ADMIN'));

  router.get('/overview', asyncHandler(adminController.getAdminOverview));
  router.get('/bookings', asyncHandler(adminController.getAdminBookings));
  router.get('/payments', asyncHandler(adminController.getAdminPayments));
  router.get('/audit-logs', asyncHandler(adminController.getAuditLogs));
  router.get('/notifications', asyncHandler(adminController.getNotificationStatus));

  return router;
}
