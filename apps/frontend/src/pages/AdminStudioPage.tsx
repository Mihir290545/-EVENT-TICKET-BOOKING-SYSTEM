import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  EVENT_CATEGORIES,
  createEventSchema,
  formatRupeesFromPaise,
} from '@vyora/shared';
import type { z } from 'zod';
import { Plus, PlusCircle, Edit3, Trash2, QrCode } from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiEvent } from '../types/api';
import { useToast } from '../context/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ErrorBanner, LoadingState } from '../components/ui/States';

type EventFormValues = z.infer<typeof createEventSchema>;

interface AdminMetrics {
  totalEvents: number;
  activeEvents: number;
  totalBookings: number;
  confirmedBookings: number;
  checkedInTickets: number;
}

interface AdminBookingRow {
  id: string;
  bookingReference: string;
  ticketCount: number;
  totalPricePaise: number;
  status: string;
  bookedAt: string;
  user: { name: string; email: string };
  event: { eventCode: string; name: string };
}

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
  actor: { email: string; role: string } | null;
}

interface NotificationRow {
  id: string;
  type: string;
  recipientEmail: string;
  subject: string;
  status: string;
  attempts: number;
  previewUrl: string | null;
  lastError: string | null;
  createdAt: string;
}

type AdminTab = 'events' | 'bookings' | 'audit' | 'notifications';

function toLocalDatetimeInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminStudioPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<AdminTab>('events');
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<ApiEvent | null>(null);
  const [seatsTarget, setSeatsTarget] = useState<ApiEvent | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState(25);
  const [deleteTarget, setDeleteTarget] = useState<ApiEvent | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(createEventSchema),
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, eventsRes, bookingsRes, auditRes, notifRes] = await Promise.all([
        apiRequest<{ metrics: AdminMetrics }>('/admin/overview'),
        apiRequest<{ events: ApiEvent[] }>('/events?limit=50&includePast=true'),
        apiRequest<{ bookings: AdminBookingRow[] }>('/admin/bookings'),
        apiRequest<{ logs: AuditLogRow[] }>('/admin/audit-logs'),
        apiRequest<{ notifications: NotificationRow[] }>('/admin/notifications'),
      ]);
      setMetrics(overviewRes.metrics);
      setEvents(eventsRes.events);
      setBookings(bookingsRes.bookings);
      setAuditLogs(auditRes.logs);
      setNotifications(notifRes.notifications);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load admin studio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setEditingEvent(null);
    const defaultDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    reset({
      eventCode: '',
      name: '',
      description: '',
      venue: '',
      category: 'CONCERT',
      eventDate: toLocalDatetimeInputValue(defaultDate),
      ticketPrice: 1000,
      totalCapacity: 100,
      imageUrl: '',
    });
    setEventModalOpen(true);
  };

  const openEditModal = (evt: ApiEvent) => {
    setEditingEvent(evt);
    reset({
      eventCode: evt.eventCode,
      name: evt.name,
      description: evt.description,
      venue: evt.venue,
      category: evt.category,
      eventDate: toLocalDatetimeInputValue(evt.eventDate),
      ticketPrice: evt.ticketPrice,
      totalCapacity: evt.totalCapacity,
      imageUrl: evt.imageUrl ?? '',
    });
    setEventModalOpen(true);
  };

  const onSaveEvent = async (rawValues: EventFormValues) => {
    const payload = {
      ...rawValues,
      eventDate: new Date(rawValues.eventDate).toISOString(),
    };
    try {
      if (editingEvent) {
        await apiRequest(`/events/${editingEvent.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', 'Event updated', `${payload.name} has been saved.`);
      } else {
        await apiRequest('/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', 'Event created', `${payload.name} is now live.`);
      }
      setEventModalOpen(false);
      await loadAll();
    } catch (err) {
      notify(
        'error',
        'Save failed',
        err instanceof ApiClientError ? err.message : 'Unable to save event.',
      );
    }
  };

  const handleAddSeats = async () => {
    if (!seatsTarget) return;
    setActionBusy(true);
    try {
      await apiRequest(`/events/${seatsTarget.id}/add-seats`, {
        method: 'POST',
        body: JSON.stringify({ seats: seatsToAdd }),
      });
      notify('success', 'Seats added', `Added ${seatsToAdd} seats to ${seatsTarget.name}.`);
      setSeatsTarget(null);
      await loadAll();
    } catch (err) {
      notify(
        'error',
        'Could not add seats',
        err instanceof ApiClientError ? err.message : 'Request failed.',
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    try {
      await apiRequest(`/events/${deleteTarget.id}`, { method: 'DELETE' });
      notify(
        'info',
        'Event archived',
        `${deleteTarget.name} was archived while preserving booking history.`,
      );
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      notify(
        'error',
        'Archive failed',
        err instanceof ApiClientError ? err.message : 'Could not archive event.',
      );
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-forest/15 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
            Curator Control
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold text-forest sm:text-5xl">
            VYORA Admin Studio
          </h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/admin/scanner"
            className={buttonClasses({ variant: 'secondary', size: 'md' })}
          >
            <QrCode className="h-4 w-4" /> QR Gate Scanner
          </Link>
          <Button variant="primary" size="md" onClick={openCreateModal}>
            <Plus className="h-4 w-4" /> Create Event
          </Button>
        </div>
      </div>

      {metrics ? (
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Active Upcoming', value: metrics.activeEvents },
            { label: 'Total Events', value: metrics.totalEvents },
            { label: 'Total Bookings', value: metrics.totalBookings },
            { label: 'Confirmed Bookings', value: metrics.confirmedBookings },
            { label: 'Checked-In Passes', value: metrics.checkedInTickets },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-forest/15 bg-ivory-50 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-forest-muted">
                {stat.label}
              </p>
              <p className="mt-2 font-display text-3xl font-semibold text-forest">{stat.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-2 border-b border-forest/15 pb-3" role="tablist">
        {(
          [
            ['events', 'Events'],
            ['bookings', 'Bookings'],
            ['audit', 'Audit Logs'],
            ['notifications', 'Notifications'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              tab === key ? 'bg-forest text-ivory' : 'text-forest-muted hover:bg-sage-light'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="mt-6">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Loading studio records..." />
      ) : tab === 'events' ? (
        <div className="mt-6 space-y-4">
          {events.map((evt) => (
            <div
              key={evt.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-forest/15 bg-ivory-50 p-5 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="forest">{evt.category}</Badge>
                  <span className="font-mono text-xs text-forest-muted">{evt.eventCode}</span>
                </div>
                <h2 className="mt-2 font-display text-2xl font-semibold text-forest">{evt.name}</h2>
                <p className="mt-1 text-xs text-forest-muted">
                  {evt.venue} · {new Date(evt.eventDate).toLocaleString('en-IN')} ·{' '}
                  {formatRupeesFromPaise(evt.ticketPricePaise)} ·{' '}
                  <strong>
                    {evt.seatsAvailable}/{evt.totalCapacity}
                  </strong>{' '}
                  seats available
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSeatsTarget(evt);
                    setSeatsToAdd(25);
                  }}
                >
                  <PlusCircle className="h-3.5 w-3.5" /> Add Seats
                </Button>
                <Button variant="outline" size="sm" onClick={() => openEditModal(evt)}>
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDeleteTarget(evt)}>
                  <Trash2 className="h-3.5 w-3.5" /> Archive
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'bookings' ? (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-forest/15 bg-ivory-50">
          <table className="min-w-full divide-y divide-forest/10 text-left text-xs">
            <thead className="bg-sage-light/70 font-semibold uppercase tracking-wider text-forest">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Tickets</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest/10">
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-mono">{b.bookingReference}</td>
                  <td className="px-4 py-3">
                    {b.user.name} <span className="text-forest-muted">({b.user.email})</span>
                  </td>
                  <td className="px-4 py-3">{b.event.name}</td>
                  <td className="px-4 py-3">{b.ticketCount}</td>
                  <td className="px-4 py-3 font-semibold">
                    {formatRupeesFromPaise(b.totalPricePaise)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={b.status === 'CONFIRMED' ? 'forest' : 'neutral'}>
                      {b.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'audit' ? (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-forest/15 bg-ivory-50">
          <table className="min-w-full divide-y divide-forest/10 text-left text-xs">
            <thead className="bg-sage-light/70 font-semibold uppercase tracking-wider text-forest">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest/10">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold">{log.action}</td>
                  <td className="px-4 py-3">{log.actor?.email ?? 'System'}</td>
                  <td className="px-4 py-3 font-mono">{log.entityType}</td>
                  <td className="px-4 py-3 font-mono">{log.ipAddress ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-forest/15 bg-ivory-50">
          <table className="min-w-full divide-y divide-forest/10 text-left text-xs">
            <thead className="bg-sage-light/70 font-semibold uppercase tracking-wider text-forest">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Attempts</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest/10">
              {notifications.map((n) => (
                <tr key={n.id}>
                  <td className="px-4 py-3 font-mono">{n.type}</td>
                  <td className="px-4 py-3">{n.recipientEmail}</td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        n.status === 'SENT'
                          ? 'forest'
                          : n.status === 'FAILED'
                            ? 'terracotta'
                            : 'sage'
                      }
                    >
                      {n.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">{n.attempts}</td>
                  <td className="px-4 py-3">
                    {n.previewUrl ? (
                      <a
                        href={n.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-terracotta-dark underline"
                      >
                        Preview
                      </a>
                    ) : (
                      n.lastError ?? 'Queued / Delivered'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => !isSubmitting && setEventModalOpen(false)}
        title={editingEvent ? 'Edit Event' : 'Create New Event'}
      >
        <form
          onSubmit={handleSubmit((vals) => {
            const iso = new Date(vals.eventDate).toISOString();
            return onSaveEvent({ ...vals, eventDate: iso });
          })}
          className="space-y-3.5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="evt-code" className="block text-xs font-semibold uppercase text-forest">
                Event Code
              </label>
              <input
                id="evt-code"
                type="text"
                {...register('eventCode')}
                className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 font-mono text-sm uppercase"
                placeholder="VYR-CON-777"
              />
              {errors.eventCode ? (
                <p className="mt-1 text-xs text-terracotta-dark">{errors.eventCode.message}</p>
              ) : null}
            </div>
            <div>
              <label htmlFor="evt-cat" className="block text-xs font-semibold uppercase text-forest">
                Category
              </label>
              <select
                id="evt-cat"
                {...register('category')}
                className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
              >
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="evt-name" className="block text-xs font-semibold uppercase text-forest">
              Event Name
            </label>
            <input
              id="evt-name"
              type="text"
              {...register('name')}
              className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
            />
            {errors.name ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.name.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="evt-venue" className="block text-xs font-semibold uppercase text-forest">
              Venue
            </label>
            <input
              id="evt-venue"
              type="text"
              {...register('venue')}
              className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
            />
            {errors.venue ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.venue.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="evt-desc" className="block text-xs font-semibold uppercase text-forest">
              Description
            </label>
            <textarea
              id="evt-desc"
              rows={3}
              {...register('description')}
              className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
            />
            {errors.description ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.description.message}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="evt-date" className="block text-xs font-semibold uppercase text-forest">
                Date &amp; Time
              </label>
              <input
                id="evt-date"
                type="datetime-local"
                {...register('eventDate', {
                  setValueAs: (v: string) => (v && !v.endsWith('Z') ? new Date(v).toISOString() : v),
                })}
                className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-xs"
              />
              {errors.eventDate ? (
                <p className="mt-1 text-xs text-terracotta-dark">{errors.eventDate.message}</p>
              ) : null}
            </div>
            <div>
              <label htmlFor="evt-price" className="block text-xs font-semibold uppercase text-forest">
                Price (₹)
              </label>
              <input
                id="evt-price"
                type="number"
                min={0}
                step="1"
                {...register('ticketPrice', { valueAsNumber: true })}
                className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
              />
              {errors.ticketPrice ? (
                <p className="mt-1 text-xs text-terracotta-dark">{errors.ticketPrice.message}</p>
              ) : null}
            </div>
            <div>
              <label htmlFor="evt-cap" className="block text-xs font-semibold uppercase text-forest">
                Capacity
              </label>
              <input
                id="evt-cap"
                type="number"
                min={1}
                {...register('totalCapacity', { valueAsNumber: true })}
                className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
              />
              {errors.totalCapacity ? (
                <p className="mt-1 text-xs text-terracotta-dark">{errors.totalCapacity.message}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="evt-img" className="block text-xs font-semibold uppercase text-forest">
              Image URL (Optional)
            </label>
            <input
              id="evt-img"
              type="url"
              {...register('imageUrl')}
              className="mt-1 w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
              placeholder="https://images.unsplash.com/..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEventModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSubmitting}>
              {editingEvent ? 'Save Changes' : 'Create Event'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Seats Modal */}
      <Modal
        open={Boolean(seatsTarget)}
        onClose={() => !actionBusy && setSeatsTarget(null)}
        title="Add Seats"
        subtitle={seatsTarget?.name}
      >
        <div className="space-y-4">
          <label htmlFor="add-seats-input" className="block text-xs font-semibold uppercase text-forest">
            Additional Seats
          </label>
          <input
            id="add-seats-input"
            type="number"
            min={1}
            max={50000}
            value={seatsToAdd}
            onChange={(e) => setSeatsToAdd(Math.max(1, Number(e.target.value)))}
            className="w-full rounded-xl border border-forest/20 bg-ivory-50 px-4 py-2.5 text-sm"
          />
          <div className="flex justify-end gap-3">
            <Button variant="outline" disabled={actionBusy} onClick={() => setSeatsTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={actionBusy} onClick={handleAddSeats}>
              Add Seats
            </Button>
          </div>
        </div>
      </Modal>

      {/* Archive Event Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !actionBusy && setDeleteTarget(null)}
        title="Archive Event?"
        subtitle={deleteTarget?.name}
      >
        <p className="text-sm text-forest-muted">
          Archiving removes this event from upcoming discovery while preserving historical bookings
          and audit records in PostgreSQL.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" disabled={actionBusy} onClick={() => setDeleteTarget(null)}>
            Keep Active
          </Button>
          <Button variant="danger" loading={actionBusy} onClick={handleDeleteEvent}>
            Archive Event
          </Button>
        </div>
      </Modal>
    </div>
  );
}
