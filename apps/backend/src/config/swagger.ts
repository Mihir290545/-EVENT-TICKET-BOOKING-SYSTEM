export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'VYORA Event Ticket Booking API',
    version: '1.0.0',
    description:
      'RESTful API for the VYORA Event Discovery & Ticket Booking Platform (Incubyte TDD Kata).',
  },
  servers: [{ url: '/api', description: 'API Base Path' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'vyora_access',
      },
    },
  },
  paths: {
    '/health': {
      get: { summary: 'Liveness check', responses: { '200': { description: 'Service alive' } } },
    },
    '/ready': {
      get: {
        summary: 'Readiness check (PostgreSQL & Redis)',
        responses: { '200': { description: 'Ready' }, '503': { description: 'DB unavailable' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Register a new USER account',
        responses: { '201': { description: 'Registered' }, '409': { description: 'Email exists' } },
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
        responses: { '200': { description: 'User profile' } },
      },
    },
    '/events': {
      get: {
        summary: 'List upcoming events (Protected)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Upcoming events list' } },
      },
      post: {
        summary: 'Create event (Admin only)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '201': { description: 'Event created' }, '403': { description: 'Admin only' } },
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
        summary: 'Get event details (Protected)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Event details' } },
      },
      put: {
        summary: 'Update event (Admin only)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        summary: 'Archive/delete event preserving booking history (Admin only)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Archived' } },
      },
    },
    '/events/{id}/add-seats': {
      post: {
        summary: 'Add seats to event (Admin only)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Seats added' } },
      },
    },
    '/events/{id}/book': {
      post: {
        summary: 'Book tickets transactionally (server-side price calculation)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: {
          '201': { description: 'Booking confirmed with QR tickets' },
          '409': { description: 'Insufficient seats' },
        },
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
    '/tickets/verify': {
      post: {
        summary: 'Verify and check-in QR ticket (Admin only)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { '200': { description: 'Checked in' }, '409': { description: 'Used or cancelled' } },
      },
    },
  },
};
