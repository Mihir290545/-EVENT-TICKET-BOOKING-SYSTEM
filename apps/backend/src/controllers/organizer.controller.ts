import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../errors/AppError.js';
import * as organizerService from '../services/organizer.service.js';

const uuidSchema = z.string().uuid('Invalid organizer ID');

export async function listOrganizers(_req: Request, res: Response): Promise<void> {
  const organizers = await organizerService.listOrganizers();
  res.status(200).json({ organizers });
}

export async function getOrganizer(req: Request, res: Response): Promise<void> {
  const parsed = uuidSchema.safeParse(req.params.id);
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_ID', 'Invalid organizer identifier');
  }
  const organizer = await organizerService.getOrganizerById(parsed.data);
  res.status(200).json({ organizer });
}

export async function createOrganizer(req: Request, res: Response): Promise<void> {
  const organizer = await organizerService.createOrganizer(req.body, req.user!.id, req.ip);
  res.status(201).json({ organizer });
}

export async function updateOrganizer(req: Request, res: Response): Promise<void> {
  const parsed = uuidSchema.safeParse(req.params.id);
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_ID', 'Invalid organizer identifier');
  }
  const organizer = await organizerService.updateOrganizer(
    parsed.data,
    req.body,
    { id: req.user!.id, role: req.user!.role },
    req.ip,
  );
  res.status(200).json({ organizer });
}
