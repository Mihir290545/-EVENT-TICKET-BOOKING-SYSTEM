import type {
  BookingStatus,
  EventCategory,
  EventStatus,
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
  createdAt: string;
  updatedAt: string;
}

export interface ApiTicket {
  id: string;
  ticketCode: string;
  status: TicketStatus;
  checkedInAt: string | null;
  qrToken?: string;
  qrDataUrl?: string;
}

export interface ApiBooking {
  id: string;
  bookingReference: string;
  eventId: string;
  ticketCount: number;
  unitPricePaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  canCancel: boolean;
  event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category?: EventCategory;
    eventDate: string;
    status?: EventStatus;
    imageUrl?: string | null;
  };
  tickets: ApiTicket[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
