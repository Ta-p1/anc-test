# Database Design & Documentation — ANC Insurance

เอกสารนี้อธิบายการออกแบบฐานข้อมูล PostgreSQL 17 ของระบบ **ANC Insurance** ครอบคลุม Entity-Relationship Diagram (ER Diagram), ความสัมพันธ์ระหว่างตาราง (1:N และ M:N), การออกแบบ Junction Table, Constraints และ Indexes ที่รองรับ Endpoint ต่างๆ รวมถึง Migration Script และ Seed Data ที่ใช้งานได้จริง

---

## 1. ER Diagram

```mermaid
erDiagram
    insurers {
        UUID id PK
        VARCHAR code UK
        VARCHAR name
        TIMESTAMPTZ created_at
    }

    insurance_plans {
        UUID id PK
        UUID insurer_id FK
        insurance_category category
        VARCHAR code UK
        VARCHAR name
        TEXT description
        BOOLEAN is_active
        TIMESTAMPTZ created_at
    }

    coverages {
        UUID id PK
        VARCHAR code UK
        VARCHAR name
        TEXT description
    }

    plan_coverages {
        UUID id PK
        UUID plan_id FK
        UUID coverage_id FK
        NUMERIC sum_insured
        VARCHAR unit_label
    }

    plan_premium_tiers {
        UUID id PK
        UUID plan_id FK
        INT min_age
        INT max_age
        NUMERIC premium_amount
    }

    orders {
        UUID id PK
        VARCHAR order_number UK
        order_status status
        VARCHAR buyer_full_name
        VARCHAR buyer_email
        VARCHAR buyer_phone
        TEXT buyer_shipping_address
        NUMERIC total_amount
        TIMESTAMPTZ ordered_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ paid_at
        TIMESTAMPTZ policy_issued_at
        TIMESTAMPTZ cancelled_at
    }

    insured_persons {
        UUID id PK
        VARCHAR national_id UK
        VARCHAR full_name
        DATE date_of_birth
        TIMESTAMPTZ updated_at
    }

    order_plans {
        UUID id PK
        UUID order_id FK
        UUID plan_id FK
        VARCHAR plan_name_snapshot
        VARCHAR insurer_name_snapshot
        insurance_category category_snapshot
        NUMERIC subtotal_amount
    }

    order_insured_persons {
        UUID id PK
        UUID order_plan_id FK
        UUID insured_person_id FK
        VARCHAR national_id_snapshot
        VARCHAR full_name_snapshot
        DATE date_of_birth_snapshot
        INT age_at_purchase
        NUMERIC premium_amount_snapshot
    }

    insurers ||--o{ insurance_plans : "offers"
    insurance_plans ||--o{ plan_premium_tiers : "has_tiers"
    insurance_plans ||--o{ plan_coverages : "includes"
    coverages ||--o{ plan_coverages : "covered_by"

    orders ||--o{ order_plans : "contains"
    insurance_plans ||--o{ order_plans : "purchased_as"

    order_plans ||--o{ order_insured_persons : "covers"
    insured_persons ||--o{ order_insured_persons : "insured_in"
```

### Custom Enum Types

| Enum Name | Allowed Values | คำอธิบาย |
|---|---|---|
| `insurance_category` | `'PA'`, `'Travel'`, `'Health'` | ประเภทของแผนประกันภัย |
| `order_status` | `'placed_order'`, `'paid'`, `'policy_issued'`, `'cancelled'` | สถานะของคำสั่งซื้อตลอด Lifecycle |

---

## 2. ความสัมพันธ์ระหว่างตารางและการออกแบบ Junction Table

ระบบแบ่งตารางออกเป็น 2 กลุ่มหลัก ได้แก่ **Catalog (5 ตาราง)** และ **Orders (4 ตาราง)** โดยมีรายละเอียดความสัมพันธ์ดังนี้

### 2.1 ความสัมพันธ์แบบ One-to-Many (1:N)

1. **`insurers` (1) → `insurance_plans` (N)**
   - บริษัทประกัน 1 แห่งสามารถเสนอขายแผนประกันได้หลายแผน โดยเก็บ `insurer_id` เป็น Foreign Key บนตาราง `insurance_plans`
