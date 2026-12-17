# AGENTS.md — ANC Insurance Development Guide

เอกสารนี้จัดทำขึ้นสำหรับส่งมอบโปรเจกต์ **ANC Insurance** ให้เพื่อนร่วมทีมและ AI Coding Assistants (เช่น Antigravity, Cursor, Claude Code, Codex) ใช้ทำความเข้าใจสถาปัตยกรรม กฎทางธุรกิจ (Business Rules) ข้อควรระวัง และขั้นตอนการทำงานต่อได้ทันที

---

## 1. เอกสารอ้างอิงหลักใน Repo (ให้ AI อ่านก่อนเริ่มงาน)

- **[README.md](README.md)** — คู่มือติดตั้ง, รัน Docker/Local, โครงสร้างโปรเจกต์, Screenshots, Postman และ Deploy บน Vercel
- **[docs/DATABASE.md](docs/DATABASE.md)** — ER Diagram, ความสัมพันธ์ 1:N และ M:N, Junction Tables, Constraints, Indexes และสคริปต์ SQL
- **[frontend/AGENTS.md](frontend/AGENTS.md)** — กฎสำคัญของ Next.js 16 (แนะนำให้ AI อ่าน docs ใน `frontend/node_modules/next/dist/docs/` ก่อนแก้โค้ด Frontend)
- **[design-system/anc-insurance/MASTER.md](design-system/anc-insurance/MASTER.md)** — Design System, สี, Typography และแนวทาง UI ของระบบ
- **[postman/anc-insurance.postman_collection.json](postman/anc-insurance.postman_collection.json)** — API Collection พร้อม Test Scripts สำหรับทดสอบ Endpoint ทั้งหมด
- **[ai-log/AI_USAGE.md](ai-log/AI_USAGE.md)** และ **[ai-log/sessions/](ai-log/sessions/)** — สรุปแนวทางการใช้ AI, ตัวอย่าง Prompt และบันทึกบทสนทนา

---

## 2. สถาปัตยกรรมระบบและจุดสำคัญ (Codebase Map)

### Database (`database/init/` และ `database/migrations/`)
- **`database/init/001_schema.sql`** (สำหรับ Docker init) และ **`database/migrations/001_initial_schema.sql` + `002_order_status_timestamps.sql`** (สำหรับรัน Migration แบบ idempotent)
  - **Enums:**
    - `insurance_category`: `'PA' | 'Travel' | 'Health'`
    - `order_status`: `'placed_order' | 'paid' | 'policy_issued' | 'cancelled'`
  - **Tables (9 ตาราง):**
    - Catalog: `insurers`, `insurance_plans`, `coverages`, `plan_coverages`, `plan_premium_tiers`
    - Orders: `orders`, `insured_persons`, `order_plans`, `order_insured_persons`
- **`database/init/002_seed.sql`** และ **`database/migrations/seed.sql`** — ข้อมูลเริ่มต้น (บริษัทประกัน, ความคุ้มครอง, แผนประกัน 6 แผน, และช่วงอายุ/เบี้ยประกัน)
- **`backend/src/db.ts`** — `createPool()` เปิดใช้ SSL อัตโนมัติสำหรับ URL ที่มี `sslmode=require` หรือ `.supabase.co` / `.supabase.com` พร้อม `ensureSchema()` สำหรับอัปเดตคอลัมน์ timestamp ของ `orders`

> **ข้อควรระวัง:** หากมีการเพิ่มคอลัมน์หรือแก้ไข Schema ให้แก้ให้สอดคล้องกันทั้งใน `database/init/001_schema.sql`, โฟลเดอร์ `database/migrations/`, `docs/DATABASE.md` และพิจารณาอัปเดต `ensureSchema()` ใน `backend/src/db.ts`

---

### Backend (`backend/`)
- **Entry points:**
  - **Local / Docker:** `backend/src/index.ts` -> `createApp(pool)` จาก `backend/src/app.ts`
  - **Vercel Serverless:** `backend/api/index.ts` + `backend/vercel.json` (cache `pool` และ `ensureSchema` ข้าม invocation)
- **Routes (`backend/src/routes/`):**
  - `plans.ts`: `GET /api/plans` (กรองตาม `category`, `insurer_id`, `search`, `coverage_ids`, `age`, pagination)
  - `orders.ts`: `POST /api/orders` (สร้างคำสั่งซื้อ)
  - `adminOrders.ts`: `GET /api/admin/orders`, `GET /api/admin/orders/:id`, `PATCH /api/admin/orders/:id/status`
  - `app.ts`: `GET /health` + CORS + Error middleware (`utils/http.ts`)
