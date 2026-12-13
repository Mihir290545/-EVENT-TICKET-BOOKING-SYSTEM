import { ShieldCheck, Lock, QrCode, CreditCard, FileCode2, ExternalLink } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { buttonClasses } from '../components/ui/Button';

const API_DOCS_URL = (() => {
  const base =
    import.meta.env.VITE_API_BASE_URL ??
    (import.meta.env.PROD ? 'https://vyora-backend-lpt6.onrender.com/api' : '/api');
  if (base.startsWith('http')) {
    return `${base.replace(/\/api\/?$/, '')}/api/docs`;
  }
  return '/api/docs';
})();

const POSTER_PILLARS = [
  {
    code: '01 · Credentials & Sessions',
    heading: 'Argon2id + HttpOnly Cookies',
    lines: [
      'Passwords hashed with Argon2id (64 MiB).',
      'Zero tokens stored in browser localStorage.',
      'CSRF double-submit + 3-strike / 5m cooldown.',
    ],
  },
  {
    code: '02 · Payment & Inventory',
    heading: 'Verified Checkout & Holds',
    lines: [
      'Totals calculated strictly server-side.',
      'HMAC-SHA256 signature & webhook checks.',
      'Expiring holds prevent overselling safely.',
    ],
  },
  {
    code: '03 · Digital QR Passes',
    heading: 'Opaque Single-Use Entry',
    lines: [
      'Zero personal details embedded in QR codes.',
      'Only verification hashes persisted in storage.',
      'Authorized staff check-in blocks replay.',
    ],
  },
];

export function SecurityPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-col justify-between gap-4 border-b border-forest/15 pb-8 md:flex-row md:items-end">
        <div className="min-w-0">
          <Badge tone="terracotta">Trust &amp; Architecture</Badge>
          <h1 className="mt-3 font-display text-3xl font-semibold text-forest sm:text-5xl">
            Security &amp; Data Protection
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-forest-muted">
            How VYORA protects member accounts, ticket inventory, payment verification, and venue
            entry passes without exposing sensitive personal information.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={API_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className={buttonClasses({ variant: 'primary', size: 'md' })}
          >
            <FileCode2 className="h-4 w-4 shrink-0" /> Open API Docs (Swagger){' '}
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        </div>
      </div>

      {/* Responsive Editorial Security Poster */}
      <section
        aria-label="VYORA Security Architecture Poster"
        className="mt-8 rounded-3xl border border-forest/15 bg-ivory-50 p-4 shadow-editorial sm:p-7"
      >
        <div className="rounded-2xl border border-forest/15 p-4 sm:p-6">
          <div className="rounded-2xl bg-forest px-5 py-6 text-ivory sm:px-8 sm:py-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-terracotta-soft">
              VYORA Security Architecture
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold leading-tight sm:text-4xl">
              Defense-in-Depth for Ticketing &amp; Payments
            </h2>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {POSTER_PILLARS.map((pillar) => (
              <article
                key={pillar.code}
                data-testid="security-poster-card"
                className="flex min-w-0 flex-col rounded-2xl border border-forest/15 bg-ivory p-5 sm:p-6"
              >
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-terracotta-dark">
                  {pillar.code}
                </p>
                <h3 className="mt-3 break-words font-display text-xl font-semibold leading-snug text-forest sm:text-2xl">
                  {pillar.heading}
                </h3>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-forest-muted sm:text-sm">
                  {pillar.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="mt-6 rounded-2xl border border-forest/15 bg-sage-light p-5 sm:p-6">
            <h3 className="font-display text-xl font-semibold text-forest sm:text-2xl">
              04 · Access Control, Headers &amp; Data Privacy
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-forest sm:text-sm">
              <li>
                • Role-based enforcement (USER / ORGANIZER / ADMIN) verified server-side on every
                endpoint.
              </li>
              <li>
                • Booking ownership checks prevent unauthorized viewing, verification, or
                cancellation.
              </li>
              <li>
                • Strict CSP, X-Frame-Options: DENY, origin allowlists, Zod boundary validation, and
                secret redaction.
              </li>
            </ul>
            <p className="mt-4 text-xs text-forest-muted">
              Note: Engineering controls target OWASP ASVS Level 2 practices; no web system can be
              guaranteed unhackable.
            </p>
          </div>
        </div>
      </section>

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
        {[
          {
            icon: Lock,
            title: 'Session & Credential Security',
            points: [
              'Argon2id password hashing with per-password random salts.',
              'HttpOnly cookie sessions paired with CSRF verification and strict origin checks.',
              'Three consecutive failed sign-in attempts trigger an automatic 5-minute cooldown.',
            ],
          },
          {
            icon: CreditCard,
            title: 'Payment & Price Integrity',
            points: [
              'Ticket prices and final order totals are calculated exclusively on the server.',
              'Paid reservations require cryptographic payment signature verification before tickets issue.',
              'Unpaid, cancelled, or expired checkout holds automatically release seats.',
            ],
          },
          {
            icon: QrCode,
            title: 'Privacy-Preserving QR Passes',
            points: [
              'QR passes embed only an opaque signed verification URL with zero personal details.',
              'Single-use check-in prevents pass reuse, while cancelled and expired passes are blocked.',
            ],
          },
          {
            icon: ShieldCheck,
            title: 'Role Boundaries & Accountability',
            points: [
              'Strict separation between Member, Event Organizer, and Administrator permissions.',
              'Organizers can manage only their own assigned events; sensitive actions are audit-logged.',
            ],
          },
        ].map((card) => (
          <section
            key={card.title}
            className="min-w-0 rounded-2xl border border-forest/15 bg-ivory-50 p-6 shadow-card"
          >
            <card.icon className="h-6 w-6 text-terracotta-dark" />
            <h2 className="mt-3 break-words font-display text-2xl font-semibold text-forest">
              {card.title}
            </h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-forest-muted">
              {card.points.map((pt) => (
                <li key={pt}>• {pt}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
