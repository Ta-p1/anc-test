# ANC Insurance — Full-Stack Insurance Purchase Platform

ระบบแพลตฟอร์มซื้อประกันภัยออนไลน์แบบครบวงจร ประกอบด้วยหน้าเว็บสำหรับลูกค้า (เลือกแผนประกัน กรอกข้อมูลผู้เอาประกันและผู้สั่งซื้อ สรุปคำสั่งซื้อ) หน้าสำหรับผู้ดูแลระบบ (ตรวจสอบและอัปเดตสถานะคำสั่งซื้อ/ออกกรมธรรม์) พร้อม REST API และฐานข้อมูล PostgreSQL

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Lucide Icons
- **Backend:** Node.js, Express, TypeScript, Zod (Validation), `pg` (PostgreSQL Client), Vitest + Supertest
- **Database:** PostgreSQL 17
- **Infrastructure & Deployment:** Docker Compose (Local), Vercel (Frontend + Backend Serverless Functions), Supabase / Managed PostgreSQL

### เอกสารสำคัญในโปรเจกต์
- **[docs/DATABASE.md](docs/DATABASE.md)** — ER Diagram, คำอธิบายความสัมพันธ์ (1:N และ M:N), Junction Tables, Constraints และ Indexes
- **[ai-log/AI_USAGE.md](ai-log/AI_USAGE.md)** และ **[ai-log/sessions/](ai-log/sessions/)** — สรุปการใช้ AI, ตัวอย่าง Prompt และไฟล์บทสนทนาที่ Export จากเครื่องมือ AI
- **[AGENTS.md](AGENTS.md)** — คู่มือสถาปัตยกรรมและบริบทสำหรับส่งต่องานให้ทีมพัฒนาและ AI Coding Assistants
- **[design-system/anc-insurance/MASTER.md](design-system/anc-insurance/MASTER.md)** — Design System, Color Tokens และแนวทาง UI ของระบบ

---

## ภาพหน้าจอ (Screenshots)

### 1. หน้าแรก — เลือกและกรองแผนประกันภัย (`/`)
![Home Page](docs/screenshots/01-home.png)

### 2. หน้า Checkout — กรอกข้อมูลผู้เอาประกันและผู้สั่งซื้อ (`/checkout`)
![Checkout Page](docs/screenshots/02-checkout.png)

### 3. หน้า Order Summary — สรุปคำสั่งซื้อ (`/order-summary`)
![Order Summary Page](docs/screenshots/03-order-summary.png)

### 4. หน้า Admin — จัดการคำสั่งซื้อและออกกรมธรรม์ (`/admin`)
![Admin Dashboard](docs/screenshots/04-admin.png)

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
anc-test/
├── .env.example                          # ตัวอย่าง Environment Variables สำหรับ Docker / Local
├── .gitignore                            # ไฟล์ที่ยกเว้นไม่นำขึ้น Git
├── AGENTS.md                             # คู่มือสถาปัตยกรรมและ Context สำหรับทีมพัฒนา / AI
├── docker-compose.yml                    # ตั้งค่า Docker สำหรับ db, backend และ frontend
├── README.md                             # เอกสารคู่มือโปรเจกต์
│
├── backend/                              # Express + TypeScript Backend
│   ├── api/
│   │   └── index.ts                      # Vercel Serverless Function entry point
│   ├── src/
│   │   ├── __tests__/                    # Unit & Integration tests (Vitest 27 tests)
│   │   ├── routes/                       # API routes (plans, orders, adminOrders)
│   │   ├── services/                     # Business logic & DB queries
│   │   ├── utils/                        # Validation, age calc, money, masking, HTTP helpers
│   │   ├── app.ts                        # Express app factory & middleware
│   │   ├── db.ts                         # PostgreSQL pool (auto-SSL) & schema helper
│   │   ├── index.ts                      # Local / Docker server entry point
│   │   └── types.ts                      # Shared TypeScript types
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   ├── vercel.json                       # Rewrite rules สำหรับ Deploy บน Vercel
│   └── vitest.config.ts
│
├── frontend/                             # Next.js 16 Frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx                  # หน้าแรก: ค้นหาและเลือกแผนประกัน (/)
│   │   │   ├── checkout/page.tsx         # หน้ากรอกข้อมูลและยืนยันคำสั่งซื้อ (/checkout)
│   │   │   ├── order-summary/page.tsx    # หน้าสรุปคำสั่งซื้อ (/order-summary)
│   │   │   ├── admin/page.tsx            # หน้าจัดการคำสั่งซื้อสำหรับแอดมิน (/admin)
│   │   │   ├── layout.tsx
│   │   │   └── globals.css
│   │   ├── components/                   # UI components
│   │   ├── context/                      # React Context (Cart / Checkout state)
│   │   ├── hooks/                        # Custom hooks
│   │   ├── lib/                          # API client & utilities
│   │   └── types/                        # Frontend TypeScript types
│   ├── AGENTS.md                         # แนวทางสำหรับ Next.js 16
│   ├── Dockerfile
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
│
├── database/
│   ├── init/                             # สคริปต์สำหรับ Docker Postgres container init
│   │   ├── 001_schema.sql                # สคีมาฐานข้อมูล PostgreSQL
│   │   └── 002_seed.sql                  # ข้อมูลเริ่มต้น (Insurers, Coverages, Plans, Tiers)
│   └── migrations/                       # Idempotent SQL migrations & seed สำหรับรันผ่าน psql
│       ├── 001_initial_schema.sql
│       ├── 002_order_status_timestamps.sql
│       └── seed.sql
│
├── docs/
│   ├── DATABASE.md                       # ER Diagram และคำอธิบายการออกแบบฐานข้อมูล
│   └── screenshots/                      # ภาพหน้าจอทั้ง 4 หน้าสำหรับ README
│
├── design-system/
│   └── anc-insurance/                    # Design System, CSS/JSON Tokens และ HTML Preview
│
├── postman/                              # Postman Collection & Environments
│   ├── anc-insurance.postman_collection.json
│   ├── local.postman_environment.json
│   └── vercel.postman_environment.json
│
└── ai-log/                               # หลักฐานการใช้งาน AI และ Prompt Log
    ├── AI_USAGE.md                       # สรุปเครื่องมือ, วิธีการ Prompt และการตรวจสอบผลลัพธ์
    └── sessions/                         # ไฟล์บทสนทนาที่ Export จาก AI sessions
