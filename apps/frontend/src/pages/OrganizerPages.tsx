import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { EVENT_CATEGORIES, createEventSchema, formatRupeesFromPaise } from '@vyora/shared';
import type { z } from 'zod';
import {
  ArrowLeft,
  Calendar,
  Globe,
  Mail,
  MapPin,
  Phone,
  Plus,
  PlusCircle,
  Edit3,
  Trash2,
  QrCode,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiEvent, ApiOrganizerDetail } from '../types/api';
import { useToast } from '../context/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/States';

type EventFormValues = z.infer<typeof createEventSchema>;

function toLocalDatetimeInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OrganizerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [organizer, setOrganizer] = useState<ApiOrganizerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<{ organizer: ApiOrganizerDetail }>(`/organizers/${id}`, {}, false)
      .then((res) => setOrganizer(res.organizer))
      .catch((err) =>
        setError(err instanceof ApiClientError ? err.message : 'Organizer could not be found.'),
      )
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState label="Loading organizer profile..." />;

  if (error || !organizer) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          title="Organizer Not Found"
          description={error ?? 'This organizer profile is unavailable.'}
          action={
            <Link to="/events" className={buttonClasses({ variant: 'primary' })}>
              Back to Events
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/events"
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest-muted hover:text-forest"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Calendar
      </Link>

      <section className="mt-6 rounded-3xl border border-forest/15 bg-ivory-50 p-7 shadow-card sm:p-10">
        <Badge tone="terracotta">Verified Organizer</Badge>
        <h1 className="mt-3 font-display text-4xl font-semibold text-forest sm:text-5xl">
          {organizer.name}
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-forest-muted">
          {organizer.description}
        </p>

        <div className="mt-6 flex flex-wrap gap-5 border-t border-forest/10 pt-5 text-xs text-forest-muted">
          <span className="flex items-center gap-1.5">
            <Mail className="h-4 w-4 text-terracotta-dark" /> {organizer.contactEmail}
          </span>
          {organizer.contactPhone ? (
            <span className="flex items-center gap-1.5">
              <Phone className="h-4 w-4 text-terracotta-dark" /> {organizer.contactPhone}
            </span>
          ) : null}
          {organizer.website ? (
            <a
              href={organizer.website}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-forest underline"
            >
              <Globe className="h-4 w-4 text-terracotta-dark" /> Official Website
            </a>
          ) : null}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-3xl font-semibold text-forest">
          Upcoming Events by {organizer.name}
        </h2>
        {!organizer.events || organizer.events.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              title="No upcoming events scheduled"
              description="Check back soon for new announcements from this organizer."
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {organizer.events.map((evt) => (
              <Link
                key={evt.id}
                to={`/events/${evt.id}`}
                className="rounded-2xl border border-forest/15 bg-ivory-50 p-5 shadow-card transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <Badge tone="forest">{evt.category}</Badge>
                  <span className="font-mono text-forest-muted">{evt.eventCode}</span>
                </div>
                <h3 className="mt-3 font-display text-2xl font-semibold text-forest">{evt.name}</h3>
                <div className="mt-3 space-y-1 text-xs text-forest-muted">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-terracotta-dark" />
                    {new Date(evt.eventDate).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-terracotta-dark" />
                    {evt.venue}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-forest/10 pt-3 text-sm font-semibold text-forest">
                  <span>
                    {evt.ticketPricePaise === 0
                      ? 'Free'
                      : formatRupeesFromPaise(evt.ticketPricePaise)}
                  </span>
                  <span className="text-xs font-normal text-forest-muted">
                    {evt.seatsAvailable} seats left
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function OrganizerStudioPage() {
  const { notify } = useToast();
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApiEvent | null>(null);
  const [seatsTarget, setSeatsTarget] = useState<ApiEvent | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState(20);
  const [deleteTarget, setDeleteTarget] = useState<ApiEvent | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({ resolver: zodResolver(createEventSchema) });

  const loadOwned = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ events: ApiEvent[] }>(
        '/events?limit=50&includePast=true&onlyOwned=true',
      );
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load organizer events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOwned();
  }, [loadOwned]);

  const openCreate = () => {
    setEditing(null);
    reset({
      eventCode: '',
      name: '',
      description: '',
      venue: '',
      category: 'CONCERT',
      eventDate: toLocalDatetimeInputValue(
        new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      ),
      ticketPrice: 800,
      totalCapacity: 50,
      imageUrl: '',
    });
    setModalOpen(true);
  };

  const openEdit = (evt: ApiEvent) => {
    setEditing(evt);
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
    setModalOpen(true);
  };

  const onSave = async (vals: EventFormValues) => {
    const payload = { ...vals, eventDate: new Date(vals.eventDate).toISOString() };
    try {
      if (editing) {
        await apiRequest(`/events/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', 'Event updated', payload.name);
      } else {
        await apiRequest('/events', { method: 'POST', body: JSON.stringify(payload) });
        notify('success', 'Event published', payload.name);
      }
      setModalOpen(false);
      await loadOwned();
    } catch (err) {
      notify('error', 'Save failed', err instanceof ApiClientError ? err.message : 'Error');
    }
  };

  const handleAddSeats = async () => {
    if (!seatsTarget) return;
    await apiRequest(`/events/${seatsTarget.id}/add-seats`, {
      method: 'POST',
      body: JSON.stringify({ seats: seatsToAdd }),
    });
    notify('success', 'Seats added', `Added ${seatsToAdd} seats.`);
    setSeatsTarget(null);
    await loadOwned();
  };

  const handleArchive = async () => {
    if (!deleteTarget) return;
    await apiRequest(`/events/${deleteTarget.id}`, { method: 'DELETE' });
    notify('info', 'Event archived', `${deleteTarget.name} was archived.`);
    setDeleteTarget(null);
    await loadOwned();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-forest/15 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
            Host Workspace
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold text-forest">Organizer Studio</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/admin/scanner"
            className={buttonClasses({ variant: 'secondary', size: 'md' })}
          >
            <QrCode className="h-4 w-4" /> QR Gate Scanner
          </Link>
          <Button variant="primary" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Host New Event
          </Button>
        </div>
      </div>

      {error ? (
        <div className="mt-6">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      {loading ? (
        <LoadingState />
      ) : events.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No hosted events yet"
            description="Publish your first event to start selling verified tickets."
            action={
              <Button variant="primary" onClick={openCreate}>
                Host New Event
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {events.map((evt) => (
            <div
              key={evt.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-forest/15 bg-ivory-50 p-5 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="forest">{evt.category}</Badge>
                  <span className="font-mono text-xs text-forest-muted">{evt.eventCode}</span>
                </div>
                <h2 className="mt-2 font-display text-2xl font-semibold text-forest">{evt.name}</h2>
                <p className="mt-1 text-xs text-forest-muted">
                  {evt.venue} · {evt.seatsAvailable}/{evt.totalCapacity} seats available
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => setSeatsTarget(evt)}>
                  <PlusCircle className="h-3.5 w-3.5" /> Add Seats
                </Button>
                <Button variant="outline" size="sm" onClick={() => openEdit(evt)}>
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDeleteTarget(evt)}>
                  <Trash2 className="h-3.5 w-3.5" /> Archive
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !isSubmitting && setModalOpen(false)}
        title={editing ? 'Edit Your Event' : 'Publish New Event'}
      >
        <form
          onSubmit={handleSubmit((vals) =>
            onSave({ ...vals, eventDate: new Date(vals.eventDate).toISOString() }),
          )}
          className="space-y-3"
        >
          <input
            placeholder="Event Code (VYR-ORG-10)"
            {...register('eventCode')}
            className="w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 font-mono text-sm uppercase"
          />
          {errors.eventCode ? <p className="text-xs text-terracotta-dark">{errors.eventCode.message}</p> : null}
          <input
            placeholder="Event Name"
            {...register('name')}
            className="w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
          />
          <input
            placeholder="Venue"
            {...register('venue')}
            className="w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
          />
          <select
            {...register('category')}
            className="w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
          >
            {EVENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <textarea
            rows={3}
            placeholder="Event Description"
            {...register('description')}
            className="w-full rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="datetime-local"
              {...register('eventDate', {
                setValueAs: (v: string) => (v && !v.endsWith('Z') ? new Date(v).toISOString() : v),
              })}
              className="rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={0}
              {...register('ticketPrice', { valueAsNumber: true })}
              className="rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              {...register('totalCapacity', { valueAsNumber: true })}
              className="rounded-xl border border-forest/20 bg-ivory-50 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSubmitting}>
              Save Event
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(seatsTarget)} onClose={() => setSeatsTarget(null)} title="Add Seats">
        <div className="space-y-4">
          <input
            type="number"
            min={1}
            value={seatsToAdd}
            onChange={(e) => setSeatsToAdd(Math.max(1, Number(e.target.value)))}
            className="w-full rounded-xl border border-forest/20 bg-ivory-50 px-4 py-2 text-sm"
          />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setSeatsTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleAddSeats()}>
              Add Seats
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Archive Event?"
      >
        <p className="text-sm text-forest-muted">
          Archive {deleteTarget?.name}? Existing ticket holders will retain their booking history.
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void handleArchive()}>
            Archive
          </Button>
        </div>
      </Modal>
    </div>
  );
}
