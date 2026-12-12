# VYORA — Architecture Plan & Decisions

## 1. System Overview

**VYORA** is a full-stack Event Discovery and Ticket Booking Platform engineered for correctness, concurrency safety, security, and editorial visual craft. It is structured as a TypeScript monorepo containing a React SPA frontend, an Express.js REST API backend, a shared contract package, PostgreSQL as the authoritative database via Prisma ORM, and optional Redis for distributed rate limiting and caching with automatic PostgreSQL fallbacks.

```
+-------------------------------------------------------------------+
|                     VYORA React SPA (Vite)                        |
|  Editorial Luxury UI | React Router | RHF + Zod | QR Scanner/View |
+---------------------------------+---------------------------------+
                                  | HTTPS / JSON (HttpOnly Cookies + CSRF + Bearer)
                                  v
+-------------------------------------------------------------------+
|                  Express.js REST API (TypeScript)                 |
|  Helmet/CSP -> CORS -> RateLimit -> Auth -> CSRF -> Zod -> Routes |
|  Controllers -> Services -> Repositories / Prisma Transactions    |
|  Background Job Dispatcher (In-Process Async Queue / Redis-ready) |
+-------------------+---------------------------+-------------------+
                    |                           |
                    v                           v
+-------------------------------+   +-------------------------------+
|    PostgreSQL (Authoritative) |   |   Redis (Optional / Shared)   |
|  - Users, Events, Bookings    |   |  - Distributed Rate Limiting  |
|  - TicketInstances (QR)       |   |  - Brute-force Counters       |
|  - LoginSecurity, AuditLogs   |   |  - Public Cache / Ephemeral   |
|  - Notifications, Tokens      |   |  (DB fallback if unavailable) |
+-------------------------------+   +-------------------------------+
```

---

## 2. Conflict Resolution: Assignment PDF vs. Master Prompt

### Conflict 1: Authentication on `GET /api/events` and `GET /api/events/search`
- **Assignment PDF (Page 1):** Lists `GET /api/events` and `GET /api/events/search` explicitly under **`Events (Protected)`** alongside `POST /api/events`, `PUT /api/events/:id`, and `DELETE /api/events/:id`.
- **Master Prompt (Sections 10 & 14):** Describes a public Landing page, Explore events page, and caching for public event data.
- **Architectural Decision (Follow Assignment PDF):**
  1. Per Section 1 (*"follow the assignment for mandatory assessment requirements and explain the conflict before making architectural decisions"*), **`GET /api/events`, `GET /api/events/search`, and `GET /api/events/:id` WILL require a valid JWT (`401 Unauthorized` if missing/invalid)**.
  2. The frontend Landing Page (`/`) renders an editorial VYORA showcase (brand narrative, category highlights, architecture of experiences, and clear Sign In / Create Account entry points without fake data or static event mocks). Once authenticated, users are routed seamlessly to `/events` (Explore Events) where live upcoming events, search, filters, and booking controls load from the protected API.
  3. If an unauthenticated visitor navigates directly to `/events`, the app prompts them cleanly to sign in or register rather than silently failing or rendering fake mock events.

### Conflict 2: JWT Token Transport (`Authorization: Bearer` vs. `HttpOnly` Cookies)
- **Assignment PDF:** Requires JWT authentication on API endpoints.
- **Master Prompt (Section 6):** Prohibits storing tokens in `localStorage` and requires `HttpOnly`, `SameSite`, `Secure` (prod) cookies + CSRF protection if cookies are used.
- **Architectural Decision (Dual Transport, Cookie-First Browser):**
  1. `POST /api/auth/login` and `POST /api/auth/register` set `vyora_access` (15m TTL) and `vyora_refresh` (7d TTL) as `HttpOnly`, `SameSite=Lax` (`Strict`/`None` configurable for cross-site prod with `Secure=true`) cookies, plus a readable `vyora_csrf` token cookie for double-submit CSRF validation.
  2. They also return `{ user, accessToken }` in the JSON body for stateless API clients (Swagger UI, Supertest, curl), while the **React frontend strictly discards/never stores tokens in `localStorage` or `sessionStorage`** and authenticates via `credentials: 'include'` + `X-CSRF-Token` header.
  3. Backend `authenticate` middleware accepts either a verified `vyora_access` cookie (enforcing CSRF on state-changing requests) OR an `Authorization: Bearer <jwt>` header.

