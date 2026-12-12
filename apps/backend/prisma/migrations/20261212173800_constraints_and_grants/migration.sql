-- Enforce positive capacities, non-negative prices, valid seat bounds, and positive ticket counts at the PostgreSQL layer.
ALTER TABLE "events"
  ADD CONSTRAINT "events_ticket_price_non_negative" CHECK ("ticket_price_paise" >= 0),
  ADD CONSTRAINT "events_total_capacity_positive" CHECK ("total_capacity" >= 1),
  ADD CONSTRAINT "events_seats_available_bounds" CHECK ("seats_available" >= 0 AND "seats_available" <= "total_capacity");

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_ticket_count_positive" CHECK ("ticket_count" >= 1),
  ADD CONSTRAINT "bookings_unit_price_non_negative" CHECK ("unit_price_paise" >= 0),
  ADD CONSTRAINT "bookings_total_price_non_negative" CHECK ("total_price_paise" >= 0);

-- Grant least-privilege runtime permissions to restricted non-superuser role vyora_app if present.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vyora_app') THEN
    GRANT USAGE ON SCHEMA public TO vyora_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO vyora_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vyora_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO vyora_app;
  END IF;
END $$;
