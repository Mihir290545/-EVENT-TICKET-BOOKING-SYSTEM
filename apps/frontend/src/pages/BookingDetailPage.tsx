import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { formatRupeesFromPaise } from '@vyora/shared';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CreditCard,
  Mail,
  MapPin,
  Phone,
  Shield,
  User,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiBooking } from '../types/api';
import { useToast } from '../context/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ErrorBanner, LoadingState } from '../components/ui/States';

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { notify } = useToast();
  const state = location.state as { justBooked?: boolean; initialBooking?: ApiBooking } | null;

  const [booking, setBooking] = useState<ApiBooking | null>(state?.initialBooking ?? null);
  const [loading, setLoading] = useState(!state?.initialBooking);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBooking = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ booking: ApiBooking }>(`/bookings/${id}`);
      setBooking(res.booking);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load booking details right now.',
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!state?.initialBooking) {
      void loadBooking();
    }
  }, [loadBooking, state?.initialBooking]);

  const handleCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    try {
      await apiRequest(`/bookings/${booking.id}/cancel`, { method: 'POST' });
      notify('info', 'Booking cancelled', 'Your seats have been returned to the event.');
      await loadBooking();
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

  if (loading) return <LoadingState label="Preparing your digital passes..." />;
  if (error || !booking) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorBanner message={error ?? 'Booking not found.'} />
        <Link to="/my-bookings" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold">
          <ArrowLeft className="h-4 w-4" /> Back to My Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/my-bookings"
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest-muted hover:text-forest"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to My Bookings
      </Link>

      {state?.justBooked ? (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-forest/20 bg-sage-light p-4 text-sm text-forest">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
          <div>
            <p className="font-semibold">Reservation Confirmed</p>
            <p className="mt-0.5 text-xs text-forest-muted">
              Your encrypted QR passes below are ready for mobile scanning at venue entry.
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-6 rounded-3xl border border-forest/15 bg-ivory-50 p-6 shadow-editorial sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-forest/10 pb-6 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={booking.status === 'CONFIRMED' ? 'forest' : 'neutral'}>
                {booking.status}
              </Badge>
              <span className="font-mono text-xs text-forest-muted">
                {booking.bookingReference}
              </span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-semibold text-forest sm:text-4xl">
              {booking.event.name}
            </h1>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-forest-muted">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-terracotta-dark" />
                {new Date(booking.event.eventDate).toLocaleString('en-IN', {
                  dateStyle: 'full',
                  timeStyle: 'short',
                })}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-terracotta-dark" />
                {booking.event.venue}
              </span>
            </div>
          </div>

          <div className="sm:text-right">
            <p className="text-xs uppercase tracking-wider text-forest-muted">Total Paid</p>
            <p className="mt-1 font-display text-3xl font-semibold text-forest">
              {booking.totalPricePaise === 0
                ? 'Complimentary'
                : formatRupeesFromPaise(booking.totalPricePaise)}
            </p>
            <p className="text-xs text-forest-muted">
              {booking.ticketCount} ×{' '}
              {booking.unitPricePaise === 0
                ? 'Free'
                : formatRupeesFromPaise(booking.unitPricePaise)}
            </p>
          </div>
        </div>

        {/* Attendee & Payment Summary */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-forest/10 bg-ivory p-4 text-xs">
            <p className="font-semibold uppercase tracking-wider text-forest-muted">
              Attendee Details
            </p>
            <div className="mt-2.5 space-y-1.5 text-forest">
              <p className="flex items-center gap-2 font-medium">
                <User className="h-3.5 w-3.5 text-terracotta-dark" />
                {booking.attendeeName || 'Registered Member'}
              </p>
              {booking.attendeePhone ? (
                <p className="flex items-center gap-2 text-forest-muted">
                  <Phone className="h-3.5 w-3.5 text-terracotta-dark" />
                  {booking.attendeePhone}
                </p>
              ) : null}
              {booking.attendeeEmail ? (
                <p className="flex items-center gap-2 text-forest-muted">
                  <Mail className="h-3.5 w-3.5 text-terracotta-dark" />
                  {booking.attendeeEmail}
                </p>
              ) : null}
            </div>
          </div>

          <div className="rounded-2xl border border-forest/10 bg-ivory p-4 text-xs">
            <p className="font-semibold uppercase tracking-wider text-forest-muted">
              Payment Summary
            </p>
            {booking.latestPayment ? (
              <div className="mt-2.5 space-y-1.5 text-forest">
                <p className="flex items-center gap-2 font-medium">
                  <CreditCard className="h-3.5 w-3.5 text-terracotta-dark" />
                  {booking.latestPayment.status} ({booking.latestPayment.provider})
                </p>
                <p className="font-mono text-[11px] text-forest-muted">
                  Order: {booking.latestPayment.providerOrderId}
                </p>
                {booking.latestPayment.providerPaymentId ? (
                  <p className="font-mono text-[11px] text-forest-muted">
                    Payment ID: {booking.latestPayment.providerPaymentId}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2.5 text-forest-muted">No payment record associated.</p>
            )}
          </div>
        </div>

        {/* QR Tickets */}
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-semibold text-forest">
              Digital QR Tickets
            </h2>
            <span className="flex items-center gap-1.5 text-xs text-forest-muted">
              <Shield className="h-3.5 w-3.5 text-forest" /> Mobile Lens verification link · Zero
              PII
            </span>
          </div>

          {booking.tickets.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-forest/20 bg-ivory p-6 text-center text-sm text-forest-muted">
              Digital entry passes are issued only after payment verification is completed.
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {booking.tickets.map((ticket, idx) => (
                <div
                  key={ticket.id}
                  className="flex flex-col items-center rounded-2xl border border-forest/15 bg-ivory p-5 text-center"
                >
                  <div className="flex w-full items-center justify-between text-xs">
                    <span className="font-semibold text-forest">Pass #{idx + 1}</span>
                    <Badge
                      tone={
                        ticket.status === 'VALID'
                          ? 'sage'
                          : ticket.status === 'USED'
                            ? 'terracotta'
                            : 'neutral'
                      }
                    >
                      {ticket.status}
                    </Badge>
                  </div>

                  {ticket.qrDataUrl ? (
                    <img
                      src={ticket.qrDataUrl}
                      alt={`QR Pass ${ticket.ticketCode}`}
                      className="mt-4 h-44 w-44 rounded-xl border border-forest/10"
                    />
                  ) : (
                    <div className="mt-4 flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-forest/20 bg-ivory-200/60 px-4 text-xs text-forest-muted">
                      Pass inactive ({ticket.status})
                    </div>
                  )}

                  <p className="mt-3 font-mono text-sm font-semibold tracking-wider text-forest">
                    {ticket.ticketCode}
                  </p>
                  {ticket.verificationUrl ? (
                    <Link
                      to={`/verify-ticket?token=${encodeURIComponent(ticket.qrToken ?? '')}`}
                      className="mt-1 text-[11px] font-medium text-terracotta-dark underline"
                    >
                      Open Mobile Verification Pass
                    </Link>
                  ) : null}
                  {ticket.checkedInAt ? (
                    <p className="mt-1 text-[11px] text-forest-muted">
                      Checked in {new Date(ticket.checkedInAt).toLocaleString('en-IN')}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        {booking.canCancel ? (
          <div className="mt-8 flex justify-end border-t border-forest/10 pt-5">
            <Button variant="danger" loading={cancelling} onClick={handleCancel}>
              Cancel Reservation
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