```

---

## วิธีติดตั้งและรันโปรเจกต์

### วิธีที่ 1: รันด้วย Docker Compose (แนะนำ)

1. คัดลอกไฟล์ `.env.example` เป็น `.env`:
   ```bash
   cp .env.example .env
   ```
2. Build และสตาร์ททุก service (`db`, `backend`, `frontend`):
   ```bash
   docker compose up --build -d
   ```
3. ตรวจสอบสถานะการทำงาน:
   - **Frontend:** http://localhost:3000
   - **Backend API:** http://localhost:4000
   - **Health Check:** http://localhost:4000/health
   - **PostgreSQL:** `localhost:5432` (database: `insurance_db`, user/pass: `postgres`/`postgres`)

คำสั่งหยุดการทำงาน:
```bash
docker compose down
```

---

### วิธีที่ 2: รันแบบ Manual (แยก Frontend และ Backend)

#### 1. เตรียมฐานข้อมูล PostgreSQL
สร้างฐานข้อมูลชื่อ `insurance_db` และรัน Migration + Seed Data แบบ idempotent ตามลำดับ:
```bash
psql -U postgres -d insurance_db -f database/migrations/001_initial_schema.sql
psql -U postgres -d insurance_db -f database/migrations/002_order_status_timestamps.sql
psql -U postgres -d insurance_db -f database/migrations/seed.sql
```
*(หรือสำหรับฐานข้อมูลใหม่ สามารถรัน `database/init/001_schema.sql` และ `database/init/002_seed.sql` ได้เช่นกัน)*

#### 2. ติดตั้งและรัน Backend
```bash
cd backend
npm install
```
ตั้งค่า Environment Variable (หรือสร้าง `backend/.env`):
```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/insurance_db
PORT=4000
```
รันโหมดพัฒนา:
```bash
npm run dev
```
คำสั่งเพิ่มเติมของ Backend:
- รัน Test: `npm test`
- Build TypeScript: `npm run build`
- รัน Production build: `npm start`

#### 3. ติดตั้งและรัน Frontend
เปิด Terminal ใหม่:
```bash
cd frontend
npm install
```
สร้างไฟล์ `frontend/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```
รันโหมดพัฒนา:
```bash
npm run dev
```
เปิดเบราว์เซอร์ไปที่ http://localhost:3000

---

## API Endpoints & Postman Collection

### รายการ Endpoints หลัก

| Method | Endpoint | คำอธิบาย |
| :--- | :--- | :--- |
| `GET` | `/health` | ตรวจสอบสถานะเซิร์ฟเวอร์และฐานข้อมูล |
| `GET` | `/api/plans` | ดึงรายการแผนประกัน (รองรับ `category`, `insurer_id`, `search`, `coverage_ids`, `age`, `page`, `per_page`) |
| `POST` | `/api/orders` | สร้างคำสั่งซื้อใหม่ พร้อมคำนวณเบี้ยประกันและตรวจสอบข้อมูลผู้เอาประกัน |
| `GET` | `/api/admin/orders` | ดึงรายการคำสั่งซื้อทั้งหมด (รองรับ `date`, `status`, `search`, `page`, `per_page`) |
| `GET` | `/api/admin/orders/:id` | ดึงรายละเอียดคำสั่งซื้อรายรายการ |
| `PATCH` | `/api/admin/orders/:id/status` | อัปเดตสถานะคำสั่งซื้อ (`paid`, `policy_issued`, `cancelled`) |

### การใช้งาน Postman

1. เปิด Postman แล้วกด **Import**
2. เลือกไฟล์ทั้งหมดในโฟลเดอร์ `postman/`:
   - `postman/anc-insurance.postman_collection.json` (Collection พร้อม Test scripts และตัวอย่าง Request Body)
   - `postman/local.postman_environment.json` (สำหรับทดสอบบนเครื่อง Local `http://localhost:4000`)
   - `postman/vercel.postman_environment.json` (Template สำหรับทดสอบบน Vercel)
