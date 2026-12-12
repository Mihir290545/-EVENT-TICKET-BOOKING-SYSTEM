import { z } from 'zod';

export const ROLES = ['USER', 'ORGANIZER', 'ADMIN'] as const;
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

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CANCELLED',
  'FAILED',
  'EXPIRED',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'PENDING',
  'SUCCESSFUL',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
  'REFUNDED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const TICKET_STATUSES = ['VALID', 'USED', 'CANCELLED', 'EXPIRED'] as const;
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

export const organizerSchema = z
  .object({
    name: z.string().trim().min(2, 'Organizer name must be at least 2 characters').max(140),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
      .optional(),
    description: z.string().trim().min(10, 'Organizer description must be at least 10 characters').max(2000),
    contactEmail: z.string().trim().email('Valid contact email is required').max(255).toLowerCase(),
    contactPhone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s()-]{8,20}$/, 'Enter a valid contact phone number')
      .optional()
      .or(z.literal('')),
    website: z
      .string()
      .trim()
      .url('Website must be a valid URL')
      .refine((u) => u.startsWith('https://') || u.startsWith('http://'))
      .optional()
      .or(z.literal('')),
    userEmail: z.string().trim().email().toLowerCase().optional().or(z.literal('')),
  })
  .strict();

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
    organizerId: z.string().uuid('Invalid organizer ID').optional().nullable(),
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

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s()-]{8,18}$/, 'Enter a valid phone number (8 to 15 digits)')
  .refine((val) => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15;
  }, 'Phone number must contain 8 to 15 digits');

export const attendeeInfoSchema = z
  .object({
    attendeeName: z.string().trim().min(2, 'Attendee full name is required').max(120),
    attendeePhone: phoneSchema,
    attendeeEmail: z.string().trim().email('Valid email is required').max(255).toLowerCase().optional(),
  })
  .strict();

/**
 * Ticket quantity schema without an arbitrary 20-ticket cap.
 * Validated dynamically on the backend against event.seatsAvailable and optional MAX_TICKETS_PER_BOOKING policy.
 */
export const bookTicketsSchema = z
  .object({
    tickets: z
      .number()
      .int('Ticket quantity must be a whole number')
      .min(1, 'Minimum ticket quantity is 1')
      .max(100_000, 'Ticket quantity exceeds maximum event limit'),
    attendeeName: z.string().trim().min(2).max(120).optional(),
    attendeePhone: phoneSchema.optional(),
    attendeeEmail: z.string().trim().email().max(255).toLowerCase().optional(),
  })
  .strict();

export const initiateCheckoutSchema = z
  .object({
    eventId: z.string().uuid('Invalid event ID'),
    tickets: z
      .number()
      .int('Ticket quantity must be a whole number')
      .min(1, 'Minimum ticket quantity is 1')
      .max(100_000, 'Ticket quantity exceeds maximum event limit'),
    attendeeName: z.string().trim().min(2, 'Attendee full name is required').max(120),
    attendeePhone: phoneSchema,
    attendeeEmail: z.string().trim().email('Valid attendee email is required').max(255).toLowerCase(),
  })
  .strict();

export const verifyPaymentSchema = z
  .object({
    bookingId: z.string().uuid('Invalid booking ID'),
    orderId: z.string().trim().min(6).max(128),
    paymentId: z.string().trim().min(6).max(128),
    signature: z.string().trim().min(16).max(256),
  })
  .strict();

export const failPaymentSchema = z
  .object({
    bookingId: z.string().uuid('Invalid booking ID'),
    orderId: z.string().trim().min(6).max(128).optional(),
    reason: z.string().trim().max(300).optional(),
    status: z.enum(['FAILED', 'CANCELLED']).default('FAILED'),
  })
  .strict();

export const verifyQrSchema = z
  .object({
    token: z.string().trim().min(8).max(1024).optional(),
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
