# VYORA — Deployment, Email Provider & Backup Guide (₹0 Free-First Architecture)

## 1. Separate Frontend & Backend Deployment Architecture

VYORA separates static frontend hosting from the Node.js API and PostgreSQL database:
- **Frontend (`apps/frontend`):** Static Vite SPA (`npm run build --workspace=@vyora/frontend` -> `apps/frontend/dist`) deployable to **Vercel** or **Netlify** (Free Tier). Set `VITE_API_BASE_URL` to your HTTPS backend API URL (e.g., `https://vyora-api.onrender.com/api`).
- **Backend (`apps/backend`):** Node.js Express TypeScript service (`npm run build --workspace=@vyora/backend` -> `node dist/server.js`) deployable to **Render** Free Web Service (or Railway/Koyeb).
- **Database:** **Neon** or **Supabase** Free Tier PostgreSQL with `sslmode=require`.
- **Redis (Optional):** **Upstash** Free Tier Redis (`REDIS_URL`). If omitted or unavailable, VYORA automatically enforces rate limits in-process and brute-force lockout authoritatively in PostgreSQL.

### Production Environment Checklist
- Generate distinct 64-char random hex secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `QR_SIGNING_SECRET`.
- Set `NODE_ENV=production`, `COOKIE_SECURE=true`, and `COOKIE_SAME_SITE=none` (if frontend and backend are on different domains) or `lax` (if behind a shared domain/reverse proxy).
- Set `ALLOWED_ORIGINS` strictly to your deployed HTTPS frontend origin(s) (never `*`), and `FRONTEND_URL` to your deployed SPA URL (so QR mobile verification links resolve to `https://<your-domain>/verify-ticket?token=...`).
- **Razorpay Test / Live Configuration:** Leave `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` unset ONLY for local sandboxed HMAC `TEST_MODE` simulation (`/api/payments/test-authorize` is automatically disabled whenever Razorpay keys are configured). Set `RAZORPAY_KEY_ID` (`rzp_test_...` or `rzp_live_...`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in production/staging to enable real Razorpay Orders API, Checkout modal verification, and webhook signature checks. Set `MAX_TICKETS_PER_BOOKING` only if an explicit per-order cap is desired (blank defaults to available seats).
- Run `npx --workspace=@vyora/backend prisma migrate deploy` during release before starting `node dist/server.js`.
- Provision the initial `ADMIN` user via `npm run seed:admin --workspace=@vyora/backend` using secure server-side environment variables.

---

## 2. Email Provider Evaluation & Free-Tier Limitations

Per project requirements, no paid email plan is purchased and no unlimited free delivery is assumed:
- **Resend / Brevo Free Tier (Production Option):**
  - *Resend Free Tier:* ~3,000 emails/month (100/day). Sending to arbitrary external recipients requires verifying a custom sender domain (`DNS TXT/DKIM`). Without a verified domain, delivery is restricted to the account owner's verified email address.
  - *Brevo Free Tier:* ~300 emails/day via SMTP relay using a verified sender address.
- **Default Unconfigured Behavior (Development/Assessment Mode):**
  - When `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are unset, VYORA uses `nodemailer` Ethereal preview/JSON transport cleanly.
  - Bookings and registrations **never fail** if email delivery fails; all attempts, preview URLs, and errors are recorded in the PostgreSQL `notifications` table.

---

## 3. PostgreSQL Backup & Restore Procedures

- **Automated / Manual Logical Backup:**
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner --file="vyora-backup-$(date +%F).dump"
  ```
- **Verify & Restore into Clean Database:**
  ```bash
  pg_restore --dbname="$TARGET_DATABASE_URL" --clean --if-exists --no-owner vyora-backup-YYYY-MM-DD.dump
  ```
- **Backup Protection:** Store backups encrypted at rest (provider-managed KMS/AES-256 or age/GPG encrypted archives) outside the Git repository and never commit `.dump` or `.sql` snapshots containing user PII.
