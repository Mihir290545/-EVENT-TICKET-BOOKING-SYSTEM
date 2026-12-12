import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_CATEGORIES, formatRupeesFromPaise, type EventCategory } from '@vyora/shared';
import { Calendar, MapPin, Search, SlidersHorizontal, ArrowRight, Building2 } from 'lucide-react';
import { apiRequest, ApiClientError } from '../services/api';
import type { ApiEvent, PaginationMeta } from '../types/api';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { EventImage } from '../components/ui/EventImage';
import { EmptyState, ErrorBanner, LoadingState } from '../components/ui/States';

export function EventsPage() {
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 9,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState<EventCategory | ''>('');
  const [venue, setVenue] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState<'date_asc' | 'date_desc' | 'price_asc' | 'price_desc'>(
    'date_asc',
  );
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const hasSearch = Boolean(
        q.trim() || category || venue.trim() || minPrice || maxPrice || startDate || endDate,
      );
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '9');
      params.set('sortBy', sortBy);

      if (hasSearch) {
        if (q.trim()) params.set('q', q.trim());
        if (category) params.set('category', category);
        if (venue.trim()) params.set('venue', venue.trim());
        if (minPrice) params.set('minPrice', minPrice);
        if (maxPrice) params.set('maxPrice', maxPrice);
        if (startDate) params.set('startDate', new Date(startDate).toISOString());
        if (endDate) params.set('endDate', new Date(`${endDate}T23:59:59`).toISOString());
      }

      const endpoint = hasSearch
        ? `/events/search?${params.toString()}`
        : `/events?${params.toString()}`;
      const res = await apiRequest<{ events: ApiEvent[]; pagination: PaginationMeta }>(endpoint);
      setEvents(res.events);
      setPagination(res.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load upcoming events right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, q, category, venue, minPrice, maxPrice, startDate, endDate]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const handleReset = () => {
    setQ('');
    setCategory('');
    setVenue('');
    setMinPrice('');
    setMaxPrice('');
    setStartDate('');
    setEndDate('');
    setSortBy('date_asc');
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-col justify-between gap-4 border-b border-forest/15 pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
            Curated Calendar
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold text-forest sm:text-5xl">
            Upcoming Events
          </h1>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-forest-muted">
          Discover intimate concerts, design conferences, theatre, workshops, and festivals with
          live seat availability and instant digital passes.
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <section
        aria-label="Search and filter events"
        className="mt-8 rounded-2xl border border-forest/15 bg-ivory-50 p-4 shadow-card sm:p-6"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              aria-label="Search events by name, venue, organizer, or code"
              placeholder="Search by event name, venue, organizer, or code..."
              className="w-full rounded-xl border border-forest/20 bg-ivory py-2.5 pl-10 pr-4 text-sm text-forest"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as EventCategory | '');
              setPage(1);
            }}
            className="rounded-xl border border-forest/20 bg-ivory px-3.5 py-2.5 text-sm text-forest"
          >
            <option value="">All Categories</option>
            {EVENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort events"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-xl border border-forest/20 bg-ivory px-3.5 py-2.5 text-sm text-forest"
          >
            <option value="date_asc">Date: Soonest First</option>
            <option value="date_desc">Date: Latest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setFiltersOpen((prev) => !prev)}
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </Button>
        </div>

        {filtersOpen ? (
          <div className="mt-4 grid gap-3 border-t border-forest/10 pt-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="filter-venue"
                className="block text-[11px] font-semibold uppercase tracking-wider text-forest-muted"
              >
                Venue
              </label>
              <input
                id="filter-venue"
                type="text"
                value={venue}
                onChange={(e) => {
                  setVenue(e.target.value);
                  setPage(1);
                }}
                placeholder="Mumbai, Jaipur..."
                className="mt-1 w-full rounded-lg border border-forest/20 bg-ivory px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="filter-min-price"
                className="block text-[11px] font-semibold uppercase tracking-wider text-forest-muted"
              >
                Min Price (₹)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-forest/20 bg-ivory px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="filter-max-price"
                className="block text-[11px] font-semibold uppercase tracking-wider text-forest-muted"
              >
                Max Price (₹)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-forest/20 bg-ivory px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="filter-start-date"
                className="block text-[11px] font-semibold uppercase tracking-wider text-forest-muted"
              >
                From Date
              </label>
              <input
                id="filter-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-forest/20 bg-ivory px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-col justify-between gap-2">
              <div>
                <label
                  htmlFor="filter-end-date"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-forest-muted"
                >
                  To Date
                </label>
                <input
                  id="filter-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 w-full rounded-lg border border-forest/20 bg-ivory px-3 py-2 text-sm"
                />
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                Clear All
              </Button>
            </div>
          </div>
        ) : null}
      </section>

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
            title="No matching upcoming events"
            description="Try widening your search query, category, date range, or price filter."
            action={
              <Button variant="outline" onClick={handleReset}>
                Reset Filters
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => {
              const isPast = new Date(event.eventDate).getTime() <= Date.now();
              const isSoldOut = event.seatsAvailable <= 0;

              return (
                <article
                  key={event.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-forest/15 bg-ivory-50 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-editorial"
                >
                  <Link
                    to={`/events/${event.id}`}
                    className="relative block h-52 w-full overflow-hidden focus-visible:outline-none"
                  >
                    <EventImage
                      src={event.imageUrl}
                      alt={event.name}
                      category={event.category}
                      className="h-full w-full transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                      <Badge tone="forest">{event.category}</Badge>
                      {event.ticketPricePaise === 0 ? <Badge tone="sage">Free</Badge> : null}
                      {isSoldOut ? <Badge tone="terracotta">Sold Out</Badge> : null}
                      {isPast ? <Badge tone="neutral">Started</Badge> : null}
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center justify-between gap-2 text-xs text-forest-muted">
                      <span className="font-mono">{event.eventCode}</span>
                      <span className="font-medium">
                        {isSoldOut ? '0 seats left' : `${event.seatsAvailable} seats left`}
                      </span>
                    </div>

                    <Link to={`/events/${event.id}`} className="mt-2 block">
                      <h2 className="font-display text-2xl font-semibold leading-snug text-forest transition group-hover:text-terracotta-dark">
                        {event.name}
                      </h2>
                    </Link>

                    {event.organizer ? (
                      <Link
                        to={`/organizers/${event.organizer.id}`}
                        className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-forest-muted hover:text-terracotta-dark"
                      >
                        <Building2 className="h-3.5 w-3.5 text-terracotta-dark" />
                        Hosted by {event.organizer.name}
                      </Link>
                    ) : null}

                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-forest-muted">
                      {event.description}
                    </p>

                    <div className="mt-4 space-y-1.5 text-xs text-forest-muted">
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

                    <div className="mt-6 flex items-center justify-between border-t border-forest/10 pt-4">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-forest-muted">
                          {event.ticketPricePaise === 0 ? 'Admission' : 'Per Ticket'}
                        </p>
                        <p className="font-display text-2xl font-semibold text-forest">
                          {event.ticketPricePaise === 0
                            ? 'Complimentary'
                            : formatRupeesFromPaise(event.ticketPricePaise)}
                        </p>
                      </div>
                      <Link
                        to={`/events/${event.id}`}
                        className={buttonClasses({
                          variant: isSoldOut || isPast ? 'outline' : 'primary',
                          size: 'sm',
                        })}
                      >
                        {isSoldOut ? 'Sold Out' : isPast ? 'Started' : 'Book Tickets'}{' '}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {pagination.totalPages > 1 ? (
            <div className="mt-10 flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs font-medium text-forest-muted">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
