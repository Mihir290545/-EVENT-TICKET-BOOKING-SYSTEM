import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { formatRupeesFromPaise, updateProfileSchema } from '@vyora/shared';
import type { z } from 'zod';
import { ShieldCheck, KeyRound, CreditCard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, ApiClientError } from '../services/api';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ErrorBanner } from '../components/ui/States';

type ProfileValues = z.infer<typeof updateProfileSchema>;

interface PaymentHistoryItem {
  id: string;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  amountPaise: number;
  status: string;
  createdAt: string;
  booking: {
    bookingReference: string;
    event: { eventCode: string; name: string };
  };
}

export function AccountPage() {
  const { user, refreshUser } = useAuth();
  const { notify } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);
  const [payments, setPayments] = useState<PaymentHistoryItem[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: { name: user?.name ?? '' },
  });

  useEffect(() => {
    apiRequest<{ payments: PaymentHistoryItem[] }>('/payments/me')
      .then((res) => setPayments(res.payments))
      .catch(() => {});
  }, []);

  const onSubmit = async (values: ProfileValues) => {
    setError(null);
    try {
      await apiRequest('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(values),
      });
      await refreshUser();
      notify('success', 'Profile updated', 'Your display name has been saved.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update profile.');
    }
  };

  const handlePasswordResetRequest = async () => {
    if (!user) return;
    await apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: user.email }),
    });
    setResetRequested(true);
    notify('info', 'Reset link issued', 'Check your inbox or notification logs.');
  };

  if (!user) return null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="border-b border-forest/15 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
          Member Dossier
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-forest">
          Account &amp; Security
        </h1>
      </div>

      <div className="mt-8 grid gap-6">
        <section className="rounded-2xl border border-forest/15 bg-ivory-50 p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-forest">Profile Details</h2>
            <Badge tone={user.role === 'ADMIN' ? 'terracotta' : 'sage'}>{user.role}</Badge>
          </div>

          {error ? (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="acc-email"
                className="block text-xs font-semibold uppercase tracking-wider text-forest-muted"
              >
                Email Address
              </label>
              <input
                id="acc-email"
                type="email"
                disabled
                value={user.email}
                className="mt-1.5 w-full rounded-xl border border-forest/15 bg-ivory-200/70 px-4 py-2.5 text-sm text-forest-muted"
              />
            </div>

            <div>
              <label
                htmlFor="acc-name"
                className="block text-xs font-semibold uppercase tracking-wider text-forest"
              >
                Full Name
              </label>
              <input
                id="acc-name"
                type="text"
                {...register('name')}
                className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm text-forest"
              />
              {errors.name ? (
                <p className="mt-1 text-xs text-terracotta-dark">{errors.name.message}</p>
              ) : null}
            </div>

            <Button type="submit" variant="primary" loading={isSubmitting}>
              Save Profile
            </Button>
          </form>
        </section>

        <section className="rounded-2xl border border-forest/15 bg-ivory-50 p-6 shadow-card">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-forest" />
            <h2 className="font-display text-2xl font-semibold text-forest">Payment History</h2>
          </div>
          {payments.length === 0 ? (
            <p className="mt-3 text-xs text-forest-muted">No payment transactions recorded yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-forest/10 text-left text-xs">
                <thead className="text-forest-muted uppercase">
                  <tr>
                    <th className="py-2 pr-4">Booking</th>
                    <th className="py-2 pr-4">Event</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Order ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest/10">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4 font-mono">{p.booking.bookingReference}</td>
                      <td className="py-2.5 pr-4">{p.booking.event.name}</td>
                      <td className="py-2.5 pr-4 font-semibold">
                        {p.amountPaise === 0 ? 'Free' : formatRupeesFromPaise(p.amountPaise)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge tone={p.status === 'SUCCESSFUL' ? 'forest' : 'neutral'}>
                          {p.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-forest-muted">
                        {p.providerOrderId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-forest/15 bg-ivory-50 p-6 shadow-card">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-forest" />
            <h2 className="font-display text-2xl font-semibold text-forest">Security Posture</h2>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-forest/10 bg-ivory p-4">
              <p className="text-xs uppercase tracking-wider text-forest-muted">Session Protection</p>
              <p className="mt-1 text-sm font-semibold text-forest">
                HttpOnly Session + CSRF Guard
              </p>
              <p className="mt-1 text-xs text-forest-muted">
                No sensitive tokens are stored in browser localStorage.
              </p>
            </div>
            <div className="rounded-xl border border-forest/10 bg-ivory p-4">
              <p className="text-xs uppercase tracking-wider text-forest-muted">
                Login Lockout Policy
              </p>
              <p className="mt-1 text-sm font-semibold text-forest">
                3 failed attempts → 5m cooldown
              </p>
              <p className="mt-1 text-xs text-forest-muted">
                Current failed counter: {user.security?.failedAttempts ?? 0}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-forest/10 pt-5">
            <Button type="button" variant="outline" size="sm" onClick={handlePasswordResetRequest}>
              <KeyRound className="h-4 w-4" /> Request Password Reset Link
            </Button>
            {resetRequested ? (
              <p className="mt-2 text-xs text-forest-muted">
                A one-time password reset notification has been queued for {user.email}.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
