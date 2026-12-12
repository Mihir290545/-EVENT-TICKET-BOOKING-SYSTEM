# VYORA — Event Discovery & Ticket Booking Platform

**Incubyte TDD Kata Assessment** — A full-stack, security-first Event Discovery and Ticket Booking Platform designed with an Editorial Luxury aesthetic (`#F4F0E7` warm ivory, `#193B32` forest green, `#E76D52` terracotta, `#D9E1D6` soft sage).

---

## Project Overview & Problem Statement

Event ticketing platforms fail when inventory races allow overselling, client-manipulated payloads alter ticket prices, or stale QR codes allow duplicate venue entry. **VYORA** solves these problems using **PostgreSQL as the single authoritative source of truth**, `SELECT ... FOR UPDATE` row-level transactions for bookings and cancellations, server-side price calculations, Argon2id + HttpOnly/CSRF session security, a 3-failure/5-minute login cooldown, asynchronous email notifications, and HMAC-signed opaque QR passes.

---

## Key Features

- **Authentication & Security:** User registration (`USER` role enforced), Argon2id password hashing, dual JWT transport (HttpOnly/SameSite cookies + CSRF token for browser SPA; `Authorization: Bearer` for stateless API clients), accessible password show/hide controls, refresh token rotation, password reset flow, and **3 consecutive failed logins → 5-minute cooldown** (Redis-synced with PostgreSQL fallback).
- **Event Management, Organizers & Discovery:** Role-based Event Organizer profiles (`/organizers/:id`), dedicated Organizer Studio (`/organizer` scoped strictly to assigned events), Admin-only organizer creation/event CRUD/seat expansion (`add-seats`) and history-preserving archival (`DELETE /api/events/:id`). Protected upcoming event listing and multi-criteria search (name, venue, category, date range, price range, pagination, sorting).
- **Transactional Checkout, Attendee Capture & Payment Integrity:** Multi-step flow (`Details → Ticket Quantity → Attendee Info → Summary → Payment → Confirmation`), no hardcoded 20-ticket cap (`MAX_TICKETS_PER_BOOKING` unset defaults to full available seats), server-side price lookup (`ticket_price_paise * tickets`), Razorpay Orders & Checkout integration with HMAC-SHA256 payment signature + idempotent webhook verification (plus signed `TEST_MODE` simulation when keys are omitted), instant pass-through for free events, expiring `PENDING_PAYMENT` seat holds with automatic reaper release, and owner-only exact-once cancellation.
- **Digital QR Passes & Mobile Lens Verification:** Zero-PII opaque mobile HTTPS verification URLs (`/verify-ticket?token=<signedToken>`) encoded cleanly in `qrcode` PNGs, lookup endpoint (`GET /api/tickets/lookup`), and atomic server-side single-use check-in (`POST /api/tickets/verify`) with camera scanning (`html5-qrcode`) and manual ticket-code fallback.
- **Async Email Notifications:** Independent background notification queue (`nodemailer`) supporting SMTP or safe local Ethereal/preview fallback, retry limits, idempotency keys, and PostgreSQL delivery status tracking (`notifications`).
- **Editorial Header, Swagger & Trust Architecture:** Profile avatar dropdown menu (Profile, My Bookings, Account Settings, Studio, Sign Out), dedicated Trust & Security Architecture page (`/security`) with interactive Swagger CTA, and live OpenAPI 3.0.3 documentation (`/api/docs`).

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, React Hook Form, Zod, `lucide-react`, `html5-qrcode`.
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, PostgreSQL 16, Zod, Argon2 (`argon2`), JWT (`jsonwebtoken`), `helmet`, `cors`, `express-rate-limit`, `ioredis`, `nodemailer`, `qrcode`, `pino`, `swagger-ui-express`.
- **Testing & QA:** Vitest, Supertest, React Testing Library, Playwright (real Chrome + video), Grafana `k6`, ESLint, Prettier, `npm audit`.

---

## Architecture & Database Design

- Monorepo workspaces:
  - `packages/shared` — Shared Zod validation schemas, enums, and currency formatting helpers.
  - `apps/backend` — Layered Express REST API (`routes` → `controllers` → `services` → Prisma/PostgreSQL + `jobs`).
  - `apps/frontend` — Responsive VYORA Editorial Luxury SPA (`pages`, `components`, `layouts`, `context`, `services`).
  - `docs/` — Architecture Decision Records (`ARCHITECTURE_PLAN.md`), Schema (`DATABASE_DESIGN.md`), Security Plan & Report (`SECURITY_PLAN.md`, `SECURITY_REPORT.md`), Deployment Guide (`DEPLOYMENT_GUIDE.md`), Traceability (`REQUIREMENTS_TRACEABILITY.md`), Test Report (`TEST_AND_QA_REPORT.md`), Screenshots, and QA Video.
  - `prompts/` — Unedited AI session conversation history.