2. **`insurance_plans` (1) → `plan_premium_tiers` (N)**
   - แผนประกัน 1 แผนสามารถแบ่งช่วงอายุและอัตราเบี้ยประกันได้หลายช่วง (เช่น อายุ 15–40 ปี และ 41–60 ปี) โดยเก็บ `plan_id` บน `plan_premium_tiers`
3. **`orders` (1) → `order_plans` (N)**
   - 1 คำสั่งซื้อสามารถเลือกซื้อได้หลายแผนประกัน (เช่น ซื้อแผน PA คู่กับแผน Health ในออเดอร์เดียว)
4. **`insurance_plans` (1) → `order_plans` (N)**
   - 1 แผนประกันใน Catalog สามารถถูกอ้างอิงในหลายคำสั่งซื้อได้
5. **`order_plans` (1) → `order_insured_persons` (N)**
   - 1 รายการแผนในคำสั่งซื้อสามารถระบุผู้เอาประกันได้หลายคน
6. **`insured_persons` (1) → `order_insured_persons` (N)**
   - ผู้เอาประกัน 1 คน (ระบุตัวตนด้วย `national_id` แบบไม่ซ้ำกัน) สามารถปรากฏอยู่ในหลายคำสั่งซื้อหรือหลายแผนประกันได้

### 2.2 ความสัมพันธ์แบบ Many-to-Many (M:N) และ Junction Tables

ระบบมีความสัมพันธ์แบบ Many-to-Many อยู่ 3 จุด ซึ่งออกแบบผ่านตารางกลาง (Junction Table) โดยใช้ Surrogate Primary Key (`id UUID`) ร่วมกับ Composite Unique Constraint เพื่อป้องกันข้อมูลซ้ำและรองรับการอ้างอิงต่อได้สะดวก:

| ความสัมพันธ์ M:N | Junction Table | Composite Unique Key | ข้อมูลที่เก็บบนความสัมพันธ์ (Relationship Attributes) |
|---|---|---|---|
| `insurance_plans` ↔ `coverages` | `plan_coverages` | `UNIQUE (plan_id, coverage_id)` | - `sum_insured` (`NUMERIC(12,2)`): วงเงินคุ้มครองของแผนนั้นๆ<br>- `unit_label` (`VARCHAR`): หน่วยนับ เช่น `'บาท'`, `'บาท/วัน'` |
| `orders` ↔ `insurance_plans` | `order_plans` | `UNIQUE (order_id, plan_id)` | - `plan_name_snapshot`: ชื่อแผน ณ เวลาที่สั่งซื้อ<br>- `insurer_name_snapshot`: ชื่อบริษัทประกัน ณ เวลาที่สั่งซื้อ<br>- `category_snapshot`: ประเภทประกัน ณ เวลาที่สั่งซื้อ<br>- `subtotal_amount`: ยอดรวมเบี้ยของแผนนี้ในคำสั่งซื้อ |
| `order_plans` ↔ `insured_persons` | `order_insured_persons` | `UNIQUE (order_plan_id, insured_person_id)` | - `national_id_snapshot`: เลขบัตรประชาชน ณ เวลาสั่งซื้อ<br>- `full_name_snapshot`: ชื่อ-นามสกุล ณ เวลาสั่งซื้อ<br>- `date_of_birth_snapshot`: วันเกิด ณ เวลาสั่งซื้อ<br>- `age_at_purchase`: อายุที่คำนวณได้ ณ วันสั่งซื้อ<br>- `premium_amount_snapshot`: เบี้ยประกันที่คำนวณจากช่วงอายุ ณ วันสั่งซื้อ |

> **เหตุผลที่เก็บข้อมูล Snapshot บน `order_plans` และ `order_insured_persons`:**
> ข้อมูล Catalog (ชื่อแผน, ชื่อบริษัท, ราคาเบี้ย) และข้อมูลส่วนบุคคลของลูกค้า (`insured_persons`) อาจมีการเปลี่ยนแปลงในอนาคต การเก็บ Snapshot ไว้บน Junction Table ของคำสั่งซื้อช่วยรับประกันว่าเอกสารสรุปคำสั่งซื้อและกรมธรรม์ย้อนหลังจะยังคงแสดงข้อมูลและราคาตรงตามวันที่ลูกค้าทำรายการเสมอ (Data Immutability)

