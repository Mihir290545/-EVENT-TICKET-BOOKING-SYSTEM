import { z } from 'zod';

export const ROLES = ['USER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const EVENT_CATEGORIES = [
  'CONCERT',
  'CONFERENCE',
  'SPORTS',
  'THEATRE',
  'WORKSHOP',
  'FESTIVAL',
  'OTHER',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const EVENT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const BOOKING_STATUSES = ['CONFIRMED', 'CANCELLED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const TICKET_STATUSES = ['VALID', 'USED', 'CANCELLED'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    email: z.string().trim().email('Valid email is required').max(255).toLowerCase(),
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email('Valid email is required').max(255).toLowerCase(),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email('Valid email is required').max(255).toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    password: passwordSchema,
  })
  .strict();

export const eventCodeSchema = z
  .string()
  .trim()
  .min(3, 'Event code must be at least 3 characters')
  .max(64, 'Event code must not exceed 64 characters')
  .regex(/^[A-Za-z0-9_-]+$/, 'Event code may only contain letters, numbers, hyphens, and underscores')
  .transform((v) => v.toUpperCase());

export const createEventSchema = z
  .object({
    eventCode: eventCodeSchema,
    name: z.string().trim().min(3, 'Event name must be at least 3 characters').max(180),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(4000),
    venue: z.string().trim().min(2, 'Venue is required').max(200),
    category: z.enum(EVENT_CATEGORIES),
    eventDate: z.string().datetime({ message: 'Valid ISO 8601 date and time is required' }),
    ticketPrice: z.number().finite().min(0, 'Ticket price cannot be negative').max(1_000_000),
    totalCapacity: z
      .number()
      .int('Capacity must be a whole number')
      .min(1, 'Capacity must be at least 1')
      .max(100_000),
    imageUrl: z
      .string()
      .trim()
      .url('Image URL must be a valid HTTP/HTTPS URL')
      .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
        message: 'Image URL must use http or https',
      })
      .optional()
      .or(z.literal('')),
  })
  .strict();

export const updateEventSchema = createEventSchema.partial().strict();

export const addSeatsSchema = z
  .object({
    seats: z
      .number()
      .int('Seats must be a whole number')
      .min(1, 'Must add at least 1 seat')
      .max(50_000, 'Cannot add more than 50,000 seats at once'),
  })
  .strict();

export const bookTicketsSchema = z
  .object({
    tickets: z
      .number()
      .int('Ticket quantity must be a whole number')
      .min(1, 'Minimum ticket quantity is 1')
      .max(20, 'Maximum 20 tickets per booking'),
  })
  .strict();

export const verifyQrSchema = z
  .object({
    token: z.string().trim().min(8).max(512).optional(),
    ticketCode: z.string().trim().min(4).max(64).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.token || data.ticketCode), {
    message: 'Either QR token or ticketCode is required',
  });

export function formatRupeesFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}