### Conflict Resolution Summary (Assignment PDF vs. Extended Prompt)
Per the assignment specification, `GET /api/events`, `GET /api/events/search`, and `GET /api/events/:id` are strictly JWT-protected (`Events (Protected)` in the PDF). Unauthenticated visitors view the VYORA editorial landing showcase at `/` and sign in or register before accessing live calendar endpoints. Full details are documented in [ARCHITECTURE_PLAN.md](docs/architecture/ARCHITECTURE_PLAN.md).

---

## API Documentation & Trust Center

Interactive OpenAPI 3.0.3 / Swagger documentation and architecture references are accessible directly from the UI navigation and backend server:
- Swagger UI: `GET http://localhost:4000/api/docs` (linked from Footer & Trust Center)
- Trust & Security Architecture Poster: `GET http://localhost:5173/security`
- Liveness & Readiness: `GET http://localhost:4000/api/health` and `GET http://localhost:4000/api/ready`

---

## Local Setup & Running Instructions

### Prerequisites
- Node.js 22+ and npm 10+
- PostgreSQL 16+ (local installation or `docker compose up -d`)
- Optional: Redis 7+ (falls back safely to PostgreSQL when unavailable)

### 1. Install Dependencies & Build Shared Package
```bash
npm install
npm run build --workspace=@vyora/shared
```

### 2. Configure Environment Variables
Copy `.env.example` to `apps/backend/.env` and provide strong random secrets and PostgreSQL credentials:
```bash
cp .env.example apps/backend/.env
```
Ensure `vyora_dev` and `vyora_test` databases exist and runtime role `vyora_app` is created (or adjust `DATABASE_URL` / `TEST_DATABASE_URL`).

### 3. Apply Database Migrations & Seed Data
```bash
npm run prisma:generate --workspace=@vyora/backend
npx --workspace=@vyora/backend prisma migrate deploy
npm run seed:admin --workspace=@vyora/backend
npm run seed:events --workspace=@vyora/backend
```

### 4. Run Application Locally
```bash
npm run dev
```
- Frontend SPA: `http://localhost:5173`
- Backend REST API: `http://localhost:4000/api`

---

## Running Tests

```bash
# Backend unit, integration, concurrency, QR, email, and security tests (against vyora_test PostgreSQL)
npm run test:backend

# Frontend React Testing Library suite
npm run test:frontend

# Full-stack Playwright browser E2E + responsive matrix (requires running API + Vite dev server)
npm run test:e2e

# ESLint & full monorepo build
npm run lint
npm run build
```

---

## Screenshots & QA Video Evidence

| Landing Page (Desktop) | Explore & Search Events |
| :---: | :---: |
| ![Landing](docs/screenshots/01-landing-desktop.png) | ![Explore](docs/screenshots/02-events-explore.png) |

| Event Detail & Booking | Digital QR Passes |
| :---: | :---: |
| ![Event Detail](docs/screenshots/03-event-detail.png) | ![QR Passes](docs/screenshots/04-booking-qr-passes.png) |

| Admin Studio | Checkout & Attendee Details |
| :---: | :---: |
| ![Admin Studio](docs/screenshots/07-admin-studio.png) | ![Checkout](docs/screenshots/11-checkout-attendee.png) |

| Trust & Security Poster (Desktop) | Security Poster (375px) & Mobile QR Verify |
| :---: | :---: |
| ![Security Poster](docs/screenshots/10-security-poster.png) | ![Mobile Verify](docs/screenshots/12-mobile-qr-verify.png) |

- Real Chrome QA Session Recording: [vyora-qa-session.webm](docs/test-reports/videos/vyora-qa-session.webm)
- Full Test, Responsive & `k6` Report: [TEST_AND_QA_REPORT.md](docs/test-reports/TEST_AND_QA_REPORT.md)

---

## Security Features

- **Argon2id** password hashing (`64 MiB` memory cost, `t=3`)
- **Zero `localStorage` tokens** (`HttpOnly` + `SameSite` cookies + double-submit `X-CSRF-Token` + `Origin` allowlist)
- **3-strike / 5-minute login cooldown** enforced atomically in PostgreSQL (`FOR UPDATE`)
- **Row-locked transactional booking & exact-once cancellation** (`SELECT ... FOR UPDATE`)
- **Server-side pricing** & `.strict()` Zod mass-assignment rejection
- **Helmet security headers** (`X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`)
- **Audit logging & secret redaction** (see [SECURITY_REPORT.md](docs/security/SECURITY_REPORT.md))

---

## Test Results Summary

