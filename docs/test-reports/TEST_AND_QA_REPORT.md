# VYORA — Test, Browser QA, Responsive & Performance Report

**Verification Date:** 2026-12-12  
**Database Engine:** PostgreSQL 16.13 (`vyora_test` & `vyora_dev`, runtime role `vyora_app`)  
**Browser Engine:** Google Chrome via Playwright (`e2e/vyora.spec.ts`)  
**Load Test Tool:** Grafana `k6` v2.4.0

---

## 1. Automated Test Suite Results

### Backend (`npm run test --workspace=@vyora/backend`)
- **Result:** **11 test files passed (11), 34 tests passed (34), 0 failures** (22.77s)
- Coverage of critical business & security rules:
  - `tests/unit/validators.test.ts` (5 tests): Zod strict schema checks, role injection rejection, price-tampering rejection, code/email normalization.
  - `tests/unit/password.test.ts` (2 tests): Argon2id hash generation & verification.
  - `tests/unit/tokens.test.ts` (3 tests): JWT signing/verification, opaque token SHA-256 hashing, HMAC QR payload signature & tamper rejection.
  - `tests/integration/auth.test.ts` (5 tests): Registration, duplicate 409, role escalation blocked, HttpOnly cookie + Bearer dual auth, CSRF enforcement (`403` without header, `200` with), refresh rotation, logout, forgot-password generic response.
  - `tests/integration/lockout.test.ts` (2 tests): 1st/2nd/3rd failure -> 5-minute cooldown (`429`), 4th attempt blocked during cooldown even with valid password, post-cooldown reset, concurrent wrong-password attempts.
  - `tests/integration/events.test.ts` (3 tests): Protected `GET /api/events*` (`401` unauthenticated), ADMIN-only create/update/delete/add-seats, unique `eventCode` (`409`), multi-criteria search (category, venue, price range).
  - `tests/integration/bookings.test.ts` (4 tests): Server-side price calculation & price-tamper rejection (`400`), 8 concurrent bookings on 3 seats -> exactly 3 succeed and 5 get `409` (0 oversold), past-event rejection (`400`), owner-only cancel (`403` IDOR block) + concurrent double-cancel -> exact-once seat restoration (`200` + `409`).
  - `tests/integration/qr.test.ts` (2 tests): Opaque zero-PII QR generation, ADMIN-only check-in, replay rejection (`409`), invalid token rejection (`400`), cancelled ticket rejection (`409`).
  - `tests/integration/email.test.ts` (1 test): Booking succeeds (`201`) even when SMTP transport fails; `FAILED` notification + error recorded in PostgreSQL.
  - `tests/security/security.test.ts` (4 tests): Helmet CSP/`X-Frame-Options: DENY`/`nosniff`, strict CORS allowlist, invalid JWT `401` with zero stack leak, SQLi payload in search, non-admin blocked on `/api/admin/audit-logs`.
  - `tests/security/failure-resilience.test.ts` (3 tests): Fail-closed env validation, `/api/ready` `503` on DB failure without credential leak, DB lockout fallback when Redis unavailable.

### Frontend (`npm run test --workspace=@vyora/frontend`)
- **Result:** **1 test file passed (1), 3 tests passed (3), 0 failures** (3.04s)
- `src/pages/App.test.tsx`: Landing editorial CTA rendering, login form validation errors, disabled booking button on sold-out event.

### Monorepo Lint & Build (`npm run lint && npm run build`)
- `eslint apps packages`: **0 errors, 0 warnings**
- `tsc -p tsconfig.json` (`@vyora/shared`, `@vyora/backend`, `@vyora/frontend`) + `vite build`: **All 3 workspaces built cleanly**.

---

## 2. Real Browser QA & Responsive Verification (Playwright + Chrome)

**Command:** `npm run test:e2e`  
**Result:** **4/4 E2E tests passed in 19.6s** against live Vite (`http://localhost:5173`), Express API (`http://localhost:4000`), and PostgreSQL 16 (`vyora_dev`).

1. **Customer E2E Flow:** Registered new user -> verified redirect to `/events` -> filtered by `CONCERT` -> opened event detail -> booked 2 tickets via confirmation modal -> verified 2 rendered QR pass PNGs -> navigated to `My Bookings` -> cancelled reservation -> verified `CANCELLED` status and `window.localStorage` has `0` keys.
2. **Negative Lockout Flow:** Registered user -> signed out -> entered wrong password 3 times -> verified inline backend 5-minute cooldown alert displayed on the 3rd failed attempt.
3. **Admin & QR Check-In Flow:** Signed in as provisioned admin -> created new event -> added `+15` seats (`25/25` -> `40/40`) -> booked ticket -> checked in via `/admin/scanner` -> verified replay of the same ticket code rejected (`already checked in`) -> verified invalid code `VYR-FAKE-9999` rejected -> archived test event cleanly.
4. **Responsive Viewport Matrix (Zero Horizontal Overflow Verified):**
   - `360x800` — Pass (0px overflow)
   - `375x812` — Pass (0px overflow + mobile nav drawer verified)
   - `390x844` — Pass (0px overflow)
   - `768x1024` — Pass (0px overflow)
   - `1024x768` — Pass (0px overflow)
   - `1440x900` — Pass (0px overflow)

### Captured Visual & Video Evidence
- Screenshots: `docs/screenshots/01-landing-desktop.png` through `09-mobile-375px.png`
- Real Chrome Session Video Recording: [vyora-qa-session.webm](file:///d:/EVENT%20TICKET%20BOOKING%20SYSTEM/docs/test-reports/videos/vyora-qa-session.webm) (717,845 bytes)

---

## 3. Performance Load Testing (`k6` v2.4.0)

**Environment:** Local Windows host (single Node.js API process + local PostgreSQL 16.13, Redis disabled -> DB fallback active).

### Scenario A — 1,000 req/min Sustained Login Rate (`apps/backend/tests/perf/login-throughput.js`)
- **Configuration:** `constant-arrival-rate`, `1000` req/min (`16.67` iters/s), `30s` duration, `25-80` VUs (`500` total requests).
- **Results:**
  - `checks_succeeded`: **100.00% (500/500)** (all responses `401` or `429`, zero `5xx`)
  - `http_req_duration`: `avg = 14.04ms`, `med = 1.73ms`, `p(90) = 3.12ms`, `p(95) = 202.4ms`, `max = 221.68ms`
  - **Observation:** The first 30 requests per minute from localhost executed Argon2id timing-equalized verification (~200ms CPU-bound hash); the remaining 470 requests were safely deflected in `< 3ms` by the IP login rate limiter (`429 IP_RATE_LIMITED`), protecting PostgreSQL and CPU from brute-force/DoS saturation.

### Scenario B — Concurrent Login Stress Burst (`apps/backend/tests/perf/concurrent-login-stress.js`)
- **Configuration:** `100` concurrent VUs × `10` iterations = `1,000` burst requests (`maxDuration: 60s`).
- **Results:**
  - Completed `1,000` iterations in **0.3s** (`3,277.97 req/s`)
  - `checks_succeeded`: **100.00% (1,000/1,000)** (`status < 500`, zero server errors or crashes)
  - `http_req_duration`: `avg = 25.97ms`, `med = 26.21ms`, `p(90) = 30.72ms`, `p(95) = 34.21ms`, `max = 87.01ms`
  - **Limitation Note:** These figures reflect single-node localhost throughput with rate-limit defense active from one client IP; production capacity depends on target hosting CPU/memory, horizontal instances, and distributed Redis.
