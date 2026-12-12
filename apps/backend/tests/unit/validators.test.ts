import { describe, expect, it } from 'vitest';
import {
  addSeatsSchema,
  bookTicketsSchema,
  createEventSchema,
  registerSchema,
} from '@vyora/shared';

describe('Shared Zod Validation Schemas', () => {
  it('rejects weak passwords during registration', () => {
    const res = registerSchema.safeParse({
      name: 'Aarav Mehta',
      email: 'aarav@example.com',
      password: 'password',
    });
    expect(res.success).toBe(false);
  });

  it('rejects extra fields (mass assignment / role injection) on registration', () => {
    const res = registerSchema.safeParse({
      name: 'Aarav Mehta',
      email: 'aarav@example.com',
      password: 'Password123',
      role: 'ADMIN',
    });
    expect(res.success).toBe(false);
  });

  it('normalizes email to lowercase and eventCode to uppercase', () => {
    const reg = registerSchema.parse({
      name: 'Aarav Mehta',
      email: '  AARAV@Example.COM ',
      password: 'Password123',
    });
    expect(reg.email).toBe('aarav@example.com');

    const evt = createEventSchema.parse({
      eventCode: 'vyr-symphony-01',
      name: 'Moonlight Chamber Concert',
      description: 'An intimate evening of acoustic chamber strings.',
      venue: 'NCPA Tata Theatre, Mumbai',
      category: 'CONCERT',
      eventDate: '2027-03-20T19:00:00.000Z',
      ticketPrice: 1500,
      totalCapacity: 250,
    });
    expect(evt.eventCode).toBe('VYR-SYMPHONY-01');
  });

  it('rejects negative prices, zero capacity, and invalid seat additions', () => {
    const badEvent = createEventSchema.safeParse({
      eventCode: 'BAD-01',
      name: 'Invalid Price Event',
      description: 'Testing negative price rejection.',
      venue: 'Test Venue',
      category: 'CONCERT',
      eventDate: '2027-03-20T19:00:00.000Z',
      ticketPrice: -50,
      totalCapacity: 0,
    });
    expect(badEvent.success).toBe(false);

    expect(addSeatsSchema.safeParse({ seats: 0 }).success).toBe(false);
    expect(addSeatsSchema.safeParse({ seats: 1.5 }).success).toBe(false);
  });

  it('rejects price-tampered fields and non-integer ticket counts in booking payload', () => {
    expect(
      bookTicketsSchema.safeParse({
        tickets: 2,
        ticketPrice: 1,
        totalPrice: 2,
      }).success,
    ).toBe(false);

    expect(bookTicketsSchema.safeParse({ tickets: 0 }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({ tickets: 2.5 }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({ tickets: 2 }).success).toBe(true);
  });
});
