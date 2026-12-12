import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { LandingPage } from './LandingPage';
import { LoginPage } from './AuthPages';
import { EventDetailPage } from './EventDetailPage';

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

  it('validates login form inputs before submitting', async () => {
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

    const submit = await screen.findByRole('button', { name: /^Sign In$/i });
    await user.click(submit);

    await waitFor(() => {
      expect(screen.getByText(/Valid email is required/i)).toBeInTheDocument();
    });
  });

  it('disables booking button when an event is sold out', async () => {
    const soldOutEvent = {
      id: '11111111-1111-1111-1111-111111111111',
      eventCode: 'VYR-FULL-01',
      name: 'Sold Out Recital',
      description: 'An evening already at capacity.',
      venue: 'Royal Opera House',
      category: 'CONCERT',
      eventDate: new Date(Date.now() + 86400000).toISOString(),
      ticketPrice: 1500,
      ticketPricePaise: 150000,
      totalCapacity: 50,
      seatsAvailable: 0,
      imageUrl: null,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ event: soldOutEvent }), { status: 200 }),
    );

    render(
      <MemoryRouter initialEntries={['/events/11111111-1111-1111-1111-111111111111']}>
        <ToastProvider>
          <Routes>
            <Route path="/events/:id" element={<EventDetailPage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    const btn = await screen.findByRole('button', { name: /Sold Out/i });
    expect(btn).toBeDisabled();
  });
});