- **Business Rules สำคัญ (ห้ามทำพัง):**
  1. **Server-side Pricing (`services/ordersService.ts`, `utils/money.ts`):** คำนวณเบี้ยประกันจาก `plan_premium_tiers` ตามอายุของผู้เอาประกันฝั่ง Server เสมอ (ไม่รับราคาจาก Client) และคำนวณยอดรวมเป็นจำนวนเต็มสตางค์เพื่อป้องกัน floating-point drift
  2. **Validation (`routes/orders.ts`, `utils/validation.ts`, `utils/age.ts`):**
     - `national_id`: ตัวเลข 13 หลัก (`/^\d{13}$/` บน Route เพื่อให้ทดสอบด้วยเลขสมมติ 13 หลักได้สะดวกตามโจทย์ โดยยังมี helper `isValidThaiNationalId` เตรียมไว้ใน `utils/validation.ts` หากต้องการเปิดตรวจ Checksum ในอนาคต)
     - `phone`: เบอร์โทรไทยขึ้นต้นด้วย `0` ความยาว 9–10 หลัก (`THAI_PHONE_REGEX`)
     - `date_of_birth`: รูปแบบ `YYYY-MM-DD` และห้ามเป็นวันในอนาคต (คำนวณอายุเต็มปีตามเวลา `Asia/Bangkok`)
     - ห้าม `plan_id` ซ้ำกันในออเดอร์เดียว, ห้าม `national_id` ซ้ำในแผนเดียวกัน และหาก `national_id` เดียวกันอยู่หลายแผนในออเดอร์เดียว ข้อมูลชื่อและวันเกิดต้องตรงกัน
  3. **PII Masking (`utils/masking.ts`):** Mask เลขบัตรประชาชน (`1-xxxx-xxxxx-45-6`), เบอร์โทร (`08x-xxx-5678`) และอีเมล (`s***@example.com`) ใน Response ของ `POST /api/orders` และหน้าตาราง `GET /api/admin/orders` (ส่วน `GET /api/admin/orders/:id` คืนข้อมูลเต็มเพื่อให้เจ้าหน้าที่ตรวจสอบออกกรมธรรม์)
  4. **Tests (`backend/src/__tests__/`):** มีเทส 5 ไฟล์ (27 tests) ครอบคลุม `age`, `masking`, `plans`, `orders`, `adminOrders`

---

### Frontend (`frontend/`)
- **Framework:** Next.js 16.5.2 (App Router), React 19, Tailwind CSS v4, shadcn/ui
- **Config (`frontend/next.config.ts`):** เปิดใช้ `output: "standalone"`, `cacheComponents: true`, `partialPrefetching: true` และ Turbopack
- **Pages (`frontend/src/app/`):**
  - `/` (`page.tsx`) — เลือกและกรองแผนประกันภัย
  - `/checkout` (`checkout/page.tsx`) — กรอกข้อมูลผู้เอาประกันและผู้สั่งซื้อ
  - `/order-summary` (`order-summary/page.tsx`) — แสดงสรุปคำสั่งซื้อหลังสั่งซื้อสำเร็จ
  - `/admin` (`admin/page.tsx`) — จัดการคำสั่งซื้อและเปลี่ยนสถานะ/ออกกรมธรรม์
- **State & API:**
  - `src/context/OrderContext.tsx` — เก็บ state ของแผนที่เลือกและข้อมูลคำสั่งซื้อระหว่างหน้า
  - `src/lib/api.ts` — เรียก API โดยอิง `NEXT_PUBLIC_API_URL` (Default: `http://localhost:4000`)

---

## 3. Verification Checklist (รันทุกครั้งก่อน Commit / PR)

### Backend
```bash
cd backend
npm run build   # ตรวจสอบ TypeScript compile
npm test        # รัน Vitest (ต้องผ่านครบทั้ง 27 tests)
```

### Frontend
```bash
cd frontend
npm run lint    # ตรวจสอบ ESLint
npm run build   # ตรวจสอบ Next.js production build
```

### End-to-End / API
- รัน `docker compose up --build -d` หรือรัน Local Dev แล้วทดสอบ Flow: `/` -> `/checkout` -> `/order-summary` -> `/admin`
- หรือใช้ Postman (`postman/anc-insurance.postman_collection.json`) ยิงทดสอบ API ครบทุก Endpoint

---

## 4. แนวทาง Git Workflow สำหรับทีม

- Branch หลัก: `main` (พร้อม Deploy บน Vercel แยก 2 Projects: `frontend` และ `backend`)
- แนะนำให้แตก Branch ตามงาน เช่น `feat/<feature-name>`, `fix/<bug-name>`
- ใช้ Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`)
- ห้าม Commit ไฟล์ `.env`, `.env.local`, `node_modules/`, `.next/`, `dist/` (ถูกกันไว้ใน `.gitignore` แล้ว)

---

## 5. ตัวอย่าง Prompt สำหรับสั่ง AI พัฒนาต่อ

เพื่อนร่วมทีมสามารถคัดลอก Prompt ด้านล่างไปใช้สั่ง AI ได้เลย:

### ตัวอย่างที่ 1: เพิ่มฟีเจอร์ใหม่ (Full-Stack)
> อ่าน `AGENTS.md` และ `frontend/AGENTS.md` ก่อน จากนั้นช่วยออกแบบและเพิ่มฟีเจอร์ [ระบุฟีเจอร์ เช่น ระบบอัปโหลดสลิปโอนเงิน / ระบบ Export PDF กรมธรรม์] โดยให้สอดคล้องกับ Schema ใน `database/init/001_schema.sql`, Backend rules ใน `backend/src/services/` และ Design System ใน `design-system/anc-insurance/MASTER.md` พร้อมเขียน Unit Test เพิ่มใน `backend/src/__tests__/` และรัน `npm run build && npm test` เพื่อยืนยันผล

### ตัวอย่างที่ 2: แก้ไขหรือเพิ่มหน้า UI
> อ่าน `AGENTS.md`, `frontend/AGENTS.md` และ `design-system/anc-insurance/MASTER.md` ก่อน จากนั้นช่วยปรับปรุงหน้า [ระบุหน้า เช่น `/admin`] ให้รองรับ [ระบุความต้องการ] โดยใช้ component จาก `frontend/src/components/ui/` และตรวจสอบด้วย `cd frontend && npm run lint && npm run build`

### ตัวอย่างที่ 3: เพิ่ม API Endpoint ใหม่
> อ่าน `AGENTS.md` และตัวอย่าง route ใน `backend/src/routes/` ก่อน จากนั้นสร้าง Endpoint [ระบุ Method + Path] พร้อม Zod validation, service layer, test ใน `backend/src/__tests__/`, และอัปเดต `postman/anc-insurance.postman_collection.json` ให้ด้วย
