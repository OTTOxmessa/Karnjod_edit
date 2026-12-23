# PROGRESS — บันทึกความคืบหน้า Karnjod (ค้านจด)

อัปเดตไฟล์นี้ทุกครั้งที่ทำงานเสร็จหนึ่งช่วง เขียนสั้นๆ ว่าทำอะไร ติดอะไร และขั้นต่อไปคืออะไร
รหัส FR / NFR อ้างอิงจาก [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

## สถานะรวม

### ระยะที่ 1: แกนหลักในแชท (เสร็จสิ้นแกนหลัก)

| สัปดาห์ | เป้าหมาย | สถานะ |
| --- | --- | --- |
| 0 | วางหัวข้อ, requirement, โครงโปรเจกต์ | ✅ เสร็จ |
| 1 | บอทตอบได้ + บันทึกด้วย regex (FR-01, 02) | ✅ ทดสอบใน LINE จริงผ่าน (26 พ.ย.) |
| 2 | ใส่ AI: แปลงข้อความ, Flex ยืนยัน, ถามตอบ (FR-03, 04, 07, 08) | ✅ ทดสอบในแชทผ่านครบ (27 พ.ย.) |
| 3 | อ่านสลิป (FR-05, 06) | ✅ ทดสอบกับสลิปจริงผ่าน (27 พ.ย.) |
| 4 | โหมดกลุ่ม + เคลียร์บิล (FR-10, 11, 12) | 🧊 แช่แข็งเฉพาะแชท (test 100 เคส — เหลือเก็บเทสต์เคสย่อยก่อนปิดเฟส) |

### ระยะที่ 2: แผนพัฒนาฉบับปรับปรุง (5 เฟส)

| เฟส | เป้าหมาย | สถานะ |
| --- | --- | --- |
| Phase 1 | ฐานข้อมูล Docker & โครงพร้อมขึ้น Cloud (`DIRECT_URL`, 3 ตารางใหม่, `StorageAdapter`, Freeze โหมดกลุ่ม) | ⬜ รอเริ่ม |
| Phase 2 | ระบบรอ AI นานขึ้น (`ai_jobs`, Hybrid Push + สวิตช์ `push\|poll`, ปุ่มลองใหม่) | ⬜ รอเริ่ม |
| Phase 3 | ยกระดับ UI/UX แชท (Rich Menu 6 ช่อง, Flex/Carousel) & LIFF Dashboard (FR-09, 14, 15) | 🟡 มีหน้า LIFF เปล่า |
| Phase 4 | Report Designer & Export: PDF หน้าแรกแดชบอร์ด + Excel `.xlsx` + CSV (FR-16, 18, 19, 20) | ⬜ รอเริ่ม |
| Phase 5 | PDPA (FR-17), Privacy Policy/Terms, เตรียม Deploy ขึ้น Cloud, README, เดโม | ⬜ รอเริ่ม |

---

## บันทึก

### ระยะที่ 2: แผนพัฒนาฉบับปรับปรุง (5 เฟส)


| เฟส | เป้าหมาย | สถานะ |
| --- | --- | --- |
| Phase 1 | ฐานข้อมูล Docker & โครงพร้อมขึ้น Cloud (`DIRECT_URL`, 3 ตารางใหม่, `StorageAdapter`, Freeze โหมดกลุ่ม) | ✅ เสร็จ (20 ธ.ค.) |
| Phase 2 | ระบบรอ AI นานขึ้น (`ai_jobs`, Hybrid Push + สวิตช์ `push\|poll`, ปุ่มลองใหม่) | ✅ ทดสอบใน LINE จริงผ่านครบ (20 ธ.ค.) |
| Phase 3 | ยกระดับ UI/UX แชท (Rich Menu 6 ช่อง, Flex/Carousel) & LIFF Dashboard (FR-09, 14, 15) | ✅ ทดสอบใน LINE จริงผ่านครบ (21 ธ.ค.) |
| Phase 4 | Report Designer & Export: PDF หน้าแรกแดชบอร์ด + Excel `.xlsx` + CSV (FR-16, 18, 19, 20) | ⬜ รอเริ่ม |
| Phase 5 | PDPA (FR-17), Privacy Policy/Terms, เตรียม Deploy ขึ้น Cloud, README, เดโม | ⬜ รอเริ่ม |

### 2026-12-21 — ปิด Phase 3: LIFF Dashboard, Rich Menu 6 ช่อง & อัปเกรด UI/UX แชท

**ทำอะไรไปแล้ว**
- **Backend REST API (`apps/api/src/liff-api/`):**
  - เพิ่ม `LiffAuthGuard` ตรวจ LINE ID Token ผ่าน LINE OAuth2 Verify API (`LINE_LOGIN_CHANNEL_ID`) พร้อม cache 60 วิ
  - เพิ่ม `LiffApiController` / `LiffApiService` ครบ 9 endpoints (`/api/dashboard`, `/api/categories`, `/api/transactions` CRUD, `/api/budgets` FR-09)
  - ปรับ `apps/api/src/main.ts` ให้ NestJS เสิร์ฟหน้า static ของ `apps/liff/dist` ที่ `/liff` เพื่อใช้โดเมน ngrok เดียวกับ Webhook
- **LIFF Dashboard (`apps/liff/`):**
  - พัฒนาหน้าเว็บ Mobile-first ครบ 3 แท็บ: ภาพรวมกราฟ Recharts (Pie + Daily Bar), รายการ (ค้นหา/กรอง/เพิ่ม/แก้/ลบ + ปุ่ม `+`) และงบประมาณรายเดือนพร้อมแถบเตือนใกล้เต็ม/เกินงบ (FR-09, FR-14, FR-15)
  - รองรับ query `?tab=transactions` และ `?tab=budgets` สำหรับเปิดตรงแท็บจาก Rich Menu
- **ยกระดับ UI/UX แชท & Rich Menu:**
  - สร้างและติดตั้ง **Rich Menu 6 ช่อง** (`เมนู Karnjod`) ผ่านสคริปต์ `apps/api/src/scripts/setup-rich-menu.ts` ด้วย `sharp`
  - เพิ่ม Onboarding Carousel 3 หน้า (`follow` และคำสั่ง `วิธีใช้`), ปุ่มลัด Quick Reply ใต้สรุปเดือน/คำตอบ AI, แสดงวันที่บนการ์ดบันทึกรายการ และจัดบรรทัดการ์ด `poll` ให้อ่านง่ายบนมือถือ
- **ทดสอบ:** Unit test ฝั่ง API ผ่านครบ (21 test suites / 111 tests), build หน้า LIFF ผ่าน และทดสอบเปิด LIFF ผ่าน LINE จริงสำเร็จ

**ติดปัญหา / เรียนรู้อะไร**
- **Express 5 (`path-to-regexp` v8):** ใช้ wildcard `'/liff/*'` ไม่ได้ → เปลี่ยนมาใช้ `expressApp.use('/liff', ...)` แทน
- **Vite env ที่ root monorepo:** ต้องตั้ง `envDir: '../..'` ใน `vite.config.ts` และปล่อย `VITE_API_URL=""` ว่างไว้ เพื่อให้มือถือยิง `/api` ผ่านโดเมน ngrok เดียวกันได้
- **Recharts TypeScript Tooltip:** เปลี่ยนชนิด `formatter` เป็น `(v) => ... Number(v ?? 0)` ให้ผ่าน `strict: true`

**ขั้นต่อไป (Phase 4 — Report Designer & Export)**
- [ ] สร้าง Backend Report API (`ReportTemplate` CRUD + `GeneratedReport` Export PDF / Excel `.xlsx` / CSV)
- [ ] ออกแบบเอกสาร PDF หน้าแรกเป็น Dashboard + กราฟ รองรับฟอนต์ภาษาไทย และ Excel `.xlsx` แยกชีต Dashboard + Transactions (FR-18, FR-19, FR-20)
- [ ] เพิ่มแท็บ **รายงาน (Report Designer)** ใน `apps/liff` พร้อม Live Preview, เลือกธีม/สี, บันทึกเทมเพลต และกดดาวน์โหลดไฟล์

### 2026-12-20 — จบ Phase 1 & Phase 2: โครงพร้อม Cloud + ระบบรอ AI นานขึ้น (Hybrid Push/Poll)

**ทำอะไรไปแล้ว**
- **Phase 1 (ฐานข้อมูล & โครงพร้อมขึ้น Cloud):**
  - เพิ่ม `directUrl = env("DIRECT_URL")` และ 3 ตารางใหม่ (`AiJob`, `ReportTemplate`, `GeneratedReport`) พร้อม enum ที่เกี่ยวข้องใน `apps/api/prisma/schema.prisma` และรัน migration บน PostgreSQL 16 (Docker พอร์ต `5433`) เรียบร้อย
  - ปรับชั้นเก็บไฟล์เป็น `StorageAdapter` รองรับการสลับไดรเวอร์ผ่าน `STORAGE_DRIVER`
  - แช่แข็งโหมดกลุ่มไว้เฉพาะในแชทตามแผน (Feature Freeze)
- **Phase 2 (ระบบรอ AI นานขึ้น > 1 นาที):**
  - เพิ่ม `AiJobService` รองรับ Hybrid Reply (`AI_REPLY_DEADLINE_MS`, `AI_MAX_WAIT_MS`) และสวิตช์สลับโหมดตอบช้า `AI_SLOW_REPLY_MODE=push|poll`
  - อัปเดต `LineEventHandler` และ `postback.ts` รองรับ `jobpoll` (กดปุ่มเช็กผลลัพธ์) และ `jobretry` (ปุ่มลองใหม่อีกครั้งเมื่อ AI ขัดข้อง)
  - เขียน unit test เพิ่ม ผ่านทั้งหมด **19 test suites (104 tests)**
  - ทดสอบในแชท LINE จริงผ่านครบทุกโหมด: `REPLY` ปกติ, `PUSH` คั่นเวลาแล้วเด้งตาม, `POLL` กดปุ่มเช็กผลลัพธ์, ปุ่มลองใหม่, อ่านสลิป, คำสั่งสรุป และตรวจข้อมูลใน `npx prisma studio` ตาราง `AiJob` เรียบร้อย
- **เตรียมเริ่ม Phase 3:** สร้าง LINE Login channel ใต้ Provider เดิม และสร้าง LIFF App เสร็จแล้ว

**ติดปัญหา / เรียนรู้อะไร**
- VS Code แจ้ง `Cannot find name 'jest'.ts(2304)` ใน `ai-job.service.spec.ts` แม้ `npm test` ผ่าน — เกิดจาก `"**/*.spec.ts"` อยู่ใน `exclude` ของ `apps/api/tsconfig.json` แก้โดยเอาออกจาก `exclude` และ Restart TS Server
- แก้ TypeScript type error (`Promise<unknown>`) ในโค้ดงานเบื้องหลังให้ผ่าน `strict: true`

**ขั้นต่อไป (Phase 3 — UI/UX แชท & LIFF Dashboard)**
- [ ] เพิ่ม Backend REST API (`/api/*`) พร้อม `LiffAuthGuard` ตรวจ LINE ID Token (NFR-02)
- [ ] เสิร์ฟหน้า `apps/liff/dist` ผ่าน NestJS ที่ `/liff` เพื่อใช้ ngrok Free ตัวเดียวกับ Webhook
- [ ] สร้างหน้า LIFF Dashboard (FR-14, FR-15): กราฟ Recharts, ค้นหา/เพิ่ม/แก้/ลบรายการ และตั้งงบประมาณ (FR-09)
- [ ] อัปเกรดการ์ด Flex แสดงวันที่รายการ และตั้ง Rich Menu 6 ช่องใน LINE OA

### 2026-12-19 — ปรับแผนพัฒนาและเพิ่ม Requirement ใหม่

**การตัดสินใจสำคัญ**
- **ฐานข้อมูลและไฟล์:** ใช้ PostgreSQL 16 บน Docker (`localhost:5433`) ระหว่างพัฒนาต่อไปก่อน แต่วางโครง Prisma (`DATABASE_URL` + `DIRECT_URL`) และขยาย `SlipStorage` เป็น `StorageAdapter` (`STORAGE_DRIVER=local|gcs`) เพื่อให้ย้ายขึ้น Cloud (เช่น Neon + GCS/R2) ได้โดยเปลี่ยนแค่ `.env`
- **โหมดกลุ่ม (ทางเลือก B — Feature Freeze):** แช่แข็งโหมดกลุ่มไว้เฉพาะในแชท ไม่ดึงเข้า LIFF และไม่ออกเอกสารให้กลุ่ม เพื่อโฟกัสประสบการณ์การเงินส่วนตัวเป็นหลัก
- **การรอ AI นานขึ้น (> 1 นาที):** ใช้แนวทาง **Hybrid Push + สวิตช์สลับ (`AI_SLOW_REPLY_MODE=push|poll`)** — เสร็จใน 45 วิ ตอบด้วย Reply API ฟรีตามเดิม; เกิน 45 วิ ส่งข้อความคั่นเวลาก่อน token หมดอายุ และรอเบื้องหลังต่อได้สูงสุด 3 นาทีผ่านตาราง `ai_jobs`
- **UI/UX และ LIFF:** เพิ่ม Rich Menu 6 ช่อง, ปรับ Onboarding เป็น Carousel, เพิ่ม Quick Reply ตามบริบท และพัฒนา `apps/liff` แบบ Mobile-first (Dashboard, จัดการรายการ + ปุ่ม `+`, งบประมาณ FR-09)
- **ฟังก์ชันใหม่ (Report Designer & Export):** เพิ่ม FR-18, FR-19, FR-20 ออกแบบเอกสารรายรับ-รายจ่ายใน LIFF พร้อม Live Preview และบันทึก Template ส่งออกได้ทั้ง **PDF** (หน้าแรกเป็นแดชบอร์ดพร้อมกราฟ + ฟอนต์ไทย) และ **Excel `.xlsx`** (แยกชีต Dashboard + Transactions)
- อัปเดต `REQUIREMENTS.md` และ `PROGRESS.md` ให้ตรงกับแผนใหม่แล้ว

**ขั้นต่อไป (Phase 1 — ฐานข้อมูล Docker & โครงพร้อมขึ้น Cloud)**
- [ ] อัปเดต `apps/api/prisma/schema.prisma`: เพิ่ม `directUrl` และสร้าง 3 ตารางใหม่ (`ai_jobs`, `report_templates`, `generated_reports`)
- [ ] รัน `npx prisma migrate dev` และตรวจสอบ `prisma/seed.ts` ให้รันซ้ำได้โดยไม่ซ้ำ
- [ ] ปรับ `SlipStorage` เป็น `StorageAdapter` กลางที่รองรับทั้งรูปสลิปและไฟล์รายงาน และสลับ `local`/`cloud` ด้วย `STORAGE_DRIVER`
- [ ] เพิ่ม `.env.production.example` และอัปเดต `.env.example` ให้มีตัวแปรใหม่ครบ (`DIRECT_URL`, `STORAGE_DRIVER`, `AI_REPLY_DEADLINE_MS`, `AI_MAX_WAIT_MS`, `AI_SLOW_REPLY_MODE`)
- [ ] เก็บงานค้างเดิม: ปิด Auto-response ใน OA Manager, ลบรายการทดสอบที่ผิดใน Prisma Studio, ทดสอบเคสย่อยโหมดกลุ่มที่ค้างแล้วแช่แข็ง, และ push โค้ดขึ้น GitHub

---

### 2026-11-23 — วางแผนและโครงโปรเจกต์

**ทำอะไรไปแล้ว**
- เลือกหัวข้อบอทการเงินใน LINE (ตอนนั้นตั้งชื่อชั่วคราวว่า "น้องตังค์") (บอทการเงินใน LINE + AI) จากตัวเลือก 3 หัวข้อ
- เขียน requirement ครบ: FR 17 ข้อ, NFR 7 ข้อ, ส่วนที่ใช้ AI, ข้อจำกัด LINE, tech stack, ฐานข้อมูล, แผน 5 สัปดาห์
- วางโครงโปรเจกต์แบบ monorepo (npm workspaces): `apps/api` (NestJS) และ `apps/liff` (Next.js)
- `docker-compose.yml` สำหรับ PostgreSQL 16 และ `.env.example`
- Prisma schema ครบ 11 ตาราง (รวม `AiLog`) เงินเก็บเป็นสตางค์ทั้งหมด
- Backend:
  - `POST /line/webhook` ตรวจ `X-Line-Signature` จาก raw body แล้วตอบ 200 ทันที ประมวลผลเบื้องหลัง (NFR-02, NFR-04)
  - event `follow` → สร้างผู้ใช้ + ข้อความต้อนรับ (FR-01)
  - ข้อความ "กาแฟ 65" หรือ "ข้าว 50 น้ำ 15 ค่ารถ 30" → `quickParse` (regex) → บันทึกลงฐานข้อมูล (FR-02, FR-03 แบบไม่ใช้ AI)
  - ข้อความ "สรุป" → ยอดรายรับ/รายจ่ายเดือนนี้
  - `AiProvider` interface + Zod schema สำหรับ AI (ตอนนี้ใช้ `StubAiProvider` ไปก่อน)
  - `split.ts`: หารเท่ากันแบบไม่เสียเศษสตางค์ + เคลียร์บิลแบบ greedy (FR-12)
  - `GET /health`
- Unit test 10 เคส (quick-parser 5, split 5) **ผ่านทั้งหมด** และ `tsc` compile ผ่าน
- LIFF: หน้าแรกที่ `liff.init()` แล้วแสดงชื่อผู้ใช้

**ยังไม่ได้ทดสอบ / ข้อควรรู้**
- ยังไม่ได้รัน `prisma migrate` กับฐานข้อมูลจริง (ต้องรันบนเครื่องตัวเอง ดูขั้นตอนใน README)
- ยังไม่ได้ต่อ webhook กับ LINE จริง ต้องสร้าง channel และใช้ ngrok ก่อน
- ยังไม่ได้ `npm install` ฝั่ง `apps/liff`

**ขั้นต่อไป (สัปดาห์ 1)**
- [x] สร้าง LINE Official Account + เปิด Messaging API (24 พ.ย.)
- [x] คัดลอก `.env.example` เป็น `.env` แล้วใส่ `LINE_CHANNEL_SECRET` (ยังขาด access token — ดูบันทึก 24 พ.ย.)
- [x] `npm install` (26 พ.ย. — ครั้งแรกเน็ตหลุด ECONNRESET, ลองใหม่ผ่าน)
- [x] `npm run db:up` — ย้าย port ฝั่งเครื่องเป็น **5433** เพราะ 5432 มีโปรแกรมอื่นใช้อยู่ (แก้ `docker-compose.yml`, `.env`, `.env.example` แล้ว)
- [x] ใช้ `.env` ไฟล์เดียวที่ root: เพิ่ม `apps/api/prisma.config.ts` ให้ Prisma โหลด `../../.env` เอง (แทน `package.json#prisma` ที่ถูก deprecate) และลบ `apps/api/.env` ที่ซ้ำออก
- [x] `npx prisma migrate dev --name init` + seed หมวดหมู่ผ่าน (26 พ.ย.)
- [x] `npm run dev:api` รันผ่าน — Nest start สำเร็จ, ต่อฐานข้อมูลได้, route `/health` และ `/line/webhook` พร้อม (26 พ.ย.)
- [x] ngrok รันได้แล้ว — URL `https://device-overstate-kite.ngrok-free.dev` (26 พ.ย.)
- [x] ตั้ง Webhook URL `https://device-overstate-kite.ngrok-free.dev/line/webhook` + เปิด Use webhook (26 พ.ย.)
- [x] ทดสอบใน LINE: "กาแฟ 65" → บันทึก + หมวดอาหารและเครื่องดื่ม ✅, "สรุป" → รายจ่าย 65 บาท ✅ (26 พ.ย.)
- [x] ทดสอบข้อความต้อนรับของเราเอง (บล็อก/เลิกบล็อก) — ขึ้น "สวัสดี! ค้านจดช่วยจด..." ✅ (26 พ.ย.)
- [x] 🐞 แก้บั๊ก: "รับเงิน 509" ถูกบันทึกเป็นรายจ่าย → เพิ่มคำบอกรายรับ (รับเงิน, เงินเข้า, โอนเข้า, ได้รับ, ขายได้, เงินคืน ฯลฯ) + test เพิ่ม รวม 15 เคสผ่าน (26 พ.ย.)
- [ ] รัน `npm run prisma:seed` ใหม่ (อัปเดต keyword หมวดรายได้อื่น) และลบรายการ "รับเงิน 509" ที่บันทึกผิดผ่าน `npx prisma studio`
- [x] สร้าง repo บน GitHub และ push ครั้งแรก (24 พ.ย.)
- [x] seed หมวดหมู่กลาง — เขียนสคริปต์แล้ว (24 พ.ย.) รันด้วย `npm run prisma:seed` หลัง migrate

---

### 2026-11-24 — สร้าง LINE Official Account

**ทำอะไรไปแล้ว**
- ตัดสินใจใช้ชื่อบัญชี LINE OA ว่า **"ค้านจด"**
- แก้ข้อความต้อนรับใน `line-event.handler.ts` ให้ใช้ชื่อ "ค้านจด"
- สร้าง LINE OA สำเร็จ: ชื่อ "ค้านจด" · Basic ID `@742heckk` · ประเภท ผู้เชี่ยวชาญ / ไอที,คอมพิวเตอร์

**ขั้นต่อไป**
- [x] สร้าง OA ให้เสร็จ
- [x] ตั้งค่า → เปิดใช้ Messaging API (สร้าง Provider แล้ว) · Channel ID `2012770392`
- [x] ใส่ Channel secret ใน `.env` แล้ว (ตัดสินใจใช้ secret เดิม ไม่ออกใหม่) — `.env` อยู่ใน `.gitignore`
- [x] ออก Channel access token (long-lived) แล้วใส่ใน `.env` (26 พ.ย.)
- [x] Chat ปิด, Greeting message ปิด (26 พ.ย.) — [ ] ปิด Auto-response messages
- [x] เปิด Webhooks แล้ว
- [x] เตรียม repo สำหรับ GitHub: `.gitignore` (กัน `.env`, key, node_modules, build), `.gitattributes`, CI workflow — ตรวจแล้วไม่มี secret ในไฟล์ที่จะขึ้น
- [x] push ครั้งแรกขึ้น repo https://github.com/OTTOxmessa/Karnjod (commit `75c7d6d`, 38 ไฟล์, ไม่มี `.env`)
- [x] GitHub Actions (CI) รันผ่าน (26 พ.ย.)
- [ ] (Phase 5) ทำหน้า Privacy Policy / Terms of Use แล้วใส่ลิงก์ในหน้าตั้งค่า Provider (ตอนนี้เว้นว่างไว้)

---

### 2026-11-24 — เปลี่ยนชื่อโปรเจกต์เป็น Karnjod

**ทำอะไรไปแล้ว**
- ชื่อโปรเจกต์ใช้ **Karnjod** (ทับศัพท์จาก "ค้านจด") ทุกที่: README, REQUIREMENTS, PROGRESS, `package.json` (`karnjod`), title หน้า LIFF, คอมเมนต์ใน schema, เอกสารออนไลน์
- ชื่อที่โชว์ใน LINE เปลี่ยนเป็น "Karnjod" แล้ว (ผู้ใช้เปลี่ยนเองใน OA Manager) — ข้อความต้อนรับในแชทยังให้บอทเรียกตัวเองว่า "ค้านจด"
- ชื่อฐานข้อมูล / user / password ใน `docker-compose.yml`, `.env.example`, `.env` เปลี่ยนจาก `nongtang` → `karnjod`
- repo GitHub ชื่อ Karnjod อยู่แล้ว

**ขั้นต่อไป**
- [x] เปลี่ยนชื่อโฟลเดอร์ `O:\in_out_come` → `O:\Karnjod` แล้ว (git และ remote ยังอยู่ครบ)
- [x] commit + push การเปลี่ยนชื่อแล้ว (`81da5ea`)
- [ ] ชื่อเอกสาร requirement ออนไลน์ในรายการ artifact ต้องเปลี่ยนเองบน claude.ai (ข้างในแก้แล้ว)

---

### 2026-11-24 — ทบทวน tech stack ตามความเหมาะสมของระบบ

**ทำอะไรไปแล้ว**
- หลักการใหม่: เลือกเทคโนโลยีที่ดีที่สุดสำหรับระบบ ไม่ใช่เพื่อเติมเรซูเม่
- คงไว้: TypeScript + NestJS (backend), PostgreSQL + Prisma, Jest, Docker Compose
- **เปลี่ยน LIFF จาก Next.js เป็น Vite + React** — LIFF ทำงานฝั่ง browser ล้วน ไม่ได้ใช้ SSR จึงใช้ SPA ที่เบาและ deploy เป็น static ได้
  - ลบ `app/`, `lib/`, `next.config.mjs` → ใหม่: `index.html`, `vite.config.ts`, `src/{main,App}.tsx`, `src/liff.ts`
  - ตัวแปร env: `NEXT_PUBLIC_*` → `VITE_LIFF_ID`, `VITE_API_URL` (แก้ใน `.env` และ `.env.example` แล้ว)
  - ทดสอบแล้ว: `tsc` ผ่าน, `vite build` ผ่าน
- บันทึกเรื่อง deploy: backend ต้องอยู่บน host ที่ไม่หลับ เพราะ reply token ใช้ได้ราว 1 นาที

**ขั้นต่อไป**
- [x] commit + push การเปลี่ยนชื่อ + เปลี่ยน stack แล้ว (`81da5ea`)

---

### 2026-11-24 — หมวดหมู่อัตโนมัติ (ไม่ใช้ AI)

**ทำอะไรไปแล้ว**
- `default-categories.ts`: หมวดกลาง 9 หมวด (รายจ่าย 7 / รายรับ 2) พร้อม keyword ภาษาไทย/อังกฤษ
- `prisma/seed.ts` + `npm run prisma:seed`: สร้าง/อัปเดตหมวดกลาง รันซ้ำได้ไม่ซ้ำ
- `categorize.ts`: เดาหมวดจาก keyword — คำยาวสุดชนะ ("ค่าน้ำ" → ที่พักและบิล, "น้ำ" → อาหาร), ไม่ตรงใช้ "อื่นๆ"/"รายได้อื่น", หมวดของผู้ใช้เองชนะหมวดกลาง
- บันทึกรายการจากแชทตอนนี้ใส่หมวดให้ และข้อความตอบกลับแสดงหมวด เช่น `- กาแฟ 65 บาท (อาหารและเครื่องดื่ม)`
- unit test เพิ่มเป็น 14 เคส ผ่านทั้งหมด, `tsc` ผ่าน
- commit + push แล้ว (`310cd0d`)

---

### 2026-11-26 — บอทตอบใน LINE จริงได้แล้ว 🎉 (จบสัปดาห์ 1)

**ทำอะไรไปแล้ว**
- `npm install` ผ่าน (ครั้งแรกเน็ตหลุด), PostgreSQL ใน Docker ที่ port 5433, migrate + seed ผ่าน
- ใช้ `.env` ไฟล์เดียวที่ root ผ่าน `apps/api/prisma.config.ts`
- ใส่ Channel access token, ปิด Chat/Greeting/Auto-response, เปิด Webhooks
- ngrok (บัญชีฟรี) → `https://device-overstate-kite.ngrok-free.dev/line/webhook`
- ทดสอบในแชทจริง: "กาแฟ 65" → `บันทึกแล้ว - กาแฟ 65 บาท (อาหารและเครื่องดื่ม)`, "สรุป" → รายรับ 0 / รายจ่าย 65 บาท

**วิธีเปิดระบบทุกครั้ง**
1. เปิด Docker Desktop (รอจนขึ้น Engine running)
2. `npm run dev` ที่ `O:\Karnjod` (หน้าต่างที่ 1) — เปิดฐานข้อมูลแล้วรัน backend ให้ในคำสั่งเดียว
3. `ngrok http 3000` (หน้าต่างที่ 2)
- ถ้า backend ขึ้น `Can't reach database server at localhost:5433` = ลืมเปิด Docker / ฐานข้อมูล (เจอ 27 พ.ย.) — ถ้า URL เปลี่ยน ต้องแก้ Webhook URL ใน LINE Developers Console

**ขั้นต่อไป (สัปดาห์ 2 — ใส่ AI)**
- [x] push ขึ้น GitHub ครบ (`cb89962`) + CI ผ่าน (26 พ.ย.)
- [x] เลือกผู้ให้บริการ AI: **Gemini** (free tier) — ใส่ `AI_API_KEY` + `AI_MODEL=gemini-3.8-flash` ใน `.env` แล้ว (26 พ.ย.)
- [x] เขียน `GeminiProvider` (`@google/genai`) — JSON ตาม schema + ตรวจด้วย Zod, อ่านสลิปเตรียมไว้ (26 พ.ย.)
- [x] บอทเรียก AI เมื่อ regex อ่านไม่ออก + จุดกำลังพิมพ์ + ตอบเมื่อโควตาเต็ม/AI ขัดข้อง + บันทึก `AiLog` ทุกครั้ง — test 18 เคสผ่าน, tsc ผ่าน
- [x] เปลี่ยนรุ่นหลักเป็น `gemini-3.1-flash-lite` (stable, คนใช้น้อยกว่า, รองรับ structured output) สำรอง `gemini-3.7-flash,gemini-3.8-flash`
- [x] ทดสอบด้วย Flash-Lite (26 พ.ย. 10:25) ✅ "ได้ค่าขนมจากพ่อ 500" → รายรับ/รายได้อื่น, "lunch 120" → อาหาร, "สวัสดี" → อธิบายวิธีพิมพ์ ไม่บันทึก
- [x] 🐞 แก้: AI ล่มแล้วระบบใช้ผล regex ที่ไม่มั่นใจ → บันทึกผิด (10:12) — ตอนนี้ตอบให้ส่งใหม่แทน
- [ ] ลบรายการที่บันทึกผิดระหว่างทดสอบ (ผ่าน `npx prisma studio`)
- [x] Flex Message ยืนยัน + ปุ่มเปลี่ยนหมวด/ยกเลิก (FR-04) — เขียนแล้ว 27 พ.ย.
- [x] ถามตอบด้วย tool calling (FR-07) และสรุปเดือนพร้อมคำแนะนำ (FR-08) — เขียนแล้ว 27 พ.ย.

---

### 2026-11-27 — สัปดาห์ 2 ครบทุกข้อ (FR-04, FR-07, FR-08)

**ทำอะไรไปแล้ว**
- **FR-04 การ์ดยืนยัน (Flex Message):** บันทึกแล้วตอบเป็นการ์ด 1 ใบต่อ 1 รายการ (หลายรายการเป็น carousel สูงสุด 12) มีปุ่ม **ยกเลิก** และ **เปลี่ยนหมวด** (จำโน้ตเป็น keyword ในหมวดของผู้ใช้)
- **FR-07 ถามตอบ:** AI แยก intent ได้ 3 แบบ (`record` / `question` / `other`) เรียกฟังก์ชัน `get_totals`, `get_category_breakdown`, `list_transactions` ที่โค้ดเรารันจริงและกรองด้วย userId เสมอ
- **FR-08 สรุปเดือน:** "สรุป" แสดงชื่อเดือนแบบ พ.ศ., รายรับ, รายจ่าย, คงเหลือ, รายจ่ายตามหมวด 5 อันดับ + 💡 คำแนะนำ 2–3 ประโยคจาก AI
- เพิ่ม **สร้างหมวดเองได้** ผ่าน Quick Reply + `pendingAction` ในตาราง User
- migration `20261127023307_pending_action` สร้างแล้ว, test 41 เคสผ่าน, ทดสอบในแชทจริงผ่านครบ

---

### 2026-11-27 — สัปดาห์ 3: อ่านสลิป (FR-05, FR-06)

**ทำอะไรไปแล้ว**
- ส่งรูปในแชท → ดาวน์โหลดจาก LINE (จำกัด 10 MB) → หมุน/ย่อด้วย `sharp` → AI อ่านรูป
- แสดงการ์ดให้ตรวจก่อนบันทึก ปุ่ม [บันทึก] [ไม่บันทึก]
- **กันซ้ำ (FR-06):** อ่าน QR บนสลิปด้วย `jsQR` (`@@unique([userId, transRef])`) และเตือน ⚠️ เมื่อยอดเท่ากันในช่วง ±2 นาทีกรณีไม่มี QR
- เก็บรูปผ่าน `SlipStorage` interface (local ที่ `apps/api/storage/slips`)
- ทดสอบกับสลิปจริง K PLUS, สลิปซ้ำ, ใบเสร็จร้านยา และรูปอาหารผ่านครบ, test 51 เคสผ่าน

---

### 2026-11-27 — สัปดาห์ 4: โหมดกลุ่ม (FR-10, FR-11, FR-12)

**ทำอะไรไปแล้ว**
- โค้ดใน `apps/api/src/group/`: `group-parser.ts`, `group-ledger.ts`, `group.service.ts`, `group-messages.ts`, `group-event.handler.ts`
- ทดสอบรอบแรกในกลุ่มจริง 3 คนผ่าน และแก้ 3 จุดจากการทดสอบ (test 100 เคสผ่าน)
- *(อัปเดต 19 ธ.ค. 2569)* ตัดสินใจ **แช่แข็ง (Feature Freeze)** โหมดกลุ่มไว้เฉพาะในแชท ไม่ขยายเข้า LIFF/รายงาน

**ขั้นต่อไป (เก็บงานก่อน Freeze)**
- [ ] ทดสอบต่อ: แท็กเพื่อน, หาร N ผิด, ยกเลิก, เคลียร์บิล, จ่ายแล้ว, ปิดทริป, เริ่มทริปใหม่
- [ ] commit migration ใหม่ + push

---

### แม่แบบสำหรับบันทึกครั้งต่อไป

```
### YYYY-MM-DD — <หัวข้อ>

**ทำอะไรไปแล้ว**
-

**ติดปัญหา / เรียนรู้อะไร**
-

**ขั้นต่อไป**
- [ ]
```