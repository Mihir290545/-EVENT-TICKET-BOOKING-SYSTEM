import { Router } from 'express';
import {
  addSeatsSchema,
  bookTicketsSchema,
  createEventSchema,
  updateEventSchema,
} from '@vyora/shared';
import * as eventController from '../controllers/event.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createEventRouter(): Router {
  const router = Router();

  // All /api/events endpoints are protected per Incubyte assignment specification
  router.use(authenticate);

  router.get('/', asyncHandler(eventController.listEvents));
  router.get('/search', asyncHandler(eventController.searchEvents));
  router.get('/:id', asyncHandler(eventController.getEvent));

  router.post(
    '/',
    requireRole('ADMIN'),
    validateBody(createEventSchema),
    asyncHandler(eventController.createEvent),
  );
  router.put(
    '/:id',
    requireRole('ADMIN'),
    validateBody(updateEventSchema),
    asyncHandler(eventController.updateEvent),
  );
  router.delete('/:id', requireRole('ADMIN'), asyncHandler(eventController.deleteEvent));
  router.post(
    '/:id/add-seats',
    requireRole('ADMIN'),
    validateBody(addSeatsSchema),
    asyncHandler(eventController.addSeats),
  );

  router.post(
    '/:id/book',
    validateBody(bookTicketsSchema),
    asyncHandler(eventController.bookTickets),
  );

  return router;
}
