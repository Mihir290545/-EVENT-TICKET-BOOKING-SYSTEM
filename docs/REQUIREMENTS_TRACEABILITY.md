# VYORA — Requirement Traceability Checklist

**Primary Source of Truth:** Incubyte `TDD Kata: Event Ticket Booking System` Assignment PDF  
**Secondary Specification:** Master Engineering Prompt (VYORA Editorial Luxury Platform)

> [!NOTE]
> Verification status starts as `Planned` and is updated only when implemented and verified with actual test/runtime evidence.

---

## 1. Mandatory Assignment PDF Requirements (Priority 1)

| Req ID | Source | Exact Requirement | Implementation Location | Related Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ-001` | PDF §1 | Backend built with Node.js / TypeScript + Express | `apps/backend/src/app.ts`, `server.ts` | `tests/integration/health.test.ts` | Planned |
| `REQ-002` | PDF §1 | Persistent non-in-memory database (PostgreSQL via Prisma) | `apps/backend/prisma/schema.prisma` | All integration tests against PostgreSQL | Planned |
| `REQ-003` | PDF §1 | `POST /api/auth/register` — User registration | `apps/backend/src/routes/auth.routes.ts` | `tests/integration/auth.test.ts` | Planned |
| `REQ-004` | PDF §1 | `POST /api/auth/login` — User login with JWT token auth | `apps/backend/src/routes/auth.routes.ts` | `tests/integration/auth.test.ts` | Planned |
| `REQ-005` | PDF §1 | JWT authentication protecting `/api/events*` and `/api/bookings*` | `apps/backend/src/middleware/auth.middleware.ts` | `tests/security/rbac-idor.test.ts` | Planned |
| `REQ-006` | PDF §1 | `POST /api/events` — Add a new event (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Planned |
| `REQ-007` | PDF §1 | `GET /api/events` — View list of all upcoming events (Protected) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Planned |
| `REQ-008` | PDF §1 | `GET /api/events/search` — Search by name, venue, category, date range, price range | `apps/backend/src/services/event.service.ts` | `tests/integration/events.test.ts` | Planned |
| `REQ-009` | PDF §1 | `PUT /api/events/:id` — Update event details (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Planned |
| `REQ-010` | PDF §1 | `DELETE /api/events/:id` — Delete/archive event (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Planned |
| `REQ-011` | PDF §1 | `POST /api/events/:id/add-seats` — Add seats `{ "seats": 50 }` (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Planned |
| `REQ-012` | PDF §1 | Event fields: unique ID, unique event code, name, venue, category, date/time, price, seats available | `apps/backend/prisma/schema.prisma` | `tests/unit/event.validation.test.ts` | Planned |
| `REQ-013` | PDF §1 | `POST /api/events/:id/book` — Book tickets `{ "tickets": 2 }`, decrease seats available | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Planned |
| `REQ-014` | PDF §1 | `GET /api/bookings/me` — View logged-in user's bookings | `apps/backend/src/routes/booking.routes.ts` | `tests/integration/bookings.test.ts` | Planned |
| `REQ-015` | PDF §1 | `POST /api/bookings/:id/cancel` — Cancel booking (owner only) | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Planned |
| `REQ-016` | PDF §1 Rule | Unique event code: reject duplicate code on create/update with clear error | `apps/backend/src/services/event.service.ts` | `tests/integration/events.test.ts` | Planned |
| `REQ-017` | PDF §1 Rule | Ticket count: whole integer >= 1 and <= seats available; reject invalid without mutating seats | `apps/backend/src/validators/booking.validator.ts`, `booking.service.ts` | `tests/integration/bookings.test.ts` | Planned |
| `REQ-018` | PDF §1 Rule | No past events: reject booking if event date/time has already passed | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Planned |
| `REQ-019` | PDF §1 Rule | Booking record stores user, event, ticket count, price snapshot, total price, timestamp, status (`CONFIRMED`/`CANCELLED`) | `apps/backend/prisma/schema.prisma`, `booking.service.ts` | `tests/integration/bookings.test.ts` | Planned |
| `REQ-020` | PDF §1 Rule | Cancellation: owner only, before event starts, restores seats once, cannot cancel twice | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Planned |
| `REQ-021` | PDF §2 | SPA built with React, TypeScript, HTML5, CSS3, Tailwind CSS | `apps/frontend/` | `apps/frontend/src/**/*.test.tsx`, Playwright | Planned |
| `REQ-022` | PDF §2 | User registration and login forms | `apps/frontend/src/pages/LoginPage.tsx`, `RegisterPage.tsx` | `e2e/auth.spec.ts` | Planned |
| `REQ-023` | PDF §2 | Dashboard/homepage displaying upcoming events + search & filters | `apps/frontend/src/pages/EventsPage.tsx`, `LandingPage.tsx` | `e2e/events.spec.ts` | Planned |
| `REQ-024` | PDF §2 | "Book" button + quantity selector; disabled if sold out or past | `apps/frontend/src/components/events/EventCard.tsx`, `BookingModal.tsx` | `e2e/booking.spec.ts` | Planned |
| `REQ-025` | PDF §2 | "My Bookings" page with "Cancel" button on eligible bookings | `apps/frontend/src/pages/MyBookingsPage.tsx` | `e2e/booking.spec.ts` | Planned |
| `REQ-026` | PDF §2 | Admin UI to add, update, delete events and add seats | `apps/frontend/src/pages/admin/*` | `e2e/admin.spec.ts` | Planned |
| `REQ-027` | PDF §3 | Genuine Red-Green-Refactor TDD workflow & descriptive Git commits | Git commit history | Vitest + Supertest + RTL + Playwright | Planned |
| `REQ-028` | PDF §4 | AI co-author trailer (`\n\n\nCo-authored-by: ...`) on AI-assisted commits | Git commit history | Git log verification | Planned |
| `REQ-029` | PDF §Deliverables | `prompts/` folder containing unedited, un-summarized AI conversation histories | `prompts/` | File inspection | Planned |
| `REQ-030` | PDF §Deliverables | `README.md` with setup instructions, screenshots, test report, and `My AI Usage` section | `README.md`, `docs/test-reports/`, `docs/screenshots/` | Manual inspection | Planned |

---

## 2. Extended Security, Reliability & Product Requirements (Priorities 2–4)

| Req ID | Source | Exact Requirement | Implementation Location | Related Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ-031` | Prompt §6 | Argon2id password hashing; public registration always assigns `USER` role | `apps/backend/src/utils/password.ts`, `auth.service.ts` | `tests/unit/password.test.ts`, `tests/security/auth-security.test.ts` | Planned |
| `REQ-032` | Prompt §6 | Admin provisioned server-side via CLI/seed using env vars (never hardcoded) | `apps/backend/prisma/seed-admin.ts` | Manual & seed verification | Planned |
| `REQ-033` | Prompt §6 | HttpOnly + SameSite cookies + CSRF protection + origin validation + `Bearer` API support; zero `localStorage` tokens | `apps/backend/src/middleware/csrf.middleware.ts`, `auth.middleware.ts`, `apps/frontend/src/services/api.ts` | `tests/security/csrf-cors.test.ts` | Planned |
| `REQ-034` | Prompt §6 | Refresh token rotation, logout revocation, user profile, password reset flow | `apps/backend/src/services/auth.service.ts` | `tests/integration/auth.test.ts` | Planned |
| `REQ-035` | Prompt §7 | Brute-force lockout: 3 consecutive failed logins -> 5-min cooldown; success resets; generic error; Redis + DB fallback | `apps/backend/src/services/lockout.service.ts` | `tests/integration/lockout.test.ts` | Planned |
| `REQ-036` | Prompt §9 | Server-side price manipulation protection (ignore/reject client price/total, fetch from PostgreSQL) | `apps/backend/src/services/booking.service.ts` | `tests/security/price-tampering.test.ts` | Planned |
| `REQ-037` | Prompt §9 | PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) preventing concurrent overselling | `apps/backend/src/services/booking.service.ts` | `tests/integration/concurrency.test.ts` | Planned |
| `REQ-038` | Prompt §13 | OWASP ASVS L2 controls: Zod validation, Helmet/CSP, CORS allowlist, audit logs, safe error masking | `apps/backend/src/middleware/*`, `services/audit.service.ts` | `tests/security/*` | Planned |
| `REQ-039` | Prompt §11 | Free-first async email notifications (Welcome, Booking, Cancel, Reset) with retry, idempotency, DB tracking, safe dev fallback | `apps/backend/src/services/email.service.ts`, `jobs/email.queue.ts` | `tests/integration/email.test.ts` | Planned |
| `REQ-040` | Prompt §12 | Open-source QR code ticket generation (opaque HMAC/random token, no PII) & server-side QR verification/check-in + camera/manual scanner | `apps/backend/src/services/ticket.service.ts`, `apps/frontend/src/pages/admin/ScannerPage.tsx` | `tests/integration/qr.test.ts`, `e2e/qr.spec.ts` | Planned |
| `REQ-041` | Prompt §2,15 | VYORA Editorial Luxury UI (`#F4F0E7`, `#193B32`, `#E76D52`, `#D9E1D6`), responsive 360px–1440px+, WCAG 2.2 AA | `apps/frontend/src/styles/`, `components/`, `pages/` | `e2e/responsive.spec.ts` | Planned |
| `REQ-042` | Prompt §14 | Health/readiness endpoints, structured logging, graceful shutdown, Redis caching/rate-limit + k6 load tests | `apps/backend/src/routes/health.routes.ts`, `tests/perf/` | `tests/perf/login-load.js` | Planned |
