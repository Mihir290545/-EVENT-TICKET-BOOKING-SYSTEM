import type {
  BookingStatus,
  EventCategory,
  EventStatus,
  PaymentStatus,
  Role,
  TicketStatus,
} from '@vyora/shared';

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  security?: {
    failedAttempts: number;
    lockedUntil: string | null;
  };
}

export interface ApiOrganizerSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  contactEmail: string;
  website: string | null;
}

export interface ApiOrganizerDetail extends ApiOrganizerSummary {
  contactPhone: string | null;
  userId: string | null;
  activeEventCount?: number;
  createdAt: string;
  events?: Array<{
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category: EventCategory;
    eventDate: string;
    ticketPrice: number;
    ticketPricePaise: number;
    seatsAvailable: number;
    totalCapacity: number;
    imageUrl: string | null;
  }>;
}

export interface ApiEvent {
  id: string;
  eventCode: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  ticketPrice: number;
  ticketPricePaise: number;
  totalCapacity: number;
  seatsAvailable: number;
  imageUrl: string | null;
  status: EventStatus;
  organizerId: string | null;
  organizer: ApiOrganizerSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiTicket {
  id: string;
  ticketCode: string;
  status: TicketStatus;
  checkedInAt: string | null;
  qrToken?: string;
  verificationUrl?: string;
  qrDataUrl?: string;
}

export interface ApiPaymentSummary {
  id: string;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  amountPaise: number;
  status: PaymentStatus;
  paidAt: string | null;
}

export interface ApiPaymentOrder {
  orderId: string;
  provider: 'RAZORPAY' | 'TEST_MODE';
  keyId: string | null;
  amountPaise: number;
  currency: string;
  holdExpiresAt: string | null;
}

export interface ApiBooking {
  id: string;
  bookingReference: string;
  eventId: string;
  attendeeName: string;
  attendeePhone: string;
  attendeeEmail: string;
  ticketCount: number;
  unitPricePaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  holdExpiresAt: string | null;
  bookedAt: string;
  cancelledAt: string | null;
  canCancel: boolean;
  latestPayment: ApiPaymentSummary | null;
  event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category?: EventCategory;
    eventDate: string;
    status?: EventStatus;
    imageUrl?: string | null;
    organizer?: { id: string; name: string; slug: string } | null;
  };
  tickets: ApiTicket[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
