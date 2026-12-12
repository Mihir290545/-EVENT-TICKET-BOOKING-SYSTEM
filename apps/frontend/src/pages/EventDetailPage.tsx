import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatRupeesFromPaise } from '@vyora/shared';
import { ArrowLeft, Building2, Calendar, MapPin, ShieldCheck, Ticket, Users } from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiEvent } from '../types/api';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { EventImage } from '../components/ui/EventImage';
import { EmptyState, LoadingState } from '../components/ui/States';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tickets, setTickets] = useState(1);

  const loadEvent = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ event: ApiEvent }>(`/events/${id}`);
      setEvent(res.event);
      setTickets((prev) =>
        res.event.seatsAvailable > 0 ? Math.min(Math.max(1, prev), res.event.seatsAvailable) : 1,
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load this event right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  if (loading) return <LoadingState label="Loading event details..." />;

  if (error || !event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          title="Event Not Found"
          description={
            error ??
            'The event you are looking for may have concluded, been archived, or uses an invalid link.'
          }
          action={
            <Link to="/events" className={buttonClasses({ variant: 'primary' })}>
              Explore Upcoming Events
            </Link>
          }
        />
      </div>
    );
  }

  const isPast = new Date(event.eventDate).getTime() <= Date.now();
  const isSoldOut = event.seatsAvailable <= 0;
  const maxSelectable = Math.max(1, event.seatsAvailable);
  const disabledBooking = isPast || isSoldOut;

  const handleProceedToCheckout = () => {
    if (disabledBooking) return;
    const clamped = Math.max(1, Math.min(event.seatsAvailable, Math.floor(tickets)));
    navigate(`/events/${event.id}/checkout?tickets=${clamped}`);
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
              {event.ticketPricePaise === 0 ? <Badge tone="sage">Complimentary</Badge> : null}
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

            {event.organizer ? (
              <section className="mt-8 rounded-2xl border border-forest/15 bg-ivory-50 p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-terracotta-dark">
                      <Building2 className="h-3.5 w-3.5" /> Event Organizer
                    </p>
                    <h2 className="mt-1.5 font-display text-2xl font-semibold text-forest">
                      {event.organizer.name}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-forest-muted">
                      {event.organizer.description}
                    </p>
                  </div>
                  <Link
                    to={`/organizers/${event.organizer.id}`}
                    className={buttonClasses({ variant: 'outline', size: 'sm', className: 'shrink-0' })}
                  >
                    View Organizer
                  </Link>
                </div>
              </section>
            ) : null}
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="sticky top-24 rounded-3xl border border-forest/15 bg-ivory-50 p-6 shadow-editorial sm:p-8">
            <div className="border-b border-forest/10 pb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta-dark">
                Select Tickets
              </p>
              <p className="mt-2 font-display text-4xl font-semibold text-forest">
                {event.ticketPricePaise === 0
                  ? 'Free Admission'
                  : formatRupeesFromPaise(event.ticketPricePaise)}
                {event.ticketPricePaise > 0 ? (
                  <span className="ml-2 font-sans text-xs font-normal text-forest-muted">
                    per ticket
                  </span>
                ) : null}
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
                  max={maxSelectable}
                  disabled={disabledBooking}
                  value={tickets}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      setTickets(0);
                      return;
                    }
                    const val = Math.floor(Number(raw));
                    if (Number.isFinite(val)) {
                      setTickets(Math.min(maxSelectable, Math.max(0, val)));
                    }
                  }}
                  onBlur={() => {
                    if (tickets < 1) setTickets(1);
                  }}
                  className="w-24 rounded-xl border border-forest/20 bg-ivory px-3 py-2 text-center font-mono text-sm font-semibold text-forest"
                />
                <div className="flex-1 text-right">
                  <p className="text-[11px] uppercase tracking-wider text-forest-muted">
                    Order Subtotal
                  </p>
                  <p className="font-display text-2xl font-semibold text-forest">
                    {event.ticketPricePaise === 0
                      ? '₹0'
                      : formatRupeesFromPaise(event.ticketPricePaise * Math.max(1, tickets))}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-forest-muted">
                You may reserve up to {event.seatsAvailable} available seat(s).
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={disabledBooking}
              onClick={handleProceedToCheckout}
              className="mt-6 w-full"
            >
              <Ticket className="h-4 w-4" />
              {isPast
                ? 'Event Already Started'
                : isSoldOut
                  ? 'Sold Out'
                  : `Continue to Checkout (${Math.max(1, tickets)})`}
            </Button>

            <p className="mt-4 flex items-center gap-2 text-[11px] leading-relaxed text-forest-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-forest" />
              Next: enter attendee details, review your order summary, and complete verification.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
