# VYORA — Requirement Traceability Checklist

**Primary Source of Truth:** Incubyte `TDD Kata: Event Ticket Booking System` Assignment PDF  
**Secondary Specification:** Master Engineering Prompt (VYORA Editorial Luxury Platform)

---

## 1. Mandatory Assignment PDF Requirements (Priority 1)

| Req ID | Source | Exact Requirement | Implementation Location | Related Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ-001` | PDF §1 | Backend built with Node.js / TypeScript + Express | `apps/backend/src/app.ts`, `server.ts` | `tests/security/security.test.ts` | Verified |
| `REQ-002` | PDF §1 | Persistent non-in-memory database (PostgreSQL via Prisma) | `apps/backend/prisma/schema.prisma`, `migrations/` | All 11 backend suites | Verified |
| `REQ-003` | PDF §1 | `POST /api/auth/register` — User registration | `apps/backend/src/routes/auth.routes.ts` | `tests/integration/auth.test.ts` | Verified |
| `REQ-004` | PDF §1 | `POST /api/auth/login` — User login with JWT token auth | `apps/backend/src/routes/auth.routes.ts` | `tests/integration/auth.test.ts` | Verified |
| `REQ-005` | PDF §1 | JWT authentication protecting `/api/events*` and `/api/bookings*` | `apps/backend/src/middleware/auth.middleware.ts` | `tests/integration/events.test.ts`, `security.test.ts` | Verified |
| `REQ-006` | PDF §1 | `POST /api/events` — Add a new event (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Verified |
| `REQ-007` | PDF §1 | `GET /api/events` — View list of all upcoming events (Protected) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Verified |
| `REQ-008` | PDF §1 | `GET /api/events/search` — Search by name, venue, category, date range, price range | `apps/backend/src/services/event.service.ts` | `tests/integration/events.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-009` | PDF §1 | `PUT /api/events/:id` — Update event details (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts` | Verified |
| `REQ-010` | PDF §1 | `DELETE /api/events/:id` — Archive/delete event (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-011` | PDF §1 | `POST /api/events/:id/add-seats` — Add seats `{ "seats": 50 }` (Admin only) | `apps/backend/src/routes/event.routes.ts` | `tests/integration/events.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-012` | PDF §1 | Event fields: unique ID, unique event code, name, venue, category, date/time, price, seats available | `apps/backend/prisma/schema.prisma` | `tests/unit/validators.test.ts` | Verified |
| `REQ-013` | PDF §1 | `POST /api/events/:id/book` (plus `POST /api/bookings/initiate`) — Book tickets `{ "tickets": 2 }`, decrease/hold seats | `apps/backend/src/services/booking.service.ts`, `payment.service.ts` | `tests/integration/bookings.test.ts`, `payments.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-014` | PDF §1 | `GET /api/bookings/me` — View logged-in user's bookings | `apps/backend/src/routes/booking.routes.ts` | `tests/integration/bookings.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-015` | PDF §1 | `POST /api/bookings/:id/cancel` — Cancel booking (owner only) | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-016` | PDF §1 Rule | Unique event code: reject duplicate code on create/update with clear error | `apps/backend/src/services/event.service.ts` | `tests/integration/events.test.ts` | Verified |
| `REQ-017` | PDF §1 Rule | Ticket count: whole integer >= 1 and <= seats available; reject invalid without mutating seats | `packages/shared/src/index.ts`, `booking.service.ts` | `tests/integration/bookings.test.ts` | Verified |
| `REQ-018` | PDF §1 Rule | No past events: reject booking if event date/time has already passed | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Verified |
| `REQ-019` | PDF §1 Rule | Booking record stores user, event, ticket count, price snapshot, total price, timestamp, status | `apps/backend/prisma/schema.prisma`, `booking.service.ts` | `tests/integration/bookings.test.ts` | Verified |
| `REQ-020` | PDF §1 Rule | Cancellation: owner only, before event starts, restores seats once, cannot cancel twice | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Verified |
| `REQ-021` | PDF §2 | SPA built with React, TypeScript, HTML5, CSS3, Tailwind CSS | `apps/frontend/` | `App.test.tsx`, `e2e/vyora.spec.ts` | Verified |
| `REQ-022` | PDF §2 | User registration and login forms | `apps/frontend/src/pages/AuthPages.tsx` | `App.test.tsx`, `e2e/vyora.spec.ts` | Verified |
| `REQ-023` | PDF §2 | Dashboard/homepage displaying upcoming events + search & filters | `apps/frontend/src/pages/EventsPage.tsx`, `LandingPage.tsx` | `e2e/vyora.spec.ts` | Verified |
| `REQ-024` | PDF §2 | "Book" button + quantity selector; disabled if sold out or past | `apps/frontend/src/pages/EventDetailPage.tsx` | `App.test.tsx`, `e2e/vyora.spec.ts` | Verified |
| `REQ-025` | PDF §2 | "My Bookings" page with "Cancel" button on eligible bookings | `apps/frontend/src/pages/MyBookingsPage.tsx` | `e2e/vyora.spec.ts` | Verified |
| `REQ-026` | PDF §2 | Admin UI to add, update, delete events and add seats | `apps/frontend/src/pages/AdminStudioPage.tsx` | `e2e/vyora.spec.ts` | Verified |
| `REQ-027` | PDF §3 | Genuine Red-Green-Refactor TDD workflow & descriptive Git commits | Git commit history | Vitest + Supertest + RTL + Playwright | Verified |
| `REQ-028` | PDF §4 | AI co-author trailer (`Co-authored-by:`) on AI-assisted commits | Git commit history | `git log` inspection | Verified |
| `REQ-029` | PDF §Deliverables | `prompts/` folder containing unedited AI conversation histories | `prompts/` | File inspection | Verified |
| `REQ-030` | PDF §Deliverables | `README.md` with setup instructions, screenshots, test report, and `My AI Usage` section | `README.md`, `docs/test-reports/`, `docs/screenshots/` | Manual inspection | Verified |

---

## 2. Extended Security, Reliability & Product Requirements (Priorities 2–4)

| Req ID | Source | Exact Requirement | Implementation Location | Related Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ-031` | Prompt §6 | Argon2id password hashing; public registration always assigns `USER` role | `apps/backend/src/utils/password.ts`, `auth.service.ts` | `tests/unit/password.test.ts`, `auth.test.ts` | Verified |
| `REQ-032` | Prompt §6 | Admin provisioned server-side via CLI/seed using env vars (never hardcoded) | `apps/backend/prisma/seed-admin.ts` | Executed against `vyora_dev` | Verified |
| `REQ-033` | Prompt §6 | HttpOnly + SameSite cookies + CSRF protection + origin validation + `Bearer` API support; zero `localStorage` tokens | `apps/backend/src/middleware/csrf.middleware.ts`, `apps/frontend/src/services/api.ts` | `tests/integration/auth.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-034` | Prompt §6 | Refresh token rotation, logout revocation, user profile, password reset flow | `apps/backend/src/services/auth.service.ts`, `AccountPage.tsx` | `tests/integration/auth.test.ts` | Verified |
| `REQ-035` | Prompt §7 | Brute-force lockout: 3 consecutive failed logins -> 5-min cooldown; success resets; Redis + DB fallback | `apps/backend/src/services/lockout.service.ts` | `tests/integration/lockout.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-036` | Prompt §9 | Server-side price manipulation protection | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Verified |
| `REQ-037` | Prompt §9 | PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) preventing concurrent overselling | `apps/backend/src/services/booking.service.ts` | `tests/integration/bookings.test.ts` | Verified |
| `REQ-038` | Prompt §13 | OWASP ASVS L2 controls: Zod validation, Helmet/CSP, CORS allowlist, audit logs, safe error masking | `apps/backend/src/middleware/*`, `audit.service.ts` | `tests/security/*` | Verified |
| `REQ-039` | Prompt §11 | Free-first async email notifications with retry, idempotency, DB tracking, safe dev fallback | `apps/backend/src/services/email.service.ts`, `jobs/email.queue.ts` | `tests/integration/email.test.ts` | Verified |
| `REQ-040` | Prompt §12 | Open-source QR generation (zero PII) & server-side QR check-in + camera/manual scanner | `apps/backend/src/services/ticket.service.ts`, `ScannerPage.tsx` | `tests/integration/qr.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-041` | Prompt §2,15 | VYORA Editorial Luxury UI (`#F4F0E7`, `#193B32`, `#E76D52`, `#D9E1D6`), responsive 360px–1440px+ | `apps/frontend/src/styles/`, `components/`, `pages/` | `e2e/vyora.spec.ts` | Verified |
| `REQ-042` | Prompt §14,20 | Health/readiness, k6 load testing, CI workflow, deployment configs | `health.routes.ts`, `tests/perf/`, `.github/workflows/ci.yml`, `DEPLOYMENT_GUIDE.md` | `k6`, `failure-resilience.test.ts` | Local Verified / Cloud Deploy Pending User Credentials |
| `REQ-043` | Redesign §5–7 | Fixed event booking flow (`Details -> Quantity -> Attendee -> Payment -> Confirmation -> Pass`), initial 40/40 seats integrity, removal of hardcoded 20-ticket cap | `apps/frontend/src/pages/EventDetailPage.tsx`, `CheckoutPage.tsx`, `packages/shared/src/index.ts`, `payment.service.ts` | `tests/integration/seats-and-quantity.test.ts`, `e2e/vyora.spec.ts` | Verified |
| `REQ-044` | Redesign §8–9 | Attendee details (`attendeeName`, `attendeePhone`, `attendeeEmail`), Razorpay order/HMAC signature verification/webhook idempotency, free event pass-through & signed `TEST_MODE` | `apps/backend/src/services/payment.service.ts`, `routes/payment.routes.ts`, `CheckoutPage.tsx` | `tests/integration/payments.test.ts`, `e2e/vyora.spec.ts` | Verified (Test Mode; Live Keys Optional) |
| `REQ-045` | Redesign §10–15 | Event Organizer profiles & ownership RBAC, Profile header dropdown, Password visibility toggle, Mobile QR verification URL (`/verify-ticket`), Swagger UI link, Security Poster card containment, clean customer errors | `organizer.service.ts`, `AppLayout.tsx`, `PasswordInput.tsx`, `OrganizerPages.tsx`, `VerifyTicketPage.tsx`, `SecurityPage.tsx` | `tests/integration/organizers.test.ts`, `App.test.tsx`, `e2e/vyora.spec.ts` | Verified |
