import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'docs/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe('VYORA Full-Stack Browser QA & Responsive Suite', () => {
  test('customer registration, password toggle, >20 quantity, attendee checkout, payment failure hold release, payment verification, QR mobile URL, and profile dropdown', async ({
    page,
  }) => {
    const uniqueEmail = `qa.customer.${Date.now()}@example.com`;

    // 1. Landing Page & Security Poster Check
    await page.goto('/');
    await expect(page.getByText(/Gatherings crafted with/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-landing-desktop.png'), fullPage: true });

    await page.getByRole('link', { name: /Trust & Security/i }).click();
    await expect(page.getByRole('heading', { name: /Security & Data Protection/i })).toBeVisible();
    await expect(page.getByText('Argon2id + HttpOnly Cookies')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-security-poster.png'), fullPage: true });

    // 2. Register new customer with password visibility toggle
    await page.goto('/register');
    await page.getByLabel('Full Name').fill('Ananya Sharma');
    await page.getByLabel('Email Address').fill(uniqueEmail);
    await page.getByLabel(/^Password$/i).fill('CustomerPass123');
    await page.getByRole('button', { name: /Show password/i }).click();
    await expect(page.getByLabel(/^Password$/i)).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: /Create Account/i }).click();

    // 3. Explore & Search Events (verify no PostgreSQL infra leak)
    await expect(page).toHaveURL(/\/events/);
    await expect(page.getByRole('heading', { name: /Upcoming Events/i })).toBeVisible();
    const exploreBodyText = await page.locator('main').innerText();
    expect(exploreBodyText.toLowerCase()).not.toContain('postgresql');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-events-explore.png'), fullPage: true });

    // Verify invalid event ID renders dedicated Event Not Found page
    await page.goto('/events/00000000-0000-0000-0000-000000000000');
    await expect(page.getByRole('heading', { name: /Event Not Found/i })).toBeVisible();

    // Navigate back to Explore and click card title for Botanical Letterpress (40 seats)
    await page.goto('/events');
    const workshopCard = page.locator('article', { hasText: 'Botanical Letterpress' });
    await expect(workshopCard).toBeVisible();
    await workshopCard.getByRole('heading', { name: /Botanical Letterpress/i }).click();

    // 4. Event Detail: verify Organizer link & >20 ticket quantity (25 tickets)
    await expect(page.getByRole('heading', { name: /Botanical Letterpress/i })).toBeVisible();
    await expect(page.getByText(/40 of 40 seats available/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /View Organizer/i })).toBeVisible();
    await page.getByLabel('Number of Tickets').fill('25');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-event-detail.png'), fullPage: true });

    await page.getByRole('button', { name: /Continue to Checkout \(25\)/i }).click();
    await expect(page).toHaveURL(/\/checkout\?tickets=25/);

    // Refresh checkout URL and confirm quantity & event preserved
    await page.reload();
    await expect(page.getByLabel(/Ticket Quantity/i)).toHaveValue('25');

    // 5. Attendee Details + Payment Failure (releases hold) + Payment Success
    await page.getByLabel(/Attendee Full Name/i).fill('Ananya Sharma');
    await page.getByLabel(/Phone Number/i).fill('+91 9876543210');
    await page.getByLabel(/Confirmation Email/i).fill(uniqueEmail);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-checkout-attendee.png'), fullPage: true });

    await page.getByRole('button', { name: /Proceed to Payment/i }).click();
    await expect(page.getByRole('heading', { name: /Authorize Payment/i })).toBeVisible();

    // Simulate payment failure -> releases held seats
    await page.getByRole('button', { name: /Simulate Payment Failure/i }).click();
    await expect(page.getByRole('alert')).toContainText(/Payment failed in test mode/i);

    // Retry payment and authorize success
    await page.getByRole('button', { name: /Proceed to Payment/i }).click();
    await page.getByRole('button', { name: /Authorize Test Payment/i }).click();

    // 6. Booking Confirmation + Attendee Details + Mobile QR Pass URL
    await expect(page).toHaveURL(/\/bookings\//);
    await expect(page.getByText(/Reservation Confirmed/i)).toBeVisible();
    await expect(page.getByText('Ananya Sharma').first()).toBeVisible();
    await expect(page.getByText('+91 9876543210')).toBeVisible();
    await expect(page.locator('img[alt^="QR Pass"]')).toHaveCount(25);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-booking-qr-passes.png'), fullPage: true });

    // Open Mobile Verification Pass URL directly (simulating Google Lens scan)
    await page.getByRole('link', { name: /Open Mobile Verification Pass/i }).first().click();
    await expect(page).toHaveURL(/\/verify-ticket\?token=/);
    await expect(page.getByText(/Authentic active pass ready for venue entry/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12-mobile-qr-verify.png'), fullPage: true });

    // 7. Profile Dropdown -> My Bookings -> Cancel Reservation
    await page.getByRole('button', { name: /Open profile menu/i }).click();
    await expect(page.getByRole('menu', { name: /Profile menu/i })).toBeVisible();
    await page.getByRole('menuitem', { name: /My Bookings/i }).click();

    await expect(page).toHaveURL(/\/my-bookings/);
    await expect(page.getByText(/CONFIRMED/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-my-bookings.png'), fullPage: true });

    await page.getByRole('button', { name: /Cancel Booking/i }).first().click();
    await page.getByRole('button', { name: /Yes, Cancel Booking/i }).click();
    await expect(page.getByText(/CANCELLED/i).first()).toBeVisible();

    // Verify zero JWTs stored in localStorage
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
    await page.getByLabel(/^Password$/i).fill('ValidPass123');
    await page.getByRole('button', { name: /Create Account/i }).click();
    await expect(page).toHaveURL(/\/events/);

    await page.getByRole('button', { name: /Open profile menu/i }).click();
    await page.getByRole('menuitem', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    for (let i = 1; i <= 3; i++) {
      await page.getByLabel('Email Address').fill(email);
      await page.getByLabel(/^Password$/i).fill('WrongPassword999');
      await page.getByRole('button', { name: /^Sign In$/i }).click();
      if (i < 3) {
        await expect(page.getByRole('alert')).toContainText(/Invalid email or password/i);
      } else {
        await expect(page.getByRole('alert')).toContainText(/5 minutes/i);
      }
    }
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-login-cooldown-error.png'), fullPage: true });
  });

  test('admin studio: verify 40-seat creation shows 40/40, organizer tab, free event booking, QR check-in, and cleanup', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email Address').fill('admin@vyora.example');
    await page.getByLabel(/^Password$/i).fill('VyoraAdmin#2026!Secure');
    await page.getByRole('button', { name: /^Sign In$/i }).click();

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('heading', { name: /VYORA Admin Studio/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-admin-studio.png'), fullPage: true });

    // Create a 40-seat Free event via UI modal -> must start with 40/40 available
    const code = `VYR-QA-${String(Date.now()).slice(-4)}`;
    const eventTitle = `Playwright Free Gala ${code}`;
    await page.getByRole('button', { name: /Create Event/i }).click();
    await page.getByLabel('Event Code').fill(code);
    await page.getByLabel('Event Name').fill(eventTitle);
    await page.getByLabel('Venue').fill('Tata Theatre, Mumbai');
    await page.getByLabel('Description').fill('End-to-end verified 40-seat event.');
    await page.getByLabel(/Price/i).fill('0');
    await page.getByLabel('Capacity').fill('40');
    await page.getByRole('button', { name: /^Create Event$/i }).last().click();

    await expect(page.getByRole('heading', { name: eventTitle })).toBeVisible();
    const eventRow = page.locator('div.rounded-2xl', { hasText: code }).first();
    await expect(eventRow).toContainText(/40\/40/);

    // Book 1 free ticket via checkout -> confirms without payment step
    await page.goto('/events');
    await page.getByRole('searchbox').fill(code);
    const createdCard = page.locator('article', { hasText: code });
    await expect(createdCard).toBeVisible();
    await createdCard.getByRole('link', { name: /Book Tickets/i }).click();
    await expect(page.getByText(/40 of 40 seats available/i)).toBeVisible();
    await page.getByRole('button', { name: /Continue to Checkout/i }).click();

    await page.getByLabel(/Attendee Full Name/i).fill('Admin Tester');
    await page.getByLabel(/Phone Number/i).fill('+91 9000011111');
    await page.getByRole('button', { name: /Confirm 1 Free Ticket/i }).click();

    await expect(page).toHaveURL(/\/bookings\//);
    const ticketCode = (await page.locator('p.font-mono.text-sm').first().innerText()).trim();

    // Gate Scanner check-in + replay protection
    await page.goto('/admin/scanner');
    await page.getByLabel('Ticket code or QR token').fill(ticketCode);
    await page.getByRole('button', { name: /Verify & Check In/i }).click();
    await expect(page.getByText(new RegExp(`Checked in ${ticketCode}`, 'i')).first()).toBeVisible();

    await page.getByRole('button', { name: /Verify & Check In/i }).click();
    await expect(page.getByRole('main').getByText(/already checked in/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-admin-scanner.png'), fullPage: true });

    // Archive temporary E2E event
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
      const hasHomeOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasHomeOverflow, `Horizontal overflow detected on / at ${vp.width}px`).toBe(false);

      await page.goto('/security');
      await expect(page.getByText('Argon2id + HttpOnly Cookies')).toBeVisible();
      const securityCheck = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const cards = Array.from(document.querySelectorAll('[data-testid="security-poster-card"]'));
        const violations: string[] = [];
        for (const card of cards) {
          const cardRect = card.getBoundingClientRect();
          const children = card.querySelectorAll('h3, p, li');
          for (const el of children) {
            const r = el.getBoundingClientRect();
            if (r.right > cardRect.right + 1 || r.left < cardRect.left - 1) {
              violations.push(`${el.textContent?.trim()} exceeds card (${r.right} > ${cardRect.right})`);
            }
          }
        }
        return { overflow, violations, cardCount: cards.length };
      });
      expect(securityCheck.cardCount).toBe(3);
      expect(securityCheck.overflow, `Horizontal overflow on /security at ${vp.width}px`).toBe(false);
      expect(
        securityCheck.violations,
        `Card text overflow on /security at ${vp.width}px: ${securityCheck.violations.join('; ')}`,
      ).toHaveLength(0);
    }

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/security');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '13-security-poster-375px.png'), fullPage: true });

    await page.goto('/');
    await page.getByLabel('Open navigation menu').click();
    await expect(page.getByRole('link', { name: /Explore Events/i }).last()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-mobile-375px.png'), fullPage: true });
  });
});