---

## 3. Constraints และ Indexes

### 3.1 Constraints ป้องกันข้อมูลผิดพลาด

#### Primary Keys & Unique Constraints
- **Primary Key:** ทุกตารางใช้ `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- **Unique Constraints:**
  - `insurers (code)` — รหัสบริษัทประกันต้องไม่ซ้ำ
  - `insurance_plans (code)` — รหัสแผนประกันต้องไม่ซ้ำ
  - `coverages (code)` — รหัสความคุ้มครองต้องไม่ซ้ำ
  - `plan_coverages (plan_id, coverage_id)` — ห้ามผูกความคุ้มครองเดิมซ้ำในแผนเดียวกัน
  - `orders (order_number)` — เลขที่คำสั่งซื้อต้องไม่ซ้ำ
  - `insured_persons (national_id)` — เก็บข้อมูลผู้เอาประกัน 1 คนต่อ 1 เลขบัตรประชาชน (`VARCHAR(13)`)
  - `order_plans (order_id, plan_id)` — ห้ามเลือกแผนเดียวกันซ้ำในคำสั่งซื้อเดียว
  - `order_insured_persons (order_plan_id, insured_person_id)` — ห้ามระบุผู้เอาประกันคนเดิมซ้ำในแผนเดียวกันของคำสั่งซื้อเดียว

#### Foreign Keys & Delete Behavior
- **Cascade Delete (`ON DELETE CASCADE`):** ใช้กับความสัมพันธ์ที่เป็นองค์ประกอบย่อยโดยตรง ได้แก่
  - `plan_coverages.plan_id` → `insurance_plans(id)`
  - `plan_coverages.coverage_id` → `coverages(id)`
  - `plan_premium_tiers.plan_id` → `insurance_plans(id)`
  - `order_plans.order_id` → `orders(id)`
  - `order_insured_persons.order_plan_id` → `order_plans(id)`
- **Restrict / No Action (ค่าเริ่มต้น):** ใช้กับข้อมูลหลักที่ต้องรักษาประวัติอ้างอิง ได้แก่
  - `insurance_plans.insurer_id` → `insurers(id)`
  - `order_plans.plan_id` → `insurance_plans(id)`
  - `order_insured_persons.insured_person_id` → `insured_persons(id)`

#### Check Constraints
| ตาราง | Constraint | ความหมาย |
|---|---|---|
| `plan_coverages` | `CHECK (sum_insured >= 0)` | วงเงินคุ้มครองต้องไม่ติดลบ |
| `plan_premium_tiers` | `CHECK (min_age >= 0)` | อายุต่ำสุดต้องไม่ติดลบ |
| `plan_premium_tiers` | `CHECK (max_age >= min_age)` | อายุสูงสุดต้องมากกว่าหรือเท่ากับอายุต่ำสุด |
| `plan_premium_tiers` | `CHECK (premium_amount > 0)` | เบี้ยประกันต้องมากกว่า 0 |
| `orders` | `CHECK (total_amount >= 0)` | ยอดรวมคำสั่งซื้อต้องไม่ติดลบ |
| `order_plans` | `CHECK (subtotal_amount >= 0)` | ยอดรวมรายแผนต้องไม่ติดลบ |
| `order_insured_persons` | `CHECK (age_at_purchase >= 0)` | อายุ ณ วันสั่งซื้อต้องไม่ติดลบ |
| `order_insured_persons` | `CHECK (premium_amount_snapshot >= 0)` | เบี้ยประกันที่บันทึกไว้ต้องไม่ติดลบ |

*(หมายเหตุ: กฎทางธุรกิจเพิ่มเติม เช่น Checksum ของเลขบัตรประชาชนไทย 13 หลัก, รูปแบบเบอร์โทรศัพท์ไทย, และวันเกิดห้ามเป็นอนาคต ถูกตรวจสอบเพิ่มเติมในชั้น Backend Validation ด้วย)*

### 3.2 Indexes และการรองรับ Query ของ Endpoint

| Index Name | Table & Columns | Endpoint / Query ที่รองรับ |
|---|---|---|
| `idx_insurance_plans_insurer_id` | `insurance_plans (insurer_id)` | `GET /api/plans` — กรองตาม `insurer_id` และ JOIN กับ `insurers` |
| `idx_insurance_plans_category` | `insurance_plans (category)` | `GET /api/plans` — กรองตาม `category` (`PA`, `Travel`, `Health`) |
| `idx_insurance_plans_is_active` | `insurance_plans (is_active)` | `GET /api/plans` และ `POST /api/orders` — กรองเฉพาะแผนที่เปิดขาย (`is_active = true`) |
| `idx_plan_coverages_plan_id` | `plan_coverages (plan_id)` | `GET /api/plans` — ดึงความคุ้มครองของแผนที่ค้นหาได้ (`WHERE pc.plan_id = ANY($1::uuid[])`) |
| `idx_plan_coverages_coverage_id` | `plan_coverages (coverage_id)` | `GET /api/plans` — กรองแผนตาม `coverage_ids` ที่ผู้ใช้เลือก |
| `idx_plan_premium_tiers_plan_id` | `plan_premium_tiers (plan_id)` | `GET /api/plans` (กรองตาม `age` และดึงช่วงเบี้ย) และ `POST /api/orders` (คำนวณเบี้ยประกันฝั่ง Server) |
| `idx_orders_status` | `orders (status)` | `GET /api/admin/orders` — กรองรายการตามสถานะ และนับยอดสรุปแยกตาม `status` |
| `idx_orders_ordered_at` | `orders (ordered_at DESC)` | `GET /api/admin/orders` — เรียงลำดับคำสั่งซื้อล่าสุดและทำ Pagination |
| `idx_orders_paid_at` | `orders (paid_at DESC)` | `GET /api/admin/orders` — กรองตามช่วงวันที่ชำระเงิน (`paid_from`, `paid_to`) แบบ Sargable Range Scan |
| `idx_order_plans_order_id` | `order_plans (order_id)` | `GET /api/admin/orders` (นับ `plan_count`) และ `GET /api/admin/orders/:id` (ดึงแผนในคำสั่งซื้อ) |
| `idx_order_plans_plan_id` | `order_plans (plan_id)` | รองรับการ JOIN หรือวิเคราะห์ยอดขายย้อนกลับจากฝั่ง `insurance_plans` |
| `idx_order_insured_persons_order_plan_id` | `order_insured_persons (order_plan_id)` | `GET /api/admin/orders` (นับ `insured_count`) และ `GET /api/admin/orders/:id` (ดึงรายชื่อผู้เอาประกัน) |
| `idx_order_insured_persons_insured_person_id` | `order_insured_persons (insured_person_id)` | รองรับการตรวจสอบประวัติคำสั่งซื้อย้อนกลับจากฝั่ง `insured_persons` |

---

## 4. Migration Script และ Seed Data

ไฟล์ต้นฉบับในโปรเจกต์อยู่ที่ [001_schema.sql](file:///Users/panukanjanasakul/Project/anc-test/database/init/001_schema.sql) และ [002_seed.sql](file:///Users/panukanjanasakul/Project/anc-test/database/init/002_seed.sql) สำหรับ Docker init รวมถึงโฟลเดอร์ `database/migrations/` ([001_initial_schema.sql](file:///Users/panukanjanasakul/Project/anc-test/database/migrations/001_initial_schema.sql), [002_order_status_timestamps.sql](file:///Users/panukanjanasakul/Project/anc-test/database/migrations/002_order_status_timestamps.sql), [seed.sql](file:///Users/panukanjanasakul/Project/anc-test/database/migrations/seed.sql)) สำหรับรัน Migration แบบ idempotent (และมี `ensureSchema()` ใน [db.ts](file:///Users/panukanjanasakul/Project/anc-test/backend/src/db.ts) สำหรับอัปเดตคอลัมน์ timestamp ของตาราง `orders` อัตโนมัติเมื่อแอปเริ่มทำงาน)

### 4.1 Migration Script (`database/init/001_schema.sql`)

```sql
-- 001_schema.sql
-- PostgreSQL 17 schema for Insurance Comparison & Ordering Platform