- **Backend (`vitest` + `supertest` + PostgreSQL 16):** **14 test files passed, 40/40 tests passed**
- **Frontend (`vitest` + React Testing Library):** **1 test file passed, 5/5 tests passed**
- **Playwright Browser E2E + Responsive (`360px`–`1440px` + card containment):** **4/4 scenarios passed**
- **`k6` Load Tests (localhost):** 1,000 req/min throughput (`500/500` checks passed, `p90 = 2.14ms`, `p95 = 154.75ms`) & 100-VU concurrent burst (`1,000/1,000` checks passed in `1.6s` at `611.24 req/s`, `0` 5xx errors)
- **Dependency Audit (`npm audit`):** `12` advisories total (`4 moderate, 6 high, 2 critical` in dev-only `vitest`/`tinypool`); runtime-only `--omit=dev` has `9` advisories (`0 critical`), documented with mitigations in [SECURITY_REPORT.md](docs/security/SECURITY_REPORT.md)

---

## Known Limitations & Live Deployment Status

- **Live Cloud Deployment:** Verified end-to-end locally against PostgreSQL 16.13 and Chrome; external free-tier deployment (Vercel/Render/Neon) requires account credentials and is documented step-by-step in [DEPLOYMENT_GUIDE.md](docs/deployment/DEPLOYMENT_GUIDE.md).
- **Razorpay Live vs Test Mode:** Real Razorpay Checkout & Webhook signature verification are fully wired in the backend and frontend; local/CI runs without merchant API keys use signed HMAC `TEST_MODE` (`/api/payments/test-authorize`, auto-disabled once `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are provided). Live merchant capture has not been executed because merchant keys were not configured in this sandbox.
- **Redis Local Availability:** Local Windows development ran without a Redis daemon, exercising the authoritative PostgreSQL fallback for brute-force lockout and in-memory rate limiting. Multi-instance horizontal scaling requires provisioning `REDIS_URL`.
- **Email Delivery:** Runs with safe preview/test transport unless `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` are configured with a verified sender domain.
- **QR Camera Scanning:** Headless Chrome lacks a physical webcam, so automated E2E tested `/verify-ticket?token=...` deep-link verification and manual fallback check-in, while camera initialization and permission error fallback were wired via `html5-qrcode`. Local `http://localhost` QR links work cleanly in Chrome/Playwright; live smartphone Google Lens scanning across devices requires deploying to a public `HTTPS` `FRONTEND_URL`.

---

## My AI Usage

### AI Tools Used
- **Google Antigravity IDE (Gemini agentic coding assistant):** Used across planning, backend/frontend scaffolding, TDD test creation, debugging, browser QA automation, and documentation.

### How AI Was Used & Tasks Assisted
- **Planning & Conflict Analysis:** Used AI to map the Incubyte PDF requirements against extended security and UX goals into a requirement traceability matrix and explicit architectural decisions (such as keeping `/api/events` JWT-protected per the PDF).
- **Backend TDD & Security:** Drafted Zod schemas, Prisma models/migrations, Argon2id/JWT/QR utilities, row-locked booking/cancellation services, and Supertest integration tests following Red-Green-Refactor.
- **Frontend VYORA UI:** Built the `#F4F0E7` / `#193B32` / `#E76D52` / `#D9E1D6` editorial design system, customer pages, admin studio, and QR gate scanner.
- **QA & Load Testing:** Generated Playwright E2E/responsive tests and Grafana `k6` scripts, then executed them locally against real PostgreSQL and Chrome.

### Review, Verification & Issues Caught
AI-generated code was never accepted blindly; every layer was verified against real compilers, PostgreSQL, and Chrome:
1. Caught and fixed an unhandled `PrismaClientKnownRequestError (P2025)` race condition in the async email queue when integration tests reset the database between runs.
2. Diagnosed and resolved a `dotenv` `#` inline-comment truncation bug in local `seed:admin` configuration.
3. Caught invalid nested `<button>`-inside-`<Link>` HTML5 markup via Playwright strict accessibility locator checks and refactored `Button.tsx` to export `buttonClasses` for semantic `<Link>` styling.
4. Discovered an E2E category-filter race and duplicate test data via Playwright failure traces and visual screenshot inspection, then fixed `EventImage` eager loading and test cleanup.
5. Visually inspected `10-security-poster.png` and discovered an SVG single-line `<text>` heading overflowing across card borders (`"Argon2id + HttpOnly Cookies"`); replaced the raster/SVG embed on `/security` with a semantic Tailwind multi-column grid (`min-w-0`, `break-words`) plus Playwright bounding-box containment checks across `360px`–`1440px`.
6. Caught PostgreSQL `55P04` enum-commit ordering errors during migration deployment and split enum extensions into a preceding migration file so both `vyora_dev` and `vyora_test` migrate cleanly from scratch.

### Reflection & Impact on Workflow
Using AI accelerated boilerplate creation (Prisma schema, Tailwind design tokens, test scaffolding) while freeing time to focus on critical concurrency invariants (`SELECT ... FOR UPDATE`), CSRF/cookie security boundaries, and real browser QA. Requiring Red-Green-Refactor execution and real tool verification kept the workflow disciplined and caught subtle integration bugs early.
