import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { attendeeInfoSchema, formatRupeesFromPaise } from '@vyora/shared';
import type { z } from 'zod';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiBooking, ApiEvent, ApiPaymentOrder } from '../types/api';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/States';

type AttendeeValues = z.infer<typeof attendeeInfoSchema>;

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as RazorpayWindow).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify } = useToast();

  const initialTickets = Math.max(1, Math.floor(Number(searchParams.get('tickets') ?? 1)) || 1);

  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [tickets, setTickets] = useState(initialTickets);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [pendingOrder, setPendingOrder] = useState<{
    booking: ApiBooking;
    paymentOrder: ApiPaymentOrder;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AttendeeValues>({
    resolver: zodResolver(attendeeInfoSchema),
    defaultValues: {
      attendeeName: user?.name ?? '',
      attendeePhone: '',
      attendeeEmail: user?.email ?? '',
    },
  });

  const loadEvent = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<{ event: ApiEvent }>(`/events/${id}`);
      setEvent(res.event);
      if (res.event.seatsAvailable > 0 && initialTickets > res.event.seatsAvailable) {
        setTickets(res.event.seatsAvailable);
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError ? err.message : 'Unable to load checkout details.',
      );
    } finally {
      setLoading(false);
    }
  }, [id, initialTickets]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const handleQuantityChange = (next: number) => {
    if (!event) return;
    const clamped = Math.max(1, Math.min(Math.max(1, event.seatsAvailable), next));
    setTickets(clamped);
    setSearchParams({ tickets: String(clamped) }, { replace: true });
  };

  const onInitiateCheckout = async (values: AttendeeValues) => {
    if (!event) return;
    setCheckoutError(null);

    try {
      const res = await apiRequest<{
        booking: ApiBooking;
        paymentOrder: ApiPaymentOrder | null;
      }>('/bookings/initiate', {
        method: 'POST',
        body: JSON.stringify({
          eventId: event.id,
          tickets,
          attendeeName: values.attendeeName,
          attendeePhone: values.attendeePhone,
          attendeeEmail: values.attendeeEmail || user?.email,
        }),
      });

      if (!res.paymentOrder) {
        // Free event confirmed immediately
        notify(
          'success',
          'Reservation Confirmed',
          `Reference ${res.booking.bookingReference} · ${tickets} complimentary pass(es) issued.`,
        );
        navigate(`/bookings/${res.booking.id}`, {
          state: { justBooked: true, initialBooking: res.booking },
        });
        return;
      }

      if (res.paymentOrder.provider === 'RAZORPAY' && res.paymentOrder.keyId) {
        const loaded = await loadRazorpayScript();
        const Rzp = (window as RazorpayWindow).Razorpay;
        if (!loaded || !Rzp) {
          throw new Error('Unable to load Razorpay Checkout.');
        }

        const rzp = new Rzp({
          key: res.paymentOrder.keyId,
          amount: res.paymentOrder.amountPaise,
          currency: res.paymentOrder.currency,
          name: 'VYORA',
          description: `${event.name} (${tickets} ticket${tickets > 1 ? 's' : ''})`,
          order_id: res.paymentOrder.orderId,
          prefill: {
            name: values.attendeeName,
            email: values.attendeeEmail || user?.email,
            contact: values.attendeePhone,
          },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            setVerifying(true);
            try {
              const verified = await apiRequest<{ booking: ApiBooking }>('/payments/verify', {
                method: 'POST',
                body: JSON.stringify({
                  bookingId: res.booking.id,
                  orderId: response.razorpay_order_id,
                  paymentId: response.razorpay_payment_id,
                  signature: response.razorpay_signature,
                }),
              });
              notify('success', 'Payment Verified', 'Your digital QR passes are ready.');
              navigate(`/bookings/${verified.booking.id}`, {
                state: { justBooked: true, initialBooking: verified.booking },
              });
            } catch (verifyErr) {
              setCheckoutError(
                verifyErr instanceof ApiClientError
                  ? verifyErr.message
                  : 'Payment verification failed.',
              );
            } finally {
              setVerifying(false);
            }
          },
          modal: {
            ondismiss: async () => {
              await apiRequest('/payments/fail', {
                method: 'POST',
                body: JSON.stringify({
                  bookingId: res.booking.id,
                  orderId: res.paymentOrder?.orderId,
                  status: 'CANCELLED',
                  reason: 'Checkout modal closed before payment completion',
                }),
              });
              notify('warning', 'Checkout cancelled', 'Held seats have been released.');
              await loadEvent();
            },
          },
        });
        rzp.open();
        return;
      }

      // Built-in signed Test-Mode payment gateway sheet
      setPendingOrder({ booking: res.booking, paymentOrder: res.paymentOrder });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to initiate checkout right now. Please try again.';
      setCheckoutError(msg);
      await loadEvent();
    }
  };

  const handleTestModeAction = async (outcome: 'SUCCESS' | 'FAILED' | 'CANCELLED') => {
    if (!pendingOrder) return;
    setVerifying(true);
    setCheckoutError(null);
    try {
      const res = await apiRequest<{ booking?: ApiBooking; status?: string }>(
        '/payments/test-authorize',
        {
          method: 'POST',
          body: JSON.stringify({
            bookingId: pendingOrder.booking.id,
            orderId: pendingOrder.paymentOrder.orderId,
            outcome,
          }),
        },
      );

      if (outcome === 'SUCCESS' && res.booking) {
        notify(
          'success',
          'Payment Verified & Booking Confirmed',
          `Reference ${res.booking.bookingReference} · Digital QR passes issued.`,
        );
        navigate(`/bookings/${res.booking.id}`, {
          state: { justBooked: true, initialBooking: res.booking },
        });
        return;
      }

      setPendingOrder(null);
      notify(
        outcome === 'FAILED' ? 'error' : 'warning',
        outcome === 'FAILED' ? 'Payment Declined' : 'Checkout Cancelled',
        'Temporary seat hold has been released.',
      );
      setCheckoutError(
        outcome === 'FAILED'
          ? 'Payment failed in test mode. Your temporary seat hold has been released and no tickets were issued.'
          : 'Checkout was cancelled and held seats were released.',
      );
      await loadEvent();
    } catch (err) {
      setCheckoutError(
        err instanceof ApiClientError ? err.message : 'Unable to process test payment.',
      );
    } finally {
      setVerifying(false);
    }
  };

  if (loading) return <LoadingState label="Preparing checkout..." />;

  if (loadError || !event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          title="Checkout Unavailable"
          description={loadError ?? 'This event could not be found.'}
          action={
            <Link to="/events" className={buttonClasses({ variant: 'primary' })}>
              Return to Events
            </Link>
          }
        />
      </div>
    );
  }

  const isFree = event.ticketPricePaise === 0;
  const totalPaise = event.ticketPricePaise * tickets;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to={`/events/${event.id}`}
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest-muted hover:text-forest"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Event Details
      </Link>

      <div className="mt-5 border-b border-forest/15 pb-6">
        <Badge tone="terracotta">Step 2 of 2 · Attendee &amp; Payment</Badge>
        <h1 className="mt-3 font-display text-4xl font-semibold text-forest">
          Complete Your Reservation
        </h1>
      </div>

      {checkoutError ? (
        <div className="mt-6">
          <ErrorBanner message={checkoutError} />
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left column: Attendee Form or Active Test Payment Sheet */}
        <div className="lg:col-span-7">
          {pendingOrder ? (
            <section className="rounded-3xl border border-forest/20 bg-ivory-50 p-6 shadow-editorial sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-forest/10 pb-4">
                <div>
                  <Badge tone="sage">Razorpay Test-Mode Checkout</Badge>
                  <h2 className="mt-2 font-display text-3xl font-semibold text-forest">
                    Authorize Payment
                  </h2>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-forest-muted">
                    Payable Amount
                  </p>
                  <p className="font-display text-3xl font-semibold text-forest">
                    {formatRupeesFromPaise(pendingOrder.paymentOrder.amountPaise)}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2 rounded-2xl bg-sage-light/70 p-4 text-xs text-forest">
                <p className="flex justify-between">
                  <span className="text-forest-muted">Booking Reference</span>
                  <span className="font-mono font-semibold">
                    {pendingOrder.booking.bookingReference}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-forest-muted">Payment Order ID</span>
                  <span className="font-mono">{pendingOrder.paymentOrder.orderId}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-forest-muted">Attendee</span>
                  <span className="font-medium">{pendingOrder.booking.attendeeName}</span>
                </p>
                <p className="flex items-center gap-1.5 pt-1 text-terracotta-dark">
                  <Clock className="h-3.5 w-3.5" />
                  Seats are temporarily held until{' '}
                  {pendingOrder.paymentOrder.holdExpiresAt
                    ? new Date(pendingOrder.paymentOrder.holdExpiresAt).toLocaleTimeString('en-IN')
                    : '10 minutes'}
                  .
                </p>
              </div>

              <p className="mt-5 text-xs leading-relaxed text-forest-muted">
                Test-mode simulation is active because live Razorpay API keys are not configured.
                Payment verification is signed and validated on the server before issuing passes.
              </p>

              <div className="mt-6 flex flex-col gap-3">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  loading={verifying}
                  onClick={() => void handleTestModeAction('SUCCESS')}
                >
                  <CheckCircle2 className="h-4 w-4" /> Authorize Test Payment (Success)
                </Button>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="danger"
                    disabled={verifying}
                    onClick={() => void handleTestModeAction('FAILED')}
                  >
                    <XCircle className="h-4 w-4" /> Simulate Payment Failure
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={verifying}
                    onClick={() => void handleTestModeAction('CANCELLED')}
                  >
                    Cancel &amp; Release Seats
                  </Button>
                </div>
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleSubmit(onInitiateCheckout)}
              className="rounded-3xl border border-forest/15 bg-ivory-50 p-6 shadow-card sm:p-8"
              noValidate
            >
              <h2 className="font-display text-2xl font-semibold text-forest">
                Attendee Information
              </h2>
              <p className="mt-1 text-xs text-forest-muted">
                These details are stored securely with your reservation and visible to authorized
                event organizers.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="att-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-forest"
                  >
                    Attendee Full Name
                  </label>
                  <input
                    id="att-name"
                    type="text"
                    {...register('attendeeName')}
                    placeholder="Riya Deshmukh"
                    className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm text-forest"
                  />
                  {errors.attendeeName ? (
                    <p className="mt-1 text-xs text-terracotta-dark">
                      {errors.attendeeName.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="att-phone"
                      className="block text-xs font-semibold uppercase tracking-wider text-forest"
                    >
                      Phone Number
                    </label>
                    <input
                      id="att-phone"
                      type="tel"
                      {...register('attendeePhone')}
                      placeholder="+91 9876543210"
                      className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm text-forest"
                    />
                    {errors.attendeePhone ? (
                      <p className="mt-1 text-xs text-terracotta-dark">
                        {errors.attendeePhone.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="att-email"
                      className="block text-xs font-semibold uppercase tracking-wider text-forest"
                    >
                      Confirmation Email
                    </label>
                    <input
                      id="att-email"
                      type="email"
                      {...register('attendeeEmail')}
                      placeholder="you@example.com"
                      className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm text-forest"
                    />
                    {errors.attendeeEmail ? (
                      <p className="mt-1 text-xs text-terracotta-dark">
                        {errors.attendeeEmail.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-qty"
                    className="block text-xs font-semibold uppercase tracking-wider text-forest"
                  >
                    Ticket Quantity
                  </label>
                  <input
                    id="checkout-qty"
                    type="number"
                    min={1}
                    max={Math.max(1, event.seatsAvailable)}
                    value={tickets}
                    onChange={(e) => handleQuantityChange(Math.floor(Number(e.target.value)) || 1)}
                    className="mt-1.5 w-32 rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 font-mono text-sm font-semibold text-forest"
                  />
                </div>
              </div>

              <div className="mt-7">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={isSubmitting || verifying}
                  disabled={event.seatsAvailable < tickets}
                  className="w-full"
                >
                  <CreditCard className="h-4 w-4" />
                  {isFree
                    ? `Confirm ${tickets} Free Ticket${tickets > 1 ? 's' : ''}`
                    : `Proceed to Payment · ${formatRupeesFromPaise(totalPaise)}`}
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Right column: Order Summary */}
        <aside className="lg:col-span-5">
          <div className="rounded-3xl border border-forest/15 bg-ivory-50 p-6 shadow-card sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta-dark">
              Order Summary
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-forest">{event.name}</h2>
            <div className="mt-3 space-y-1.5 text-xs text-forest-muted">
              <p className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-terracotta-dark" />
                {new Date(event.eventDate).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-terracotta-dark" />
                {event.venue}
              </p>
            </div>

            <div className="mt-6 space-y-2.5 border-t border-forest/10 pt-4 text-sm">
              <div className="flex justify-between text-forest-muted">
                <span>
                  Tickets ({tickets} ×{' '}
                  {isFree ? 'Free' : formatRupeesFromPaise(event.ticketPricePaise)})
                </span>
                <span>{isFree ? '₹0' : formatRupeesFromPaise(totalPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-forest/10 pt-3 font-semibold text-forest">
                <span>Final Payable Amount</span>
                <span className="font-display text-2xl">
                  {isFree ? '₹0' : formatRupeesFromPaise(totalPaise)}
                </span>
              </div>
            </div>

            <div className="mt-5 rounded-xl bg-sage-light/70 p-3.5 text-[11px] leading-relaxed text-forest-muted">
              <p className="flex items-center gap-1.5 font-semibold text-forest">
                <ShieldCheck className="h-3.5 w-3.5 text-forest" /> Protected Checkout
              </p>
              <p className="mt-1">
                Final ticket prices are verified server-side. Failed or abandoned payments
                automatically release reserved seats.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
