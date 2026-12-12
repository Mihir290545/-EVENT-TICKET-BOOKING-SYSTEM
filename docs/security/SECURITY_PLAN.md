# VYORA — Security Plan (OWASP ASVS Level 2 Target)

> **Important Note:** OWASP ASVS Level 2 is used as our engineering verification target, not as a formal compliance certification or claim that the software is "unhackable."

## 1. Threat Model & Controls

| Threat / Area | Control | Implementation |
| :--- | :--- | :--- |
| **Password Storage** | Argon2id (`argon2` library) with memoryCost >= 64 MiB, timeCost >= 3 | `src/utils/password.ts` |
| **Authentication** | Short-lived JWT access tokens (15m) + rotating DB-backed opaque refresh tokens (7d) hashed with SHA-256; HttpOnly cookies (`SameSite=Lax`, `Secure` in prod) + `Bearer` API support | `src/services/auth.service.ts`, `src/middleware/auth.middleware.ts` |
| **No `localStorage` Secrets** | Browser SPA never reads or stores access/refresh tokens in `localStorage` or `sessionStorage` | `apps/frontend/src/services/api.ts` |
| **CSRF Protection** | Double-submit `vyora_csrf` cookie + `X-CSRF-Token` header required on cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`), plus `Origin` validation | `src/middleware/csrf.middleware.ts` |
| **Brute-Force Lockout** | 3 consecutive failed logins -> 5-minute account cooldown (`locked_until`); successful login resets counter; generic error message (`Invalid email or password`) during normal failures & safe generic lockout message without revealing password validity; IP + account rate limiting via Redis with PostgreSQL fallback | `src/services/lockout.service.ts`, `src/middleware/rateLimit.middleware.ts` |
| **RBAC & Privilege Escalation** | Public `/api/auth/register` hardcodes `role = 'USER'` and ignores any client-supplied role; admin routes enforce `requireRole('ADMIN')` server-side; admin created only via server-side script from env config | `src/middleware/auth.middleware.ts`, `prisma/seed-admin.ts` |
| **IDOR Prevention** | `GET /api/bookings/me`, `GET /api/bookings/:id`, and `POST /api/bookings/:id/cancel` scope queries/checks strictly to `req.user.id` | `src/services/booking.service.ts` |
| **Price Manipulation & Mass Assignment** | Strict Zod schemas strip/reject unknown fields (`ticketPrice`, `totalPrice`, `role`, `seatsAvailable`); server fetches authoritative `ticket_price_paise` from PostgreSQL inside `FOR UPDATE` transaction | `src/validators/*.ts`, `src/services/booking.service.ts` |
| **SQL Injection** | Parameterized Prisma queries and tagged `$queryRaw` only (no string interpolation) | `src/repositories/*.ts` |
| **XSS & Headers** | React JSX escaping (no `dangerouslySetInnerHTML`), Helmet security headers, strict Content-Security-Policy (`frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY` | `src/app.ts` |
| **QR Token Security** | Opaque 256-bit random token signed/bound with HMAC-SHA256; only SHA-256 hash stored in DB; zero PII (no email/name/password) encoded in QR payload; server-side atomic check-in prevents replay | `src/services/ticket.service.ts` |
| **Logging Hygiene** | Structured logger redacts `password`, `authorization`, `cookie`, `token`, `secret` fields; production error handler suppresses stack traces and Prisma internals | `src/utils/logger.ts`, `src/middleware/error.middleware.ts` |
| **Dependency Security** | `npm audit` run in CI and documented in Security Report | `.github/workflows/ci.yml` |
