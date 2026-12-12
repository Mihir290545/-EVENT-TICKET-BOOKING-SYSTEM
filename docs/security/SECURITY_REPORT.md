# VYORA — Security Assessment & Verification Report

> **Target Standard:** OWASP ASVS Level 2 engineering verification target (not a formal certification or claim that any software is "unhackable").

## 1. Security Controls Implemented & Verified

| Control | Implementation | Verification |
| :--- | :--- | :--- |
| **Password Hashing** | Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`) | `tests/unit/password.test.ts`, `tests/integration/auth.test.ts` |
| **JWT & Cookie Session Strategy** | 15m HS256 JWT access token + 7d rotating SHA-256 hashed DB refresh token; `HttpOnly`, `SameSite=Lax`, `Secure` (prod); zero `localStorage` token storage | `tests/integration/auth.test.ts`, Playwright `e2e/vyora.spec.ts` |
| **CSRF Protection** | Double-submit `vyora_csrf` cookie + `X-CSRF-Token` header + `Origin` validation on cookie-authenticated mutations | `tests/integration/auth.test.ts` (403 without CSRF, 200 with CSRF) |
| **Brute-Force Lockout** | 3 consecutive failed logins trigger a 5-minute cooldown; successful login resets counter; generic error responses; PostgreSQL `FOR UPDATE` + Redis sync | `tests/integration/lockout.test.ts`, Playwright lockout test |
| **Payment Integrity & Holds** | Razorpay order creation, server-side HMAC-SHA256 payment signature & webhook verification, `webhookEventId` idempotency, expiring `PENDING_PAYMENT` seat holds (`releaseExpiredPaymentHolds`), `/api/payments/test-authorize` disabled whenever live Razorpay keys exist | `tests/integration/payments.test.ts` |
| **RBAC & Organizer Isolation** | Public `/api/auth/register` hardcodes `USER` role and `.strict()` rejects `role` field; admin created via `prisma/seed-admin.ts`; backend enforces `requireRole('ADMIN')` and checks `organizer.userId === req.user.id` for `ORGANIZER` event/ticket management | `tests/integration/events.test.ts`, `organizers.test.ts`, `security.test.ts` |
| **IDOR Prevention** | `GET /api/bookings/me`, `GET /api/bookings/:id`, payment verification/failure endpoints, and `POST /api/bookings/:id/cancel` verify `booking.userId === req.user.id` | `tests/integration/bookings.test.ts`, `payments.test.ts` |
| **Customer Error Sanitization** | Backend error middleware masks internal database/infrastructure exceptions cleanly; customer UI copy audited so zero database/SQL engine names leak to end users | `src/middleware/error.middleware.ts`, `apps/frontend/src/` |
| **Price Manipulation & Mass Assignment** | `.strict()` Zod schemas reject extra fields (`ticketPrice`, `totalPrice`, `role`); server fetches authoritative `ticket_price_paise` from PostgreSQL inside `FOR UPDATE` transaction | `tests/unit/validators.test.ts`, `tests/integration/bookings.test.ts` |
| **SQL Injection Prevention** | Parameterized Prisma ORM queries and tagged `$queryRaw` templates only | `tests/security/security.test.ts` (`' OR 1=1 --`) |
| **Security Headers & CORS** | Helmet (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict CSP `frame-ancestors 'none'`, `object-src 'none'`), strict `ALLOWED_ORIGINS` CORS allowlist | `tests/security/security.test.ts` |
| **QR Token Security** | Opaque `v1.<uuid>.<contextDigest>.<hmac>` with `timingSafeEqual` and SHA-256 hash stored in DB; zero PII encoded; atomic `FOR UPDATE` single-use check-in | `tests/unit/tokens.test.ts`, `tests/integration/qr.test.ts` |
| **Least-Privilege Database Role** | Runtime connects as restricted role `vyora_app` (`NOSUPERUSER NOCREATEDB NOCREATEROLE`) | Verified via `apps/backend/.env` & PostgreSQL migration `20261212173800` |
| **Audit & Secret Redaction** | Pino logger & `AuditLog` redact `password`, `token`, `cookie`, `authorization`, `secret`; production errors mask stack traces | `src/utils/logger.ts`, `src/middleware/error.middleware.ts` |

---

## 2. Failure Resilience Testing

Verified in `apps/backend/tests/security/failure-resilience.test.ts` and `apps/backend/tests/integration/email.test.ts`:
- **PostgreSQL Unavailable:** `/api/ready` returns `503` without leaking connection strings; `/api/health` remains responsive.
- **Redis Unavailable:** Rate limiting falls back to in-memory store and login lockout falls back to authoritative PostgreSQL `login_security` row-locked state without disabling protection.
- **Email Provider Failure:** Booking transaction commits independently; background email queue retries up to 2 attempts and records `FAILED` status + error message in `notifications` table.
- **Invalid Environment Config:** Zod environment validator fails closed at boot rather than running with weak/missing secrets.

---

## 3. Dependency Audit (`npm audit --audit-level=high` & `--omit=dev`)

Ran `npm audit --audit-level=high` and `npm audit --omit=dev` across the monorepo (`2026-12-13`):
- **Full Workspace (`npm audit --audit-level=high`):** **12 advisories total (4 moderate, 6 high, 2 critical)** — critical advisories are inside `tinypool <=2.1.1` / `vitest` (dev-only test runner, never bundled in runtime production builds).
- **Production Runtime Only (`npm audit --omit=dev`):** **9 advisories total (3 moderate, 6 high, 0 critical)**.
- **Root Packages & Runtime Mitigations:**
  - `vitest` / `tinypool` / `@vitest/mocker` (dev-only test runner; not shipped in runtime production bundle).
  - `prisma` (`@prisma/config` -> `deepmerge-ts`, `effect` — CLI/migration tooling).
  - `swagger-jsdoc` (`glob` -> `minimatch` — parses only static route files configured server-side).
  - `nodemailer <=10.1.3` (runtime dependency; `fix --force` jumps to breaking v10.x). **Mitigation in VYORA:** `deliverEmailViaTransport` passes only server-generated text/HTML templates and normalized recipient emails (`z.string().email()`), never forwards raw user attachments/URLs, and never parses arbitrary inbound MIME.
  - `zod <4.6.6` (shared validation schema; upgrading requires breaking major bumps). **Mitigation in VYORA:** Express enforces `100kb` JSON payload limit (`express.json({ limit: '100kb' })`) and every array/string field in `packages/shared` has explicit `.max()` length bounds.
