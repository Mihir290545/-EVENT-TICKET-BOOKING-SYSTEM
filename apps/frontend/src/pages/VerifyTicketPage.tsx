import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, CheckCircle2, MapPin, ShieldCheck, Ticket, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, ApiClientError } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { ErrorBanner, LoadingState } from '../components/ui/States';

interface LookupTicket {
  id: string;
  ticketCode: string;
  status: 'VALID' | 'USED' | 'CANCELLED' | 'EXPIRED';
  checkedInAt: string | null;
  bookingReference: string;
  event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    eventDate: string;
  };
}

export function VerifyTicketPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { notify } = useToast();

  const token = searchParams.get('token') ?? '';
  const ticketCode = searchParams.get('ticketCode') ?? '';

  const [ticket, setTicket] = useState<LookupTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  const loadTicket = useCallback(async () => {
    if (!token && !ticketCode) {
      setError('No verification token was provided in this scan link.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const q = token
        ? `token=${encodeURIComponent(token)}`
        : `ticketCode=${encodeURIComponent(ticketCode)}`;
      const res = await apiRequest<{ ticket: LookupTicket }>(`/tickets/lookup?${q}`, {}, false);
      setTicket(res.ticket);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'This digital pass could not be verified.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, ticketCode]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  const handleStaffCheckIn = async () => {
    if (!ticket) return;
    setCheckingIn(true);
    try {
      await apiRequest('/tickets/verify', {
        method: 'POST',
        body: JSON.stringify(token ? { token } : { ticketCode: ticket.ticketCode }),
      });
      notify('success', 'Check-in completed', `Pass ${ticket.ticketCode} marked as used.`);
      await loadTicket();
    } catch (err) {
      notify(
        'error',
        'Check-in rejected',
        err instanceof ApiClientError ? err.message : 'Unable to check in ticket.',
      );
    } finally {
      setCheckingIn(false);
    }
  };

  if (loading) return <LoadingState label="Verifying digital entry pass..." />;

  const canStaffCheckIn =
    user && (user.role === 'ADMIN' || user.role === 'ORGANIZER') && ticket?.status === 'VALID';

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:py-16">
      <div className="rounded-3xl border border-forest/15 bg-ivory-50 p-6 shadow-editorial sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-terracotta-dark">
          <ShieldCheck className="h-4 w-4" /> VYORA Pass Verification
        </div>

        {error || !ticket ? (
          <div className="mt-5 space-y-5">
            <ErrorBanner message={error ?? 'Invalid ticket pass.'} />
            <Link to="/" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
              Return to VYORA
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 pb-5">
              <div>
                <p className="font-mono text-sm font-semibold text-forest">{ticket.ticketCode}</p>
                <p className="mt-0.5 font-mono text-xs text-forest-muted">
                  Ref: {ticket.bookingReference}
                </p>
              </div>
              <Badge
                tone={
                  ticket.status === 'VALID'
                    ? 'forest'
                    : ticket.status === 'USED'
                      ? 'sage'
                      : 'terracotta'
                }
              >
                {ticket.status}
              </Badge>
            </div>

            <div className="mt-5">
              <h1 className="font-display text-3xl font-semibold text-forest">
                {ticket.event.name}
              </h1>
              <div className="mt-3 space-y-2 text-sm text-forest-muted">
                <p className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-terracotta-dark" />
                  {new Date(ticket.event.eventDate).toLocaleString('en-IN', {
                    dateStyle: 'full',
                    timeStyle: 'short',
                  })}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-terracotta-dark" />
                  {ticket.event.venue}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-forest/10 bg-ivory p-4 text-sm">
              {ticket.status === 'VALID' ? (
                <p className="flex items-center gap-2 font-medium text-forest">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-forest" />
                  Authentic active pass ready for venue entry.
                </p>
              ) : ticket.status === 'USED' ? (
                <p className="flex items-center gap-2 font-medium text-forest-muted">
                  <Ticket className="h-5 w-5 shrink-0 text-terracotta-dark" />
                  Checked in on{' '}
                  {ticket.checkedInAt
                    ? new Date(ticket.checkedInAt).toLocaleString('en-IN')
                    : 'record'}
                  . Duplicate entry blocked.
                </p>
              ) : (
                <p className="flex items-center gap-2 font-medium text-terracotta-dark">
                  <XCircle className="h-5 w-5 shrink-0" />
                  This pass is {ticket.status.toLowerCase()} and not valid for entry.
                </p>
              )}
            </div>

            {canStaffCheckIn ? (
              <div className="mt-6">
                <Button
                  variant="primary"
                  size="lg"
                  loading={checkingIn}
                  onClick={handleStaffCheckIn}
                  className="w-full"
                >
                  Verify &amp; Check In Attendee
                </Button>
              </div>
            ) : !user ? (
              <p className="mt-5 text-xs text-forest-muted">
                Gate staff?{' '}
                <Link to="/login" className="font-semibold text-forest underline">
                  Sign in as Organizer or Admin
                </Link>{' '}
                to check in this ticket.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
