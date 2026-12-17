# AI Session Log — 2026-12-17

- **Conversation ID:** `b79fc739-49c6-482f-ab51-c25eb37c6e34`
- **Project:** ANC Insurance (`anc-test`)
- **Topics:** Parallel Code Audit (`dispatching-parallel-agents`), Bug & Edge-Case Fixes, Backend Service/Repository Refactor, Frontend ESLint & Hook Refactor

---

## User (2026-12-17T00:12:51+07:00)

ช่วยใช้ /dispatching-parallel-agents ตรวจโค้ดทั้งโปรเจกต์นี้แบบรอบด้าน แยกเช็กทั้งเรื่อง Bug/Edge cases, Security, โครงสร้างโค้ด และช่วยรันเทสต์ทั้งหมดยืนยันด้วย

### Assistant

> **Tools used:** `read_file`, `run_command`, `update_steps`, `invoke_subagent` (×4)

ส่ง subagent 4 ตัวทำงานแบบขนานพร้อมกัน:
1. **Bug and Edge-case Reviewer** (`research`) — ตรวจสอบ logic errors, age/date edge cases, validation gaps, DB/API mismatch, floating-point money, race conditions
2. **Security Reviewer** (`research`) — ตรวจสอบ SQLi, auth/authorization, PII exposure/masking, CORS, headers, rate limit, input limits, Docker/DB credentials
3. **Code Structure Reviewer** (`research`) — ตรวจสอบ separation of concerns, duplication, type safety, component monoliths, test coverage, design-system tokens
4. **Test and Build Runner** (`self`) — รัน `npm test`, `tsc --noEmit`, `npm run lint`, `npm run build` ทั้ง backend และ frontend

---

## User (2026-12-17T00:17:18+07:00)

ต่อเลย

*(ก่อนหน้านี้ Bug & Edge-case Reviewer ติด rate limit 429 จึงส่งรันใหม่ด้วยโมเดลปัจจุบัน แล้วรวบรวมผลครบทั้ง 4 ด้าน)*

### Assistant

> **Tools used:** `update_focus`, `invoke_subagent`, `update_steps`

ตรวจโค้ดทั้งโปรเจกต์แบบขนานครบทั้ง 4 ด้าน (ไม่ได้แก้ไขไฟล์ใดๆ ในขั้นตอนนี้) สรุปผลดังนี้:

1. **ผลการรันเทสต์และบิลด์:**
   - Backend `npm test`: **PASS** (5/5 ไฟล์, 24/24 tests ผ่าน, mock DB)
   - Backend `npx tsc --noEmit`: **PASS** (0 errors)
   - Frontend `npx tsc --noEmit`: **PASS** (0 errors)
   - Frontend `npm run lint`: **FAIL** (5 errors จาก `react-hooks/set-state-in-effect` ใน `admin/page.tsx`, `checkout/page.tsx`, `page.tsx`, `OrderContext.tsx`)
   - Frontend `npm run build`: **PASS** (7/7 static pages)
   - Frontend tests: ไม่มี

2. **Security (Critical/High/Medium/Low):**
   - **Critical:** Admin API และหน้า `/admin` ไม่มี Auth/Authorization, และ Admin detail/PATCH คืน PII แบบไม่ masked ทั้งหมด
   - **High:** `POST /api/orders` ใช้ `ON CONFLICT (national_id) DO UPDATE` เขียนทับข้อมูล `insured_persons` ได้โดยไม่ต้อง auth, และ DB ใน `docker-compose.yml` เปิดพอร์ต `5432` พร้อม credential default `postgres:postgres`
   - **Medium/Low:** CORS เปิด `*`, ไม่มี `helmet`/CSP, ไม่มี rate limiting, ไม่มี `.max()` บน input/arrays, เก็บ PII ใน `sessionStorage`, masking ไม่สม่ำเสมอ, backend Docker container รันเป็น `root`

3. **Bug & Edge Cases (High/Medium/Low):**
   - **High:** ส่ง `plan_id` ซ้ำใน `items` เพื่อบายพาสเช็กผู้เอาประกันซ้ำได้ (`order_plans` ไม่มี `UNIQUE (order_id, plan_id)`), และ `age`/`page` ไม่มี upper bound ทำให้ Postgres `int4` overflow (500)
   - **Medium:** `formatCurrency` ตัดทศนิยมสตางค์, floating-point accumulation ในยอดรวมเงิน, race condition ใน `openOrderDetail` หน้า admin, ไม่ล้างตะกร้าหลังสั่งซื้อสำเร็จ, ช่องโหว่ validation เลขบัตร Mod-11 และเบอร์โทรขึ้นต้น `0`, checkout ผ่าน validation ถ้า `insuredByPlan[plan.id]` หาย

4. **โครงสร้างโค้ด:**
   - Git repo ไม่สมบูรณ์ (nested `frontend/.git`), route handlers ยาวและรวมทุกหน้าที่ไว้ที่เดียว, rules/enums ซ้ำหลายชั้น, page components ฝั่ง frontend ใหญ่เกินไป, test coverage gaps

5. **ลำดับแนะนำในการแก้ไข:**
   1. อุดช่องโหว่ Security เร่งด่วน
   2. แก้ Bug ที่กระทบข้อมูลและเสถียรภาพ
   3. ปรับโครงสร้างระยะกลาง