-- Enum types
CREATE TYPE insurance_category AS ENUM ('PA', 'Travel', 'Health');
CREATE TYPE order_status AS ENUM ('placed_order', 'paid', 'policy_issued', 'cancelled');

-- Insurers
CREATE TABLE insurers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR UNIQUE NOT NULL,
    name VARCHAR NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insurance plans
CREATE TABLE insurance_plans (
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
CREATE TABLE coverages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR UNIQUE NOT NULL,
    name VARCHAR NOT NULL,
    description TEXT NOT NULL DEFAULT ''
);

-- Plan-to-coverage mapping with sum insured
CREATE TABLE plan_coverages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES insurance_plans(id) ON DELETE CASCADE,
    coverage_id UUID NOT NULL REFERENCES coverages(id) ON DELETE CASCADE,
    sum_insured NUMERIC(12, 2) NOT NULL CHECK (sum_insured >= 0),
    unit_label VARCHAR NOT NULL DEFAULT 'บาท',
    UNIQUE (plan_id, coverage_id)
);

-- Age-based premium tiers per plan
CREATE TABLE plan_premium_tiers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES insurance_plans(id) ON DELETE CASCADE,
    min_age INT NOT NULL CHECK (min_age >= 0),
    max_age INT NOT NULL CHECK (max_age >= min_age),
    premium_amount NUMERIC(12, 2) NOT NULL CHECK (premium_amount > 0)
);

