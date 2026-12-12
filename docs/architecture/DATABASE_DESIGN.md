# VYORA — PostgreSQL Database Design

PostgreSQL is the **single authoritative source of truth** for users, events, seat inventory, bookings, QR tickets, security lockouts, audit logs, and notifications. Redis is never used as the primary store for bookings or seat counts.

## 1. Entity-Relationship Overview

- `users` (1) ──< (N) `bookings`
- `events` (1) ──< (N) `bookings`
- `bookings` (1) ──< (N) `ticket_instances`
- `users` (1) ──< (1) `login_security`
- `users` (1) ──< (N) `refresh_tokens`
- `users` (1) ──< (N) `password_reset_tokens`
- `users` (1) ──< (N) `notifications`
- `users` (1) ──< (N) `audit_logs`

---

## 2. Tables, Columns & Constraints

### `users`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | PK, default `gen_random_uuid()` |
| `name` | `VARCHAR(120)` | NOT NULL |
| `email` | `VARCHAR(255)` | NOT NULL, UNIQUE (stored normalized lowercase) |
| `password_hash` | `TEXT` | NOT NULL (Argon2id) |
| `role` | `Role` (`USER`, `ADMIN`) | NOT NULL, default `'USER'` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, auto-updated |

### `events`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `event_code` | `VARCHAR(64)` | NOT NULL, UNIQUE (partial/canonical uppercase code) |
| `name` | `VARCHAR(180)` | NOT NULL |
| `description` | `TEXT` | NOT NULL |
| `venue` | `VARCHAR(200)` | NOT NULL |
| `category` | `EventCategory` | `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `WORKSHOP`, `FESTIVAL`, `OTHER` |
| `event_date` | `TIMESTAMPTZ` | NOT NULL |
| `ticket_price_paise` | `INTEGER` | NOT NULL, `CHECK (ticket_price_paise >= 0)` (integer currency subunit to avoid float drift) |
| `total_capacity` | `INTEGER` | NOT NULL, `CHECK (total_capacity >= 1)` |
| `seats_available` | `INTEGER` | NOT NULL, `CHECK (seats_available >= 0 AND seats_available <= total_capacity)` |
| `image_url` | `TEXT` | NULLABLE |
| `status` | `EventStatus` | `ACTIVE`, `ARCHIVED`, default `'ACTIVE'` |
| `deleted_at` | `TIMESTAMPTZ` | NULLABLE |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

*Indexes:* `(status, event_date)`, `(category, event_date)`, `(ticket_price_paise)`, `event_code`.

### `bookings`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `booking_reference` | `VARCHAR(32)` | NOT NULL, UNIQUE |
| `user_id` | `UUID` | FK -> `users.id` (ON DELETE RESTRICT) |
| `event_id` | `UUID` | FK -> `events.id` (ON DELETE RESTRICT) |
| `ticket_count` | `INTEGER` | NOT NULL, `CHECK (ticket_count >= 1)` |
| `unit_price_paise` | `INTEGER` | NOT NULL, `CHECK (unit_price_paise >= 0)` (price snapshot at booking) |
| `total_price_paise` | `INTEGER` | NOT NULL, `CHECK (total_price_paise >= 0)` |
| `status` | `BookingStatus` | `CONFIRMED`, `CANCELLED`, default `'CONFIRMED'` |
| `booked_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |
| `cancelled_at` | `TIMESTAMPTZ` | NULLABLE |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

*Indexes:* `(user_id, booked_at DESC)`, `(event_id, status)`.

