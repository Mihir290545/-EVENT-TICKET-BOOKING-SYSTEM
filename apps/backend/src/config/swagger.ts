export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'VYORA Event Ticket Booking API',
    version: '2.0.0',
    description:
      'RESTful API for VYORA — Event Discovery, Organizer Management, Razorpay Checkout & Verification, and QR Ticket Check-In.',
  },
  servers: [
    { url: '/api', description: 'Current Server (/api)' },
    { url: 'https://vyora-backend-lpt6.onrender.com/api', description: 'Production API (Render)' },
    { url: 'http://localhost:4000/api', description: 'Local Development API' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'vyora_access' },
      csrfToken: { type: 'apiKey', in: 'header', name: 'X-CSRF-Token' },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string', example: 'Invalid request payload' },
            },
          },
        },
      },
      CheckoutRequest: {
        type: 'object',
        required: ['eventId', 'tickets', 'attendeeName', 'attendeePhone', 'attendeeEmail'],
        properties: {
          eventId: { type: 'string', format: 'uuid' },
          tickets: { type: 'integer', minimum: 1 },
          attendeeName: { type: 'string' },
          attendeePhone: { type: 'string', example: '+91 9876543210' },
          attendeeEmail: { type: 'string', format: 'email' },
        },
      },
      VerifyPaymentRequest: {
        type: 'object',
        required: ['bookingId', 'orderId', 'paymentId', 'signature'],
        properties: {
          bookingId: { type: 'string', format: 'uuid' },
          orderId: { type: 'string' },
          paymentId: { type: 'string' },
          signature: { type: 'string' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: { summary: 'Liveness check', responses: { '200': { description: 'Service alive' } } },
    },
    '/ready': {
      get: {
        summary: 'Readiness check',
        responses: {
          '200': { description: 'Service ready' },
          '503': { description: 'Service unavailable' },
        },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Register a new USER account',
        responses: {
          '201': { description: 'Registered' },
          '400': { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          '409': { description: 'Email already exists' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Login (3 consecutive failures trigger 5-min cooldown)',
        responses: {
          '200': { description: 'Authenticated' },
          '401': { description: 'Invalid credentials' },
          '429': { description: 'Login cooldown active' },
        },
      },
    },
    '/auth/logout': {
      post: { summary: 'Revoke refresh session and clear cookies', responses: { '200': { description: 'Signed out' } } },
    },
    '/auth/me': {
      get: {
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'User profile' }, '401': { description: 'Unauthorized' } },
      },
    },
    '/organizers': {
      get: { summary: 'List public event organizers', responses: { '200': { description: 'Organizers list' } } },
      post: {
        summary: 'Create organizer profile (Admin only)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '201': { description: 'Organizer created' }, '403': { description: 'Forbidden' } },
      },
    },
    '/organizers/{id}': {
      get: { summary: 'Get organizer profile and upcoming events', responses: { '200': { description: 'Organizer detail' }, '404': { description: 'Not found' } } },
      put: {
        summary: 'Update organizer profile (Admin or owning Organizer)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Updated' }, '403': { description: 'Forbidden' } },
      },
    },
    '/events': {
      get: {
        summary: 'List upcoming events (Protected)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Upcoming events list' }, '401': { description: 'Unauthorized' } },
      },
      post: {
        summary: 'Create event (Admin or Organizer)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '201': { description: 'Event created' }, '403': { description: 'Forbidden' }, '409': { description: 'Duplicate code' } },
      },
    },
    '/events/search': {
      get: {
        summary: 'Search & filter upcoming events (Protected)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Matching events' } },
      },
    },
    '/events/{id}': {
      get: {
        summary: 'Get event details with organizer info (Protected)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Event details' }, '404': { description: 'Not found' } },
      },
      put: {
        summary: 'Update event (Admin or owning Organizer)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Updated' }, '403': { description: 'Forbidden' } },
      },
      delete: {
        summary: 'Archive event preserving booking history (Admin or owning Organizer)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Archived' } },
      },
    },
    '/events/{id}/add-seats': {
      post: {
        summary: 'Add seats to event (Admin or owning Organizer)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Seats added' } },
      },
    },
    '/events/{id}/book': {
      post: {
        summary: 'Book tickets (free confirms immediately; paid initiates seat hold)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '201': { description: 'Booked or payment initiated' }, '409': { description: 'Insufficient seats' } },
      },
    },
    '/bookings/initiate': {
      post: {
        summary: 'Initiate checkout with attendee info, seat hold, and payment order',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CheckoutRequest' } } } },
        responses: { '201': { description: 'Checkout initiated' }, '409': { description: 'Insufficient seats' } },
      },
    },
    '/bookings/me': {
      get: {
        summary: 'View logged-in user bookings',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'User bookings' } },
      },
    },
    '/bookings/{id}/cancel': {
      post: {
        summary: 'Cancel own booking and restore seats once',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Cancelled' }, '409': { description: 'Already cancelled' } },
      },
    },
    '/payments/verify': {
      post: {
        summary: 'Verify payment HMAC signature and issue confirmed QR tickets',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/VerifyPaymentRequest' } } } },
        responses: { '200': { description: 'Payment verified and tickets issued' }, '400': { description: 'Invalid signature' } },
      },
    },
    '/payments/fail': {
      post: {
        summary: 'Record failed or cancelled checkout and release held seats',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Hold released' } },
      },
    },
    '/payments/webhook': {
      post: {
        summary: 'Razorpay signed webhook endpoint (idempotent)',
        responses: { '200': { description: 'Webhook processed' }, '400': { description: 'Invalid signature' } },
      },
    },
    '/payments/me': {
      get: {
        summary: 'View authenticated user payment history',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Payment records' } },
      },
    },
    '/tickets/lookup': {
      get: {
        summary: 'Inspect opaque QR pass status (zero PII, mobile camera compatible)',
        responses: { '200': { description: 'Ticket status' }, '400': { description: 'Invalid signature' } },
      },
    },
    '/tickets/verify': {
      post: {
        summary: 'Verify and check-in QR ticket (Admin or owning Organizer)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Checked in' }, '409': { description: 'Used, cancelled, or expired' } },
      },
    },
  },
};
