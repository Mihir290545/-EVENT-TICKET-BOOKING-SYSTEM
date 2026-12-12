import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatRupeesFromPaise } from '@vyora/shared';
import { ArrowLeft, Calendar, MapPin, ShieldCheck, Ticket, Users } from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiBooking, ApiEvent } from '../types/api';
import { useToast } from '../context/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EventImage } from '../components/ui/EventImage';
import { Modal } from '../components/ui/Modal';
import { ErrorBanner, LoadingState } from '../components/ui/States';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tickets, setTickets] = useState(1);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const loadEvent = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ event: ApiEvent }>(`/events/${id}`);
      setEvent(res.event);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load event details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  if (loading) return <LoadingState label="Loading event dossier..." />;
  if (error || !event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorBanner message={error ?? 'Event not found.'} />
        <Link to="/events" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-forest">
          <ArrowLeft className="h-4 w-4" /> Back to Explore
        </Link>
      </div>
    );
  }

  const isPast = new Date(event.eventDate).getTime() <= Date.now();
  const isSoldOut = event.seatsAvailable <= 0;
  const maxSelectable = Math.min(20, event.seatsAvailable);
  const disabledBooking = isPast || isSoldOut;

  const handleConfirmBooking = async () => {
    setSubmitting(true);
    setBookingError(null);
    try {
      const res = await apiRequest<{ booking: ApiBooking }>(`/events/${event.id}/book`, {
        method: 'POST',
        body: JSON.stringify({ tickets }),
      });
      setConfirmOpen(false);
      notify(
        'success',
        'Booking confirmed',
        `Reference ${res.booking.bookingReference} · ${tickets} ticket(s) issued.`,
      );
      navigate(`/bookings/${res.booking.id}`, {
        state: { justBooked: true, initialBooking: res.booking },
      });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Booking could not be completed.';
      setBookingError(msg);
      notify('error', 'Booking failed', msg);
      await loadEvent();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/events"
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest-muted hover:text-forest"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Calendar
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-3xl border border-forest/15 shadow-editorial">
            <EventImage
              src={event.imageUrl}
              alt={event.name}
              category={event.category}
              className="h-72 w-full sm:h-96"
            />
          </div>

          <div className="mt-8">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone="forest">{event.category}</Badge>
              <span className="font-mono text-xs text-forest-muted">{event.eventCode}</span>
              {isSoldOut ? <Badge tone="terracotta">Sold Out</Badge> : null}
              {isPast ? <Badge tone="neutral">Already Started</Badge> : null}
            </div>
            <h1 className="mt-4 font-display text-4xl font-semibold text-forest sm:text-5xl">
              {event.name}
            </h1>
            <p className="mt-5 whitespace-pre-line text-base leading-relaxed text-forest-muted">
              {event.description}
            </p>
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-3xl border border-forest/15 bg-ivory-50 p-6 shadow-editorial sm:p-8">
            <div className="border-b border-forest/10 pb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta-dark">
                Reservation Summary
              </p>
              <p className="mt-2 font-display text-4xl font-semibold text-forest">
                {formatRupeesFromPaise(event.ticketPricePaise)}
                <span className="ml-2 font-sans text-xs font-normal text-forest-muted">
                  per ticket
                </span>
              </p>
            </div>

            <div className="mt-5 space-y-3 text-sm text-forest">
              <p className="flex items-center gap-3">
                <Calendar className="h-4 w-4 shrink-0 text-terracotta-dark" />
                <span>
                  {new Date(event.eventDate).toLocaleString('en-IN', {
                    dateStyle: 'full',
                    timeStyle: 'short',
                  })}
                </span>
              </p>
              <p className="flex items-center gap-3">
                <MapPin className="h-4 w-4 shrink-0 text-terracotta-dark" />
                <span>{event.venue}</span>
              </p>
              <p className="flex items-center gap-3">
                <Users className="h-4 w-4 shrink-0 text-terracotta-dark" />
                <span>
                  {event.seatsAvailable} of {event.totalCapacity} seats available
                </span>
              </p>
            </div>

            <div className="mt-6 rounded-2xl bg-sage-light/80 p-4">
              <label
                htmlFor="ticket-quantity"
                className="block text-xs font-semibold uppercase tracking-wider text-forest"
              >
                Number of Tickets
              </label>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="ticket-quantity"
                  type="number"
                  min={1}
                  max={Math.max(1, maxSelectable)}
                  disabled={disabledBooking}
                  value={tickets}
                  onChange={(e) => {
                    const val = Math.floor(Number(e.target.value));
                    if (Number.isFinite(val)) {
                      setTickets(Math.max(1, Math.min(Math.max(1, maxSelectable), val)));
                    }
                  }}
                  className="w-24 rounded-xl border border-forest/20 bg-ivory px-3 py-2 text-center font-mono text-sm font-semibold text-forest"
                />
                <div className="text-right flex-1">
                  <p className="text-[11px] uppercase tracking-wider text-forest-muted">
                    Estimated Total
                  </p>
                  <p className="font-display text-2xl font-semibold text-forest">
                    {formatRupeesFromPaise(event.ticketPricePaise * tickets)}
                  </p>
                </div>
              </div>
            </div>

            {bookingError ? (
              <div className="mt-4">
                <ErrorBanner message={bookingError} />
              </div>
            ) : null}

            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={disabledBooking}
              onClick={() => setConfirmOpen(true)}
              className="mt-6 w-full"
            >
              <Ticket className="h-4 w-4" />
              {isPast
                ? 'Event Already Started'
                : isSoldOut
                  ? 'Sold Out'
                  : `Book ${tickets} Ticket${tickets > 1 ? 's' : ''}`}
            </Button>

            <p className="mt-4 flex items-center gap-2 text-[11px] leading-relaxed text-forest-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-forest" />
              Final price is verified and committed atomically from PostgreSQL on the server.
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm Your Reservation"
        subtitle={event.name}
      >
        <div className="space-y-4 text-sm text-forest">
          <div className="rounded-2xl border border-forest/10 bg-ivory-50 p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-forest-muted">Venue</span>
              <span className="font-medium text-right">{event.venue}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-forest-muted">Tickets</span>
              <span className="font-mono font-semibold">{tickets}</span>
            </div>
            <div className="flex justify-between border-t border-forest/10 pt-2">
              <span className="font-semibold">Server-Verified Total</span>
              <span className="font-display text-xl font-semibold">
                {formatRupeesFromPaise(event.ticketPricePaise * tickets)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Back
            </Button>
            <Button variant="accent" loading={submitting} onClick={handleConfirmBooking}>
              Confirm Booking
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