3. เลือก Environment ที่มุมขวาบนเป็น **ANC Insurance - Local**
4. ทดสอบรัน `Plans > List Plans (All)` ก่อน ระบบจะเก็บ `plan_id` และ `insurer_id` ให้อัตโนมัติ จากนั้นสามารถรัน `Orders > Create Order` และ `Admin Orders` ต่อได้ทันที

---

## การเตรียมขึ้น Git และ Deploy บน Vercel

โปรเจกต์นี้ถูกตั้งค่าให้สามารถนำขึ้น Git และ Deploy แบบ **แยก 2 Vercel Projects จาก Repo เดียวกัน** (Monorepo):

### ขั้นตอนที่ 1: Push โค้ดขึ้น GitHub / GitLab
โปรเจกต์มี `.gitignore` และเริ่มต้น Git repository ไว้แล้ว สามารถ commit และ push ได้เลย:
```bash
git add .
git commit -m "chore: prepare project, docs, postman, and vercel config"
git branch -M main
git remote add origin <YOUR_GIT_REPOSITORY_URL>
git push -u origin main
```

### ขั้นตอนที่ 2: เตรียม Managed PostgreSQL
สร้างฐานข้อมูล PostgreSQL บน Cloud (เช่น **Supabase** หรือ **Neon**) จากนั้นนำเข้าสคีมาและข้อมูลเริ่มต้นด้วยไฟล์ใน `database/migrations/` (หรือ `database/init/`):
1. `database/migrations/001_initial_schema.sql`
2. `database/migrations/002_order_status_timestamps.sql`
3. `database/migrations/seed.sql`

เก็บ Connection String (`DATABASE_URL`) ไว้ใช้งานในขั้นตอนถัดไป (ระบบเปิดใช้ SSL อัตโนมัติเมื่อตรวจพบ URL ของ Supabase หรือ `sslmode=require`)

### ขั้นตอนที่ 3: Deploy Backend บน Vercel
1. ไปที่ Vercel Dashboard -> **Add New Project** -> เลือก Git Repo นี้
2. ตั้งค่า **Root Directory** เป็น `backend`
3. เพิ่ม Environment Variable:
   - `DATABASE_URL`: `<YOUR_MANAGED_POSTGRES_CONNECTION_STRING>`
4. กด **Deploy** (Vercel จะใช้ `backend/vercel.json` และ `backend/api/index.ts` อัตโนมัติ)
5. เมื่อ Deploy สำเร็จ ให้คัดลอก URL ของ Backend เช่น `https://anc-insurance-api.vercel.app`

### ขั้นตอนที่ 4: Deploy Frontend บน Vercel
1. ไปที่ Vercel Dashboard -> **Add New Project** -> เลือก Git Repo เดิมอีกครั้ง
2. ตั้งค่า **Root Directory** เป็น `frontend`
3. เพิ่ม Environment Variable:
   - `NEXT_PUBLIC_API_URL`: `https://<YOUR_BACKEND_VERCEL_URL>` (ไม่ต้องมี `/` ต่อท้าย)
4. กด **Deploy**
5. เปิดใช้งาน Frontend URL ที่ได้จาก Vercel ได้ทันที
