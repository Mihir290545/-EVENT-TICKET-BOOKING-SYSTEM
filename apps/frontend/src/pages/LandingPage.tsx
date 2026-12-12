import { Link } from 'react-router-dom';
import { ArrowUpRight, QrCode, ShieldCheck, CalendarDays } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="overflow-x-hidden">
      {/* Asymmetric Editorial Hero */}
      <section className="relative border-b border-forest/10 bg-ivory">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <Badge tone="terracotta">Season 2026 — 2027</Badge>
            <h1 className="mt-5 font-display text-5xl font-semibold leading-[1.03] text-forest sm:text-6xl lg:text-7xl">
              Gatherings crafted with <em className="italic text-terracotta-dark">intention</em> &amp;
              architectural grace.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-forest-muted sm:text-lg">
              VYORA connects discerning audiences with intimate chamber concerts, design symposia,
              contemporary theatre, and seasonal festivals — backed by atomic seat integrity and
              cryptographic QR passes.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              {user ? (
                <Link to="/events">
                  <Button variant="primary" size="lg">
                    Explore Upcoming Events <ArrowUpRight className="h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register">
                    <Button variant="primary" size="lg">
                      Begin Your Membership <ArrowUpRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="outline" size="lg">
                      Sign In to Explore
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative rounded-3xl border border-forest/15 bg-forest p-6 text-ivory shadow-editorial sm:p-8">
              <div className="flex items-center justify-between border-b border-ivory/15 pb-4 text-xs uppercase tracking-[0.2em] text-sage">
                <span>Editorial Dossier</span>
                <span>01 / 03</span>
              </div>
              <div className="mt-6 space-y-6">
                <div className="rounded-2xl bg-forest-light/70 p-5">
                  <CalendarDays className="h-6 w-6 text-terracotta-soft" />
                  <h2 className="mt-3 font-display text-2xl font-medium">
                    Curated Discipline Calendar
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-ivory/80">
                    Filter upcoming events across concerts, conferences, theatre, workshops, and
                    festivals by venue, dates, and price tier.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-ivory/15 p-4">
                    <ShieldCheck className="h-5 w-5 text-sage" />
                    <p className="mt-2.5 text-sm font-semibold">Transactional Seats</p>
                    <p className="mt-1 text-xs text-ivory/75">
                      Row-locked inventory prevents overselling and server-computed pricing protects
                      every booking.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ivory/15 p-4">
                    <QrCode className="h-5 w-5 text-terracotta-soft" />
                    <p className="mt-2.5 text-sm font-semibold">Signed QR Passes</p>
                    <p className="mt-1 text-xs text-ivory/75">
                      Each confirmed ticket issues an opaque HMAC-verified QR code with single-use
                      venue check-in.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Disciplines Strip */}
      <section className="bg-sage-light/70 py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 border-b border-forest/15 pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
                Curated Disciplines
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold text-forest sm:text-4xl">
                Seven cultural &amp; intellectual formats
              </h2>
            </div>
            <Link to={user ? '/events' : '/login'} className="text-sm font-semibold text-forest hover:text-terracotta-dark">
              View live calendar →
            </Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: 'Chamber & Concerts', tag: 'CONCERT', note: 'Acoustic halls and intimate recitals' },
              { title: 'Design & Symposia', tag: 'CONFERENCE', note: 'Architecture, craft, and technology' },
              { title: 'Stage & Repertory', tag: 'THEATRE', note: 'Contemporary plays and dramatic works' },
              { title: 'Ateliers & Festivals', tag: 'FESTIVAL', note: 'Hands-on salons and seasonal gatherings' },
            ].map((item) => (
              <div
                key={item.tag}
                className="rounded-2xl border border-forest/10 bg-ivory p-6 transition hover:-translate-y-0.5 hover:shadow-card"
              >
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-terracotta-dark">
                  {item.tag}
                </span>
                <h3 className="mt-3 font-display text-2xl font-semibold text-forest">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-forest-muted">{item.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
