import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatRupeesFromPaise } from '@vyora/shared';
import { Calendar, MapPin, QrCode, User, XCircle } from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiBooking } from '../types/api';
import { useToast } from '../context/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/States';

export function MyBookingsPage() {
  const { notify } = useToast();
  const [bookings, setBookings] = useState<ApiBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ApiBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ bookings: ApiBooking[] }>('/bookings/me');
      setBookings(res.bookings);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load your bookings right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/bookings/${cancelTarget.id}/cancel`, { method: 'POST' });
      notify(
        'info',
        'Booking cancelled',
        `Seats for ${cancelTarget.event.name} have been restored.`,
      );
      setCancelTarget(null);
      await loadBookings();
    } catch (err) {
      notify(
        'error',
        'Cancellation failed',
        err instanceof ApiClientError ? err.message : 'Unable to cancel booking.',
      );
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="border-b border-forest/15 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
          Ticket Ledger
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-forest sm:text-5xl">
          My Bookings
        </h1>
      </div>

      {error ? (
        <div className="mt-6">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Fetching your reservations..." />
      ) : bookings.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No bookings yet"
            description="Browse the upcoming event calendar to reserve your first experience."
            action={
              <Link to="/events" className={buttonClasses({ variant: 'primary' })}>
                Explore Upcoming Events
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-8 space-y-5">
          {bookings.map((booking) => (
            <article
              key={booking.id}
              className="rounded-2xl border border-forest/15 bg-ivory-50 p-6 shadow-card"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Badge
                      tone={
                        booking.status === 'CONFIRMED'
                          ? 'forest'
                          : booking.status === 'PENDING_PAYMENT'
                            ? 'terracotta'
                            : 'neutral'
                      }
                    >
                      {booking.status}
                    </Badge>
                    <span className="font-mono text-xs text-forest-muted">
                      {booking.bookingReference}
                    </span>
                  </div>

                  <h2 className="mt-3 font-display text-2xl font-semibold text-forest">
                    {booking.event.name}
                  </h2>

                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-forest-muted">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-terracotta-dark" />
                      {new Date(booking.event.eventDate).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-terracotta-dark" />
                      {booking.event.venue}
                    </span>
                    {booking.attendeeName ? (
                      <span className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-terracotta-dark" />
                        {booking.attendeeName}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="sm:text-right">
                  <p className="text-xs text-forest-muted">
                    {booking.ticketCount} ticket{booking.ticketCount > 1 ? 's' : ''} ·{' '}
                    {booking.unitPricePaise === 0
                      ? 'Free'
                      : `${formatRupeesFromPaise(booking.unitPricePaise)} each`}
                  </p>
                  <p className="mt-1 font-display text-3xl font-semibold text-forest">
                    {booking.totalPricePaise === 0
                      ? 'Complimentary'
                      : formatRupeesFromPaise(booking.totalPricePaise)}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-forest/10 pt-4">
                <p className="text-xs text-forest-muted">
                  Booked {new Date(booking.bookedAt).toLocaleDateString('en-IN')}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Link
                    to={`/bookings/${booking.id}`}
                    className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    <QrCode className="h-3.5 w-3.5" /> View Passes &amp; Details
                  </Link>
                  {booking.canCancel ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCancelTarget(booking)}
                    >
                      <XCircle className="h-3.5 w-3.5 text-terracotta-dark" /> Cancel Booking
                    </Button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => !cancelling && setCancelTarget(null)}
        title="Cancel Booking?"
        subtitle={cancelTarget?.event.name}
      >
        <p className="text-sm leading-relaxed text-forest-muted">
          Cancelling reservation{' '}
          <span className="font-mono font-semibold text-forest">
            {cancelTarget?.bookingReference}
          </span>{' '}
          will invalidate its QR passes and immediately release {cancelTarget?.ticketCount}{' '}
          seat(s) back to the event. This action cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" disabled={cancelling} onClick={() => setCancelTarget(null)}>
            Keep Booking
          </Button>
          <Button variant="danger" loading={cancelling} onClick={handleConfirmCancel}>
            Yes, Cancel Booking
          </Button>
        </div>
      </Modal>
    </div>
  );
}