---

## User (2026-12-17T00:45:58+07:00)

แก้ 2 , 3

### Assistant

> **Tools used:** `update_focus`, `read_file`, `update_steps`, `edit_file`, `write_file`, `run_command`

ดำเนินการแก้ไขปัญหาข้อ **2 (Bugs & Stability)** และข้อ **3 (Code Structure & Maintainability)** ทั้งหมด:

#### Backend
- **Schema & Data Integrity:**
  - เพิ่ม `UNIQUE (order_id, plan_id)` ใน `database/init/001_schema.sql`
  - กัน `plan_id` ซ้ำในออเดอร์เดียวกัน (422) และกันกรณีใช้ `national_id` เดียวกันข้ามแผนแต่ชื่อ/วันเกิดไม่ตรงกัน (422) ใน `backend/src/services/ordersService.ts`
  - เพิ่ม `SAVEPOINT` + retry สูงสุด 3 ครั้งเมื่อ `order_number` ชน unique constraint (`23505`) พร้อมเพิ่มสุ่มเป็น 4 bytes
- **Validation & Overflow Prevention:**
  - เพิ่มการตรวจเลขบัตรประชาชนไทย Mod-11 (`isValidThaiNationalId`) และเบอร์โทรไทยขึ้นต้นด้วย `0` (`THAI_PHONE_REGEX`)
  - จำกัดค่าสูงสุดของ `age` (`<= 150`) และ `page` (`<= 100,000`) กัน Postgres `int4` overflow (500)
  - เพิ่ม `.max()` บน string/array inputs
- **Money Precision:**
  - สร้าง `backend/src/utils/money.ts` (`sumCurrency` ด้วย integer satang) และใช้คำนวณยอดรวมใน `ordersService.ts`
- **Refactoring:**
  - แยก types กลางที่ `backend/src/types.ts`, HTTP/Error helpers (`AppError`, `asyncHandler`, `parseOrThrow`, `errorMiddleware`) ที่ `backend/src/utils/http.ts`, และ `withTransaction` ที่ `backend/src/db.ts`
  - แยก business logic & SQL ออกจาก routes ไปที่ `backend/src/services/{plansService,ordersService,adminOrdersService}.ts`
- **Tests:**
  - อัปเดตและเพิ่ม test cases ใน `backend/src/__tests__/orders.test.ts` และ `plans.test.ts`

#### Frontend
- **แก้ ESLint `react-hooks/set-state-in-effect` ทั้ง 5 จุด:**
  - `OrderContext.tsx`: ใช้ `useSyncExternalStore` สำหรับ `sessionStorage` + `isHydrated`, memoize `value` ด้วย `useMemo`, และเพิ่ม `completeOrder` เพื่อล้างตะกร้าหลังสั่งซื้อสำเร็จ
  - `hooks/useBangkokToday.ts` และ `hooks/useDebouncedValue.ts`: แยก custom hooks ลดโค้ดซ้ำ
  - ใช้ pattern `settledKey !== requestKey` ใน `app/page.tsx` และ `app/admin/page.tsx`
- **Bug Fixes & Components:**
  - `insurance-utils.ts`: แก้ `formatCurrency` ให้แสดงทศนิยมสูงสุด 2 ตำแหน่ง, เพิ่ม `sumCurrency`, `isValidThaiNationalId`, `THAI_PHONE_REGEX`, `EMAIL_REGEX`
  - `admin/page.tsx`: เพิ่ม `AbortController` ใน `openOrderDetail` กัน race condition และแยก `components/PaginationBar.tsx`
  - `app/page.tsx`: แจ้งเตือนเมื่อกรอกอายุไม่ถูกต้อง (`0–150`) และกัน `null` ใน `Select.onValueChange`
  - `checkout/page.tsx`: ใช้ `completeOrder` ล้างแผนที่เลือกหลังสั่งซื้อ, เช็กกรณี `persons.length === 0`, ใช้ `sumCurrency` และ validation ตรงกับ backend
  - `lib/api.ts` และ `types/insurance.ts`: รวม logic ด้วย `request()` และ `toQuery()`, รองรับ `AbortSignal` ใน `fetchAdminOrderDetail`, และใช้ `OrderStatus` ใน `OrderResponse`

#### ผลการรันตรวจสอบหลังแก้ไข
- Backend `npm test`: **PASS** (5/5 ไฟล์, **27/27 tests ผ่าน**)
- Backend `npx tsc --noEmit`: **PASS** (0 errors)
- Frontend `npx tsc --noEmit`: **PASS** (0 errors)
- Frontend `npm run lint`: **PASS** (**0 errors, 0 warnings**)
- Frontend `npm run build`: **PASS** (7/7 static pages)

---

## User (2026-12-17T01:29:10+07:00)

Export บทสนทนากับ AI เป็น Markdown สร้างไว้ ai-log/sessions/

### Assistant

> **Tools used:** `run_command`, `read_file`, `write_file`

สร้างไฟล์ `ai-log/sessions/2026-12-17-code-audit-bugfix-refactor.md` เรียบร้อยแล้วครับ