### Conflict 3: Event Deletion vs. Historical Booking Integrity
- **Assignment PDF:** `DELETE /api/events/:id` (Admin only).
- **Master Prompt (Section 8):** *"Handle historical bookings safely when an event is deleted. Preserve booking history and document the chosen deletion/archive strategy."*
- **Architectural Decision (Soft Delete / Archive via `deletedAt` + Status):**
  1. `DELETE /api/events/:id` sets `deletedAt = NOW()` and `status = 'ARCHIVED'` inside a transaction instead of physically deleting rows referenced by `bookings` and `ticket_instances`.
  2. Archived events are excluded from `GET /api/events`, `GET /api/events/search`, and new bookings (`404` / `410` on book attempt), while users' `GET /api/bookings/me` and historical `AuditLog` entries remain 100% intact with original event name, code, and price snapshots.
  3. An AuditLog entry (`EVENT_DELETED`) is recorded with the admin ID and timestamp.

---

## 3. Monorepo Folder Structure

```text
vyora/  (d:\EVENT TICKET BOOKING SYSTEM)
├── apps/
│   ├── backend/
│   │   ├── prisma/
│   │   │   ├── migrations/
│   │   │   ├── schema.prisma
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── config/          # Env validation (Zod), DB, Redis, Swagger
│   │   │   ├── controllers/     # Thin HTTP request/response handlers
│   │   │   ├── errors/          # AppError hierarchy & error codes
│   │   │   ├── jobs/            # Async email job dispatcher & retry runner
│   │   │   ├── middleware/      # Auth, RBAC, CSRF, rate limit, error handler
│   │   │   ├── repositories/    # Prisma data-access layer
│   │   │   ├── routes/          # Express routers + OpenAPI annotations
│   │   │   ├── services/        # Business logic (Auth, Lockout, Event, Booking, QR, Email, Audit)
│   │   │   ├── types/           # Express Request augmentation & domain types
│   │   │   ├── utils/           # Argon2id, JWT, QR crypto, logger
│   │   │   ├── validators/      # Zod schemas for all API inputs
│   │   │   ├── app.ts
│   │   │   └── server.ts
│   │   └── tests/
│   │       ├── unit/
│   │       ├── integration/
│   │       ├── security/
│   │       └── perf/            # k6 scripts
│   └── frontend/
│       └── src/
│           ├── components/      # Design system UI + layout + domain components
│           ├── context/         # AuthContext, Toast/NotificationContext
│           ├── hooks/           # Custom hooks (useDebounce, useEvents, etc.)
│           ├── layouts/         # EditorialLayout, AdminLayout
│           ├── pages/           # Customer & Admin pages
│           ├── routes/          # ProtectedRoute, AdminRoute
│           ├── schemas/         # Frontend Zod forms matching shared contracts
│           ├── services/        # Fetch API client (credentials: include + CSRF)
│           ├── styles/          # Tailwind CSS + VYORA editorial theme tokens
│           ├── types/
│           └── utils/
├── packages/
│   └── shared/                  # Shared constants, enums, Zod primitives
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── security/
│   ├── testing/
│   ├── screenshots/
│   └── test-reports/
├── prompts/                     # Unedited AI chat history exports
├── e2e/                         # Playwright E2E + responsive tests
├── .github/workflows/           # CI pipeline (lint, typecheck, test, audit)
├── .env.example
├── docker-compose.yml           # Optional local PostgreSQL + Redis stack
├── package.json                 # npm workspaces root
└── README.md
```

---

## 4. Deadline-Aware Implementation Priorities

1. **Priority 1 (Mandatory Core):** Monorepo setup, PostgreSQL + Prisma schema & migrations, Auth (register/login/JWT/cookies/Argon2id), Admin RBAC, Events CRUD + Search + Add Seats, Transactional Booking (`SELECT FOR UPDATE`, price integrity, past-event check) & Cancellation (owner-only, exact-once seat restore), VYORA React SPA (all mandatory customer + admin flows), genuine Red-Green-Refactor TDD tests, Git history with AI trailers, `prompts/`, `README.md`.
2. **Priority 2 (Security & Reliability):** 3-attempt / 5-minute login lockout (Redis + PostgreSQL fallback), CSRF + CORS + Helmet/CSP, Audit logs, DB check constraints, restricted DB role, security test suite & report.
3. **Priority 3 (Extended Features):** Open-source QR code generation (`qrcode`) + camera/manual verification (`html5-qrcode`), async email notification module (`nodemailer` with Ethereal/SMTP + DB tracking + retries), password reset flow, admin audit & notification views.
4. **Priority 4 (Advanced Engineering):** Swagger/OpenAPI docs (`/api/docs`), k6 load test suite, Playwright browser + responsive (360px–1440px) suite with real screenshots/video, GitHub Actions CI, zero-cost deployment configuration.
