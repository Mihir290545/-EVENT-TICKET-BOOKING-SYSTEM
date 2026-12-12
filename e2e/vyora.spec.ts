import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'docs/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe('VYORA Full-Stack Browser QA & Responsive Suite', () => {
  test('customer registration, search, booking, QR pass display, and cancellation', async ({
    page,
  }) => {
    const uniqueEmail = `qa.customer.${Date.now()}@example.com`;

    // 1. Landing Page
    await page.goto('/');
    await expect(page.getByText(/Gatherings crafted with/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-landing-desktop.png'), fullPage: true });

    // 2. Register new customer
    await page.getByRole('link', { name: /Begin Your Membership/i }).click();
    await page.getByLabel('Full Name').fill('Ananya Sharma');
    await page.getByLabel('Email Address').fill(uniqueEmail);
    await page.getByLabel('Password').fill('CustomerPass123');
    await page.getByRole('button', { name: /Create Account/i }).click();

    // 3. Explore & Search Events
    await expect(page).toHaveURL(/\/events/);
    await expect(page.getByRole('heading', { name: /Upcoming Events/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-events-explore.png'), fullPage: true });

    await page.getByLabel('Filter by category').selectOption('CONCERT');
    await expect(page.locator('article', { hasText: 'The Cedar Pavilion' })).toHaveCount(0);
    const concertCard = page.locator('article', { hasText: 'Nocturne in Terracotta' });
    await expect(concertCard).toBeVisible();

    // 4. Event Detail & Booking
    await concertCard.getByRole('link', { name: /Book Tickets/i }).click();
    await expect(page.getByRole('heading', { name: /Nocturne in Terracotta/i })).toBeVisible();
    await page.getByLabel('Number of Tickets').fill('2');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-event-detail.png'), fullPage: true });

    await page.getByRole('button', { name: /Book 2 Tickets/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: /Confirm Booking/i }).click();

    // 5. Booking Success + QR Passes
    await expect(page).toHaveURL(/\/bookings\//);
    await expect(page.getByText(/Reservation Confirmed/i)).toBeVisible();
    await expect(page.getByText(/Digital QR Tickets/i)).toBeVisible();
    await expect(page.locator('img[alt^="QR Pass"]')).toHaveCount(2);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-booking-qr-passes.png'), fullPage: true });

    // 6. My Bookings & Cancellation
    await page.getByRole('link', { name: 'My Bookings', exact: true }).click();
    await expect(page).toHaveURL(/\/my-bookings/);
    await expect(page.getByText(/CONFIRMED/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-my-bookings.png'), fullPage: true });

    await page.getByRole('button', { name: /Cancel Booking/i }).first().click();
    await page.getByRole('button', { name: /Yes, Cancel Booking/i }).click();
    await expect(page.getByText(/CANCELLED/i).first()).toBeVisible();

    // Verify no JWT stored in localStorage
    const localStorageKeys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(localStorageKeys).toHaveLength(0);
  });

  test('negative testing: wrong password 3x triggers 5-minute cooldown in browser', async ({
    page,
  }) => {
    const email = `qa.lockout.${Date.now()}@example.com`;
    await page.goto('/register');
    await page.getByLabel('Full Name').fill('Lockout Browser User');
    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password').fill('ValidPass123');
    await page.getByRole('button', { name: /Create Account/i }).click();
    await expect(page).toHaveURL(/\/events/);

    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    for (let i = 1; i <= 3; i++) {
      await page.getByLabel('Email Address').fill(email);
      await page.getByLabel('Password').fill('WrongPassword999');
      await page.getByRole('button', { name: /^Sign In$/i }).click();
      if (i < 3) {
        await expect(page.getByRole('alert')).toContainText(/Invalid email or password/i);
      } else {
        await expect(page.getByRole('alert')).toContainText(/5 minutes/i);
      }
    }
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-login-cooldown-error.png'), fullPage: true });
  });

  test('admin studio: create event, add seats, and verify QR pass at gate scanner', async ({
    page,
  }) => {
    // Sign in as provisioned admin
    await page.goto('/login');
    await page.getByLabel('Email Address').fill('admin@vyora.example');
    await page.getByLabel('Password').fill('VyoraAdmin#2026!Secure');
    await page.getByRole('button', { name: /^Sign In$/i }).click();

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('heading', { name: /VYORA Admin Studio/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-admin-studio.png'), fullPage: true });

    // Create a new event via UI modal
    const code = `VYR-QA-${String(Date.now()).slice(-4)}`;
    const eventTitle = `Playwright Gala ${code}`;
    await page.getByRole('button', { name: /Create Event/i }).click();
    await page.getByLabel('Event Code').fill(code);
    await page.getByLabel('Event Name').fill(eventTitle);
    await page.getByLabel('Venue').fill('Tata Theatre, Mumbai');
    await page.getByLabel('Description').fill('End-to-end verified concert showcase.');
    await page.getByLabel(/Price/i).fill('1400');
    await page.getByLabel('Capacity').fill('25');
    await page.getByRole('button', { name: /^Create Event$/i }).last().click();

    await expect(page.getByRole('heading', { name: eventTitle })).toBeVisible();

    // Add seats via UI
    const eventRow = page.locator('div.rounded-2xl', { hasText: code }).first();
    await eventRow.getByRole('button', { name: /Add Seats/i }).click();
    await page.getByLabel('Additional Seats').fill('15');
    await page.getByRole('button', { name: /^Add Seats$/i }).last().click();
    await expect(eventRow).toContainText(/40\/40/);

    // Verify customer booking & real admin QR check-in + replay protection
    await page.goto('/events');
    await page.getByRole('searchbox').fill(code);
    const createdCard = page.locator('article', { hasText: code });
    await expect(createdCard).toBeVisible();
    await createdCard.getByRole('link', { name: /Book Tickets/i }).click();
    await page.getByRole('button', { name: /Book 1 Ticket/i }).click();
    await page.getByRole('button', { name: /Confirm Booking/i }).click();
    await expect(page).toHaveURL(/\/bookings\//);
    const ticketCode = (await page.locator('p.font-mono.text-sm').first().innerText()).trim();

    // Navigate to Gate Scanner: verify valid ticket, reject replay, reject invalid
    await page.goto('/admin/scanner');
    await expect(page).toHaveURL(/\/admin\/scanner/);
    await page.getByLabel('Ticket code or QR token').fill(ticketCode);
    await page.getByRole('button', { name: /Verify & Check In/i }).click();
    await expect(page.getByText(new RegExp(`Checked in ${ticketCode}`, 'i'))).toBeVisible();

    // Replay of same ticket must be rejected
    await page.getByRole('button', { name: /Verify & Check In/i }).click();
    await expect(page.getByRole('main').getByText(/already checked in/i)).toBeVisible();

    // Invalid ticket code rejected
    await page.getByLabel('Ticket code or QR token').fill('VYR-FAKE-9999');
    await page.getByRole('button', { name: /Verify & Check In/i }).click();
    await expect(page.getByRole('main').getByText(/Ticket does not exist/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-admin-scanner.png'), fullPage: true });

    // Archive the temporary E2E event from Admin Studio (preserving booking history)
    await page.goto('/admin');
    const createdRow = page.locator('div.rounded-2xl', { hasText: code }).first();
    await createdRow.getByRole('button', { name: /Archive/i }).click();
    await page.getByRole('button', { name: /^Archive Event$/i }).click();
    await expect(page.locator('div.rounded-2xl', { hasText: code })).toHaveCount(0);
  });

  test('responsive layout check across 360px, 375px, 390px, 768px, 1024px, and 1440px', async ({
    page,
  }) => {
    const viewports = [
      { width: 360, height: 800 },
      { width: 375, height: 812 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/');
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasOverflow, `Horizontal overflow detected at ${vp.width}px`).toBe(false);
    }

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await page.getByLabel('Open navigation menu').click();
    await expect(page.getByRole('link', { name: /Explore Events/i }).last()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-mobile-375px.png'), fullPage: true });
  });
});