-- Orders
CREATE TABLE orders (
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
CREATE TABLE insured_persons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    national_id VARCHAR(13) UNIQUE NOT NULL,
    full_name VARCHAR NOT NULL,
    date_of_birth DATE NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Order plans (snapshot of selected plan at purchase time)
CREATE TABLE order_plans (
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
CREATE TABLE order_insured_persons (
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
CREATE INDEX idx_insurance_plans_insurer_id ON insurance_plans (insurer_id);
CREATE INDEX idx_insurance_plans_category ON insurance_plans (category);
CREATE INDEX idx_insurance_plans_is_active ON insurance_plans (is_active);

CREATE INDEX idx_plan_coverages_plan_id ON plan_coverages (plan_id);
CREATE INDEX idx_plan_coverages_coverage_id ON plan_coverages (coverage_id);

CREATE INDEX idx_plan_premium_tiers_plan_id ON plan_premium_tiers (plan_id);

CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_ordered_at ON orders (ordered_at DESC);
CREATE INDEX idx_orders_paid_at ON orders (paid_at DESC);

CREATE INDEX idx_order_plans_order_id ON order_plans (order_id);
CREATE INDEX idx_order_plans_plan_id ON order_plans (plan_id);

CREATE INDEX idx_order_insured_persons_order_plan_id ON order_insured_persons (order_plan_id);
CREATE INDEX idx_order_insured_persons_insured_person_id ON order_insured_persons (insured_person_id);
```

### 4.2 Seed Data (`database/init/002_seed.sql`)

```sql
-- 002_seed.sql
-- Initial sample data for insurers, coverages, plans, plan_coverages, and plan_premium_tiers

BEGIN;

-- 1. Insurers
INSERT INTO insurers (code, name)
VALUES
    ('INS-A', 'ประกันภัย A'),
    ('INS-B', 'ประกันภัย B')
ON CONFLICT (code) DO NOTHING;

-- 2. Coverages
INSERT INTO coverages (code, name, description)
VALUES
    ('PA_ACCIDENTAL_DEATH_DISABILITY', 'เสียชีวิต/ทุพพลภาพถาวรจากอุบัติเหตุ', 'ความคุ้มครองกรณีเสียชีวิตหรือทุพพลภาพถาวรสิ้นเชิงจากอุบัติเหตุ'),
    ('ACCIDENT_MEDICAL_PER_VISIT', 'ค่ารักษาพยาบาลจากอุบัติเหตุ (ต่อครั้ง)', 'ค่ารักษาพยาบาลเนื่องจากอุบัติเหตุต่อครั้ง'),
    ('HOSPITAL_DAILY_COMPENSATION', 'ค่าชดเชยรายวันกรณีนอนโรงพยาบาล', 'เงินชดเชยรายวันเมื่อเข้ารับการรักษาตัวเป็นผู้ป่วยใน'),
    ('BAGGAGE_LOSS_DAMAGE', 'กระเป๋าเดินทางสูญหายหรือเสียหาย', 'ความคุ้มครองกรณีกระเป๋าเดินทางสูญหายหรือเสียหายระหว่างเดินทาง'),
    ('FLIGHT_DELAY', 'เที่ยวบินล่าช้า', 'เงินชดเชยกรณีเที่ยวบินล่าช้าตามเงื่อนไขกรมธรรม์'),
    ('IPD_MEDICAL', 'ค่ารักษาพยาบาลผู้ป่วยใน (IPD)', 'ค่ารักษาพยาบาลกรณีเข้ารับการรักษาตัวเป็นผู้ป่วยใน'),
    ('ROOM_AND_BOARD_DAILY', 'ค่าห้องและค่าอาหาร (ต่อวัน)', 'ค่าห้องพัก ค่าอาหาร และค่าบริการพยาบาลต่อวัน')
ON CONFLICT (code) DO NOTHING;

-- 3. Insurance Plans
INSERT INTO insurance_plans (insurer_id, category, code, name, description, is_active)
SELECT i.id, v.category::insurance_category, v.code, v.name, v.description, true
FROM (
    VALUES
        ('INS-A', 'PA',     'PA-BASIC',     'PA Basic',     'แผนประกันอุบัติเหตุส่วนบุคคลพื้นฐาน คุ้มครองค่ารักษาและกรณีเสียชีวิตจากอุบัติเหตุ'),
        ('INS-A', 'PA',     'PA-PLUS',      'PA Plus',      'แผนประกันอุบัติเหตุส่วนบุคคลเพิ่มความคุ้มครอง พร้อมค่าชดเชยรายวัน'),
        ('INS-B', 'PA',     'PA-MAX',       'PA Max',       'แผนประกันอุบัติเหตุส่วนบุคคลวงเงินคุ้มครองสูงสุด'),
        ('INS-B', 'Travel', 'TRAVEL-ASIA',  'Travel Asia',  'แผนประกันการเดินทางในเอเชีย คุ้มครองค่ารักษา กระเป๋าเดินทาง และเที่ยวบินล่าช้า'),
        ('INS-A', 'Health', 'HEALTH-CARE',  'Health Care',  'แผนประกันสุขภาพผู้ป่วยใน ครอบคลุมค่าห้องและค่ารักษาพยาบาล'),
        ('INS-B', 'Health', 'HEALTH-EXTRA', 'Health Extra', 'แผนประกันสุขภาพวงเงินสูง ครอบคลุมค่าห้องและค่ารักษาพยาบาลผู้ป่วยใน')
) AS v(insurer_code, category, code, name, description)
JOIN insurers i ON i.code = v.insurer_code
ON CONFLICT (code) DO NOTHING;

-- 4. Plan Coverages
INSERT INTO plan_coverages (plan_id, coverage_id, sum_insured, unit_label)
SELECT p.id, c.id, v.sum_insured, v.unit_label
FROM (
    VALUES
        -- PA Basic
        ('PA-BASIC',     'PA_ACCIDENTAL_DEATH_DISABILITY', 100000.00,  'บาท'),
        ('PA-BASIC',     'ACCIDENT_MEDICAL_PER_VISIT',     10000.00,   'บาท'),
        -- PA Plus
        ('PA-PLUS',      'PA_ACCIDENTAL_DEATH_DISABILITY', 500000.00,  'บาท'),
        ('PA-PLUS',      'ACCIDENT_MEDICAL_PER_VISIT',     30000.00,   'บาท'),
        ('PA-PLUS',      'HOSPITAL_DAILY_COMPENSATION',    500.00,     'บาท/วัน'),
        -- PA Max
        ('PA-MAX',       'PA_ACCIDENTAL_DEATH_DISABILITY', 1000000.00, 'บาท'),
        ('PA-MAX',       'ACCIDENT_MEDICAL_PER_VISIT',     50000.00,   'บาท'),
        -- Travel Asia
        ('TRAVEL-ASIA',  'ACCIDENT_MEDICAL_PER_VISIT',     1000000.00, 'บาท'),
        ('TRAVEL-ASIA',  'BAGGAGE_LOSS_DAMAGE',            20000.00,   'บาท'),
        ('TRAVEL-ASIA',  'FLIGHT_DELAY',                   5000.00,    'บาท'),
        -- Health Care
        ('HEALTH-CARE',  'IPD_MEDICAL',                    500000.00,  'บาท'),
        ('HEALTH-CARE',  'ROOM_AND_BOARD_DAILY',           3000.00,    'บาท/วัน'),
        ('HEALTH-CARE',  'ACCIDENT_MEDICAL_PER_VISIT',     30000.00,   'บาท'),
        -- Health Extra
        ('HEALTH-EXTRA', 'IPD_MEDICAL',                    1500000.00, 'บาท'),
        ('HEALTH-EXTRA', 'ROOM_AND_BOARD_DAILY',           6000.00,    'บาท/วัน'),
        ('HEALTH-EXTRA', 'ACCIDENT_MEDICAL_PER_VISIT',     50000.00,   'บาท')
) AS v(plan_code, coverage_code, sum_insured, unit_label)
JOIN insurance_plans p ON p.code = v.plan_code
JOIN coverages c ON c.code = v.coverage_code
ON CONFLICT (plan_id, coverage_id) DO NOTHING;

-- 5. Plan Premium Tiers
INSERT INTO plan_premium_tiers (plan_id, min_age, max_age, premium_amount)
SELECT p.id, v.min_age, v.max_age, v.premium_amount
FROM (
    VALUES
        -- PA Basic
        ('PA-BASIC',     15, 40, 990.00),
        ('PA-BASIC',     41, 60, 1290.00),
        -- PA Plus
        ('PA-PLUS',      15, 40, 1990.00),
        ('PA-PLUS',      41, 60, 2590.00),
        -- PA Max
        ('PA-MAX',       20, 65, 3990.00),
        -- Travel Asia
        ('TRAVEL-ASIA',  1,  70, 690.00),
        -- Health Care
        ('HEALTH-CARE',  18, 40, 8900.00),
        ('HEALTH-CARE',  41, 60, 14500.00),
        -- Health Extra
        ('HEALTH-EXTRA', 18, 40, 15900.00),
        ('HEALTH-EXTRA', 41, 60, 24900.00)
) AS v(plan_code, min_age, max_age, premium_amount)
JOIN insurance_plans p ON p.code = v.plan_code
WHERE NOT EXISTS (
    SELECT 1
    FROM plan_premium_tiers t
    WHERE t.plan_id = p.id
      AND t.min_age = v.min_age
      AND t.max_age = v.max_age
);

COMMIT;
```

### 4.3 วิธีรัน Migration และ Seed Data

- **ผ่าน Docker Compose (อัตโนมัติเมื่อสร้าง Volume ใหม่):**
  ```bash
  docker compose up --build -d
  ```
  PostgreSQL container จะรันไฟล์ทั้งหมดใน `database/init/` ตามลำดับชื่อไฟล์ (`001_schema.sql` แล้วตามด้วย `002_seed.sql`)

- **ผ่าน `psql` โดยตรง (สำหรับ Database ที่สร้างไว้แล้ว / รันจาก `database/migrations/`):**
  ```bash
  psql "$DATABASE_URL" -f database/migrations/001_initial_schema.sql
  psql "$DATABASE_URL" -f database/migrations/002_order_status_timestamps.sql
  psql "$DATABASE_URL" -f database/migrations/seed.sql
  ```
