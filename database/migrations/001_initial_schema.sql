-- 001_initial_schema.sql
-- PostgreSQL 17 initial migration for ANC Insurance Platform

BEGIN;

-- Enum types
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'insurance_category') THEN
        CREATE TYPE insurance_category AS ENUM ('PA', 'Travel', 'Health');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
        CREATE TYPE order_status AS ENUM ('placed_order', 'paid', 'policy_issued', 'cancelled');
    END IF;
END
$$;

-- Insurers
CREATE TABLE IF NOT EXISTS insurers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR UNIQUE NOT NULL,
    name VARCHAR NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insurance plans
CREATE TABLE IF NOT EXISTS insurance_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    insurer_id UUID NOT NULL REFERENCES insurers(id),
    category insurance_category NOT NULL,
    code VARCHAR UNIQUE NOT NULL,
    name VARCHAR NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Coverages master table
CREATE TABLE IF NOT EXISTS coverages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR UNIQUE NOT NULL,
    name VARCHAR NOT NULL,
    description TEXT NOT NULL DEFAULT ''
);

-- Plan-to-coverage mapping with sum insured
CREATE TABLE IF NOT EXISTS plan_coverages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES insurance_plans(id) ON DELETE CASCADE,
    coverage_id UUID NOT NULL REFERENCES coverages(id) ON DELETE CASCADE,
    sum_insured NUMERIC(12, 2) NOT NULL CHECK (sum_insured >= 0),
    unit_label VARCHAR NOT NULL DEFAULT 'บาท',
    UNIQUE (plan_id, coverage_id)
);

-- Age-based premium tiers per plan
CREATE TABLE IF NOT EXISTS plan_premium_tiers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES insurance_plans(id) ON DELETE CASCADE,
    min_age INT NOT NULL CHECK (min_age >= 0),
    max_age INT NOT NULL CHECK (max_age >= min_age),
    premium_amount NUMERIC(12, 2) NOT NULL CHECK (premium_amount > 0)
);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR UNIQUE NOT NULL,
    status order_status NOT NULL DEFAULT 'placed_order',
    buyer_full_name VARCHAR NOT NULL,
    buyer_email VARCHAR NOT NULL,
    buyer_phone VARCHAR NOT NULL,
    buyer_shipping_address TEXT NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    ordered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at TIMESTAMPTZ,
    policy_issued_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ
);

-- Insured persons (deduplicated by Thai national ID)
CREATE TABLE IF NOT EXISTS insured_persons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    national_id VARCHAR(13) UNIQUE NOT NULL,
    full_name VARCHAR NOT NULL,
    date_of_birth DATE NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Order plans (snapshot of selected plan at purchase time)
CREATE TABLE IF NOT EXISTS order_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES insurance_plans(id),
    plan_name_snapshot VARCHAR NOT NULL,
    insurer_name_snapshot VARCHAR NOT NULL,
    category_snapshot insurance_category NOT NULL,
    subtotal_amount NUMERIC(12, 2) NOT NULL CHECK (subtotal_amount >= 0),
    UNIQUE (order_id, plan_id)
);

-- Order insured persons (snapshot of insured person & calculated premium at purchase time)
CREATE TABLE IF NOT EXISTS order_insured_persons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_plan_id UUID NOT NULL REFERENCES order_plans(id) ON DELETE CASCADE,
    insured_person_id UUID NOT NULL REFERENCES insured_persons(id),
    national_id_snapshot VARCHAR(13) NOT NULL,
    full_name_snapshot VARCHAR NOT NULL,
    date_of_birth_snapshot DATE NOT NULL,
    age_at_purchase INT NOT NULL CHECK (age_at_purchase >= 0),
    premium_amount_snapshot NUMERIC(12, 2) NOT NULL CHECK (premium_amount_snapshot >= 0),
    UNIQUE (order_plan_id, insured_person_id)
);

-- Indexes on foreign keys and query filters
CREATE INDEX IF NOT EXISTS idx_insurance_plans_insurer_id ON insurance_plans (insurer_id);
CREATE INDEX IF NOT EXISTS idx_insurance_plans_category ON insurance_plans (category);
CREATE INDEX IF NOT EXISTS idx_insurance_plans_is_active ON insurance_plans (is_active);

CREATE INDEX IF NOT EXISTS idx_plan_coverages_plan_id ON plan_coverages (plan_id);
CREATE INDEX IF NOT EXISTS idx_plan_coverages_coverage_id ON plan_coverages (coverage_id);

CREATE INDEX IF NOT EXISTS idx_plan_premium_tiers_plan_id ON plan_premium_tiers (plan_id);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_ordered_at ON orders (ordered_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_plans_order_id ON order_plans (order_id);
CREATE INDEX IF NOT EXISTS idx_order_plans_plan_id ON order_plans (plan_id);

CREATE INDEX IF NOT EXISTS idx_order_insured_persons_order_plan_id ON order_insured_persons (order_plan_id);
CREATE INDEX IF NOT EXISTS idx_order_insured_persons_insured_person_id ON order_insured_persons (insured_person_id);

COMMIT;
