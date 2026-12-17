-- 002_order_status_timestamps.sql
-- Incremental migration: add status lifecycle timestamps to orders table
-- (Matches ensureSchema() in backend/src/db.ts for existing databases)

BEGIN;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS policy_issued_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_orders_paid_at ON orders (paid_at DESC);

COMMIT;
