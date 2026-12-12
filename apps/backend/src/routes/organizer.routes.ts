import { Router } from 'express';
import { organizerSchema } from '@vyora/shared';
import * as organizerController from '../controllers/organizer.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createOrganizerRouter(): Router {
  const router = Router();

  router.get('/', asyncHandler(organizerController.listOrganizers));
  router.get('/:id', asyncHandler(organizerController.getOrganizer));

  router.post(
    '/',
    authenticate,
    requireRole('ADMIN'),
    validateBody(organizerSchema),
    asyncHandler(organizerController.createOrganizer),
  );

  router.put(
    '/:id',
    authenticate,
    requireRole('ADMIN', 'ORGANIZER'),
    validateBody(organizerSchema.partial().strict()),
    asyncHandler(organizerController.updateOrganizer),
  );

  return router;
}