### `ticket_instances` (QR Tickets)
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `booking_id` | `UUID` | FK -> `bookings.id` (ON DELETE CASCADE) |
| `event_id` | `UUID` | FK -> `events.id` (ON DELETE RESTRICT) |
| `ticket_code` | `VARCHAR(32)` | NOT NULL, UNIQUE (human-readable fallback e.g. `VYR-XXXX-XXXX`) |
| `qr_token_hash` | `CHAR(64)` | NOT NULL, UNIQUE (SHA-256 of opaque signed/random verification token; never stores PII) |
| `status` | `TicketStatus` | `VALID`, `USED`, `CANCELLED`, default `'VALID'` |
| `checked_in_at` | `TIMESTAMPTZ` | NULLABLE |
| `checked_in_by` | `UUID` | NULLABLE, FK -> `users.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |

### `login_security`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | UNIQUE, FK -> `users.id` (ON DELETE CASCADE) |
| `failed_attempts` | `INTEGER` | NOT NULL, default `0` |
| `last_failed_at` | `TIMESTAMPTZ` | NULLABLE |
| `locked_until` | `TIMESTAMPTZ` | NULLABLE |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

### `refresh_tokens`, `password_reset_tokens`, `notifications`, `audit_logs`
- `refresh_tokens`: `id`, `user_id`, `token_hash` (SHA-256, UNIQUE), `expires_at`, `revoked_at`, `ip_address`, `user_agent`, `created_at`.
- `password_reset_tokens`: `id`, `user_id`, `token_hash` (SHA-256, UNIQUE), `expires_at`, `used_at`, `created_at`.
- `notifications`: `id`, `user_id`, `booking_id` (nullable), `type` (`WELCOME`, `BOOKING_CONFIRMED`, `BOOKING_CANCELLED`, `PASSWORD_RESET`), `recipient_email`, `subject`, `status` (`PENDING`, `SENT`, `FAILED`, `PREVIEW_ONLY`), `attempts`, `idempotency_key` (UNIQUE), `provider_message_id`, `preview_url`, `last_error`, `created_at`, `sent_at`.
- `audit_logs`: `id`, `actor_user_id` (nullable), `action`, `entity_type`, `entity_id`, `metadata` (`JSONB`, redacted of secrets/passwords/tokens), `ip_address`, `created_at`.

---

## 3. Concurrency & Integrity Guarantees

1. **Booking (`POST /api/events/:id/book`):**
   Executes inside `prisma.$transaction(..., { isolationLevel: 'ReadCommitted' })`:
   - Locks the event row with `SELECT id, ticket_price_paise, seats_available, event_date, status, deleted_at FROM events WHERE id = $1::uuid FOR UPDATE`.
   - Verifies `status = 'ACTIVE'`, `deleted_at IS NULL`, `event_date > NOW()`, and `seats_available >= ticketCount`.
   - Computes `totalPricePaise = event.ticket_price_paise * ticketCount` exclusively on the server.
   - Performs atomic decrement `UPDATE events SET seats_available = seats_available - $1 WHERE id = $2::uuid AND seats_available >= $1`.
   - Inserts `Booking` + `N` `TicketInstance` rows with unique opaque QR tokens.
   - Any failure rolls back the entire transaction cleanly.

2. **Cancellation (`POST /api/bookings/:id/cancel`):**
   Executes inside `prisma.$transaction`:
   - Locks booking row (`SELECT ... FROM bookings WHERE id = $1::uuid FOR UPDATE`).
   - Checks ownership (`booking.user_id === req.user.id`), checks `booking.status === 'CONFIRMED'`, locks & checks `event.event_date > NOW()`.
   - Updates `bookings.status = 'CANCELLED'`, `cancelled_at = NOW()`, updates associated `ticket_instances.status = 'CANCELLED'`, and restores `events.seats_available = seats_available + booking.ticket_count`.
   - Concurrent double-cancellation requests serialize on `FOR UPDATE`; the second request sees `status === 'CANCELLED'` and returns `409 Conflict`, ensuring seats are restored **at most once**.

3. **Least-Privilege PostgreSQL Account:**
   - Migrations run under an admin/migration role when needed, while the running application connects as a restricted non-superuser PostgreSQL role (`vyora_app`) granted `SELECT, INSERT, UPDATE, DELETE` on application tables only (`NOSUPERUSER NOCREATEDB NOCREATEROLE`).
