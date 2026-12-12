import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { hashPassword } from '../../src/utils/password.js';
import { signAccessToken } from '../../src/utils/tokens.js';
import { createTestAdmin, createTestUser, resetTestDb } from '../helpers/dbHelper.js';
import { setupTestEnv } from '../helpers/testEnv.js';

let app: ReturnType<typeof createApp>;

beforeAll(() => {
  setupTestEnv();
  app = createApp();
});

beforeEach(async () => {
  await resetTestDb();
});

describe('Event Organizer Management & Ownership RBAC (/api/organizers)', () => {
  it('allows ADMIN to create organizers, assign them to events, and restricts organizer edits to owned events', async () => {
    const admin = await createTestAdmin();
    const customer = await createTestUser(app, 'cust@example.com');

    // Create two ORGANIZER accounts
    const org1User = await prisma.user.create({
      data: {
        name: 'Org One Lead',
        email: 'org1@example.com',
        passwordHash: await hashPassword('OrganizerPass123'),
        role: 'ORGANIZER',
      },
    });
    const org2User = await prisma.user.create({
      data: {
        name: 'Org Two Lead',
        email: 'org2@example.com',
        passwordHash: await hashPassword('OrganizerPass123'),
        role: 'ORGANIZER',
      },
    });
    const org1Token = signAccessToken({ sub: org1User.id, role: 'ORGANIZER' });
    const org2Token = signAccessToken({ sub: org2User.id, role: 'ORGANIZER' });

    // Customer cannot create organizer
    const custCreate = await request(app)
      .post('/api/organizers')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        name: 'Unauthorized Collective',
        description: 'Should be blocked.',
        contactEmail: 'nope@example.com',
      });
    expect(custCreate.status).toBe(403);

    // Admin creates Organizer 1 & Organizer 2
    const org1Res = await request(app)
      .post('/api/organizers')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Atelier NCPA',
        description: 'Curated chamber music and performing arts collective.',
        contactEmail: 'hello@atelierncpa.example',
        userEmail: 'org1@example.com',
      });
    expect(org1Res.status).toBe(201);
    const org1Id = org1Res.body.organizer.id as string;

    const org2Res = await request(app)
      .post('/api/organizers')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Deccan Forum',
        description: 'Architecture and design conference group.',
        contactEmail: 'hello@deccan.example',
        userEmail: 'org2@example.com',
      });
    expect(org2Res.status).toBe(201);
    const org2Id = org2Res.body.organizer.id as string;

    // Organizer 1 creates an event assigned to themselves
    const evtRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org1Token}`)
      .send({
        eventCode: 'VYR-ORG-01',
        name: 'Strings by Atelier',
        description: 'Chamber music evening.',
        venue: 'Atelier Hall',
        category: 'CONCERT',
        eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 900,
        totalCapacity: 40,
      });
    expect(evtRes.status).toBe(201);
    expect(evtRes.body.event.organizer.id).toBe(org1Id);
    const evtId = evtRes.body.event.id as string;

    // Organizer 2 CANNOT edit or add seats to Organizer 1's event
    const org2Edit = await request(app)
      .put(`/api/events/${evtId}`)
      .set('Authorization', `Bearer ${org2Token}`)
      .send({ name: 'Hijacked Event' });
    expect(org2Edit.status).toBe(403);

    // Organizer 1 CAN edit their own event
    const org1Edit = await request(app)
      .put(`/api/events/${evtId}`)
      .set('Authorization', `Bearer ${org1Token}`)
      .send({ name: 'Strings by Atelier — Encore' });
    expect(org1Edit.status).toBe(200);
    expect(org1Edit.body.event.name).toBe('Strings by Atelier — Encore');

    // Admin can reassign event organizer
    const reassign = await request(app)
      .put(`/api/events/${evtId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ organizerId: org2Id });
    expect(reassign.status).toBe(200);
    expect(reassign.body.event.organizer.id).toBe(org2Id);
  });
});
