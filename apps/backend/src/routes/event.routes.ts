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
    requireRole('ADMIN', 'ORGANIZER'),
    validateBody(createEventSchema),
    asyncHandler(eventController.createEvent),
  );
  router.put(
    '/:id',
    requireRole('ADMIN', 'ORGANIZER'),
    validateBody(updateEventSchema),
    asyncHandler(eventController.updateEvent),
  );
  router.delete('/:id', requireRole('ADMIN', 'ORGANIZER'), asyncHandler(eventController.deleteEvent));
  router.post(
    '/:id/add-seats',
    requireRole('ADMIN', 'ORGANIZER'),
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
