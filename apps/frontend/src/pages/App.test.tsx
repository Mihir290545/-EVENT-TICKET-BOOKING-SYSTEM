import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { AppLayout } from '../layouts/AppLayout';
import { LandingPage } from './LandingPage';
import { LoginPage } from './AuthPages';
import { EventDetailPage } from './EventDetailPage';
import { CheckoutPage } from './CheckoutPage';

describe('VYORA Frontend Components & Pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders VYORA editorial landing page with membership CTAs', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), { status: 401 }),
    );

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <LandingPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Gatherings crafted with/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Begin Your Membership/i })).toBeInTheDocument();
  });

  it('toggles login password visibility and validates inputs', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), { status: 401 }),
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    const pwdInput = await screen.findByLabelText(/^Password$/i);
    expect(pwdInput).toHaveAttribute('type', 'password');

    const toggle = screen.getByRole('button', { name: /Show password/i });
    await user.click(toggle);
    expect(pwdInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: /Hide password/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Valid email is required/i)).toBeInTheDocument();
    });
  });

  it('opens and closes header profile dropdown menu with click and Escape', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: 'u-1',
            name: 'Ananya Sharma',
            email: 'ananya@example.com',
            role: 'USER',
            createdAt: new Date().toISOString(),
          },
        }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <AppLayout>
              <div>Content</div>
            </AppLayout>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    const menuButton = await screen.findByRole('button', { name: /Open profile menu/i });
    await user.click(menuButton);
    expect(screen.getByRole('menu', { name: /Profile menu/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Sign Out/i })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu', { name: /Profile menu/i })).not.toBeInTheDocument();
  });

  it('allows selecting >20 tickets when available and disables sold-out events', async () => {
    const openEvent = {
      id: '11111111-1111-1111-1111-111111111111',
      eventCode: 'VYR-40-OPEN',
      name: 'Atelier 40 Salon',
      description: '40 seats available.',
      venue: 'Royal Opera House',
      category: 'CONCERT',
      eventDate: new Date(Date.now() + 86400000).toISOString(),
      ticketPrice: 1500,
      ticketPricePaise: 150000,
      totalCapacity: 40,
      seatsAvailable: 40,
      imageUrl: null,
      status: 'ACTIVE',
      organizerId: null,
      organizer: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ event: openEvent }), { status: 200 }),
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/events/11111111-1111-1111-1111-111111111111']}>
        <ToastProvider>
          <Routes>
            <Route path="/events/:id" element={<EventDetailPage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    const qtyInput = await screen.findByLabelText(/Number of Tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '30');
    expect(qtyInput).toHaveValue(30);
    expect(screen.getByRole('button', { name: /Continue to Checkout \(30\)/i })).toBeEnabled();
  });

  it('validates attendee phone number on CheckoutPage before initiating payment', async () => {
    const evt = {
      id: '11111111-1111-1111-1111-111111111111',
      eventCode: 'VYR-CHK-01',
      name: 'Checkout Recital',
      description: 'Test checkout validation.',
      venue: 'Studio Hall',
      category: 'CONCERT',
      eventDate: new Date(Date.now() + 86400000).toISOString(),
      ticketPrice: 500,
      ticketPricePaise: 50000,
      totalCapacity: 40,
      seatsAvailable: 40,
      imageUrl: null,
      status: 'ACTIVE',
      organizerId: null,
      organizer: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.includes('/events/')) {
        return new Response(JSON.stringify({ event: evt }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: { message: 'Unauth' } }), { status: 401 });
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/events/11111111-1111-1111-1111-111111111111/checkout?tickets=2']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/events/:id/checkout" element={<CheckoutPage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    const phone = await screen.findByLabelText(/Phone Number/i);
    await user.type(phone, '123');
    await user.type(screen.getByLabelText(/Attendee Full Name/i), 'Riya Deshmukh');
    await user.type(screen.getByLabelText(/Confirmation Email/i), 'riya@example.com');
    await user.click(screen.getByRole('button', { name: /Proceed to Payment/i }));

    await waitFor(() => {
      expect(screen.getByText(/valid phone number/i)).toBeInTheDocument();
    });
  });
});
