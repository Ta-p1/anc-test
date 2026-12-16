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
