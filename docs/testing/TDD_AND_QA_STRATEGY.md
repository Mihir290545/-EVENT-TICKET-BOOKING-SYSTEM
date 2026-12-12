# VYORA — TDD Sequence, QA Strategy & Deployment Strategy

## 1. Red-Green-Refactor TDD Development Sequence

Every backend feature follows **Red -> Green -> Refactor -> Commit**:

1. **Phase 1 — Foundation & DB Schema:**
   - Initialize npm workspaces (`apps/backend`, `apps/frontend`, `packages/shared`).
   - Provision local PostgreSQL (`vyora_dev`, `vyora_test`) + restricted app user.
   - Write Prisma schema, run initial migration, verify DB constraints.
2. **Phase 2 — Auth & Brute-Force Security (TDD):**
   - *Red:* Write unit tests for password hashing & Zod validators, integration tests for `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`, `/api/auth/refresh`, `/api/auth/forgot-password`, `/api/auth/reset-password`, and 3-attempt / 5-min lockout (including Redis-down fallback and concurrent logins).
   - *Green:* Implement auth + lockout + CSRF + rate limiters.
   - *Refactor & Commit.*
3. **Phase 3 — Events & Admin Management (TDD):**
   - *Red:* Write tests for admin-only `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`, unique `eventCode`, protected `GET /api/events` & `GET /api/events/search` (name, venue, category, date range, price range, pagination, sorting), and audit logging of price/event changes.
   - *Green & Refactor & Commit.*
4. **Phase 4 — Transactional Booking, Price Integrity & Concurrency (TDD):**
   - *Red:* Write tests for `POST /api/events/:id/book`, ticket count validation, past-event rejection, price-tampering rejection, concurrent booking race condition (e.g., 10 simultaneous requests for 3 seats -> max 3 booked, 0 oversold), `GET /api/bookings/me`, `POST /api/bookings/:id/cancel` (owner-only, past-event check, exact-once seat restore, concurrent double-cancel).
   - *Green & Refactor & Commit.*
5. **Phase 5 — QR Tickets & Async Email Module (TDD):**
   - *Red:* Write tests for opaque QR generation, zero PII in QR payload, server-side `POST /api/tickets/verify`, replay/cancelled rejection, and async email notification queue + DB status tracking + provider failure resilience.
   - *Green & Refactor & Commit.*
6. **Phase 6 — Frontend VYORA Editorial Luxury SPA:**
   - Implement design system (`#F4F0E7`, `#193B32`, `#E76D52`, `#D9E1D6`), accessible components, all customer & admin pages, QR ticket display & camera/manual scanner, and React Testing Library component/page tests.
7. **Phase 7 — E2E Browser QA, Security Testing & Performance (k6):**
   - Run Playwright against live local frontend + backend + PostgreSQL: positive flows, negative flows, mobile/desktop responsive checks (`360px` to `1440px`), capture real screenshots and `.webm` video recordings.
   - Run deliberately induced failure tests (DB unavailable, Redis unavailable, email provider failure, invalid JWT, price tampering).
   - Run k6 load tests (login throughput & concurrent stress test) and record real metrics.

---

## 2. QA Strategy

- **Unit Tests (Vitest):** Validation schemas, password hashing, QR crypto signing, price math, error formatting.
- **Integration Tests (Vitest + Supertest + Real PostgreSQL):** Full HTTP lifecycle with isolated test DB reset between suites.
- **Security Tests:** IDOR, RBAC escalation, mass assignment, price manipulation, CSRF enforcement, XSS/SQLi payload handling, brute-force lockout.
- **Frontend Tests (Vitest + React Testing Library):** Forms, disabled booking states, error banners, role-gated UI behavior.
- **Browser QA (Playwright + Real Chromium):** End-to-end user journeys, negative tests, viewport matrix (`360x800`, `375x812`, `390x844`, `768x1024`, `1024x768`, `1440x900`), zero horizontal overflow checks, real video recording and screenshots.
- **Load Testing (k6):** Documented runs with real latency percentiles (`p95`, `p99`), error rate, and local hardware constraints.

---

## 3. Zero-Cost (₹0) Deployment Strategy

- **Target Architecture:**
  - **Frontend:** Static SPA build (`apps/frontend/dist`) deployable to Vercel, Netlify, or Cloudflare Pages (Free Tier).
  - **Backend API:** Node.js service (`apps/backend/dist`) deployable to Render (Free Web Service) or Railway/Fly/Koyeb free tier, configured with HTTPS, `ALLOWED_ORIGINS`, `DATABASE_URL`, and optional `REDIS_URL`.
  - **PostgreSQL:** Neon or Supabase Free Tier PostgreSQL with SSL (`sslmode=require`) and non-superuser app role where supported.
  - **Redis:** Upstash Redis Free Tier (or safe PostgreSQL fallback if unconfigured).
  - **Email:** Resend/Brevo free tier (verified sender domain limits documented) or safe SMTP/Ethereal preview transport when unconfigured.
- **Verification Rule:** Deployment URLs and live tests are only reported if actually deployed and tested in a live browser; otherwise exact local verification + deployment-ready configs (`render.yaml`, `vercel.json`, `.env.example`, `docker-compose.yml`) are provided and marked clearly.
