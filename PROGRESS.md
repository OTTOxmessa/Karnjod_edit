# PROGRESS — บันทึกความคืบหน้า Karnjod (ค้านจด)

อัปเดตไฟล์นี้ทุกครั้งที่ทำงานเสร็จหนึ่งช่วง เขียนสั้นๆ ว่าทำอะไร ติดอะไร และขั้นต่อไปคืออะไร
รหัส FR / NFR อ้างอิงจาก [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

## สถานะรวม

| สัปดาห์ | เป้าหมาย | สถานะ |
| --- | --- | --- |
| 0 | วางหัวข้อ, requirement, โครงโปรเจกต์ | ✅ เสร็จ |
| 1 | บอทตอบได้ + บันทึกด้วย regex (FR-01, 02) | 🟡 เขียนโค้ดแล้ว ยังไม่ได้ต่อ LINE จริง |
| 2 | ใส่ AI: แปลงข้อความ, Flex ยืนยัน, ถามตอบ (FR-03, 04, 07, 08) | ⬜ ยังไม่เริ่ม |
| 3 | อ่านสลิป (FR-05, 06) | ⬜ ยังไม่เริ่ม |
| 4 | โหมดกลุ่ม + เคลียร์บิล (FR-10, 11, 12) | 🟡 อัลกอริทึมหารบิลเขียนแล้ว + test ผ่าน |
| 5 | LIFF Dashboard, Rich Menu, deploy, README, เดโม (FR-14, 15) | 🟡 มีหน้า LIFF เปล่า (Vite + React) |

---

## บันทึก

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
- [ ] `npm install` → `npm run db:up` → `npx prisma migrate dev --name init` (ใน `apps/api`)
- [ ] รัน `npm run dev:api` + `ngrok http 3000` แล้วตั้ง Webhook URL เป็น `https://<ngrok>/line/webhook`
- [ ] ทดสอบใน LINE: แอดเพื่อน, พิมพ์ "กาแฟ 65", พิมพ์ "สรุป"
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
- [ ] ออก Channel access token (long-lived) แล้วใส่ `LINE_CHANNEL_ACCESS_TOKEN` ใน `.env`
- [ ] ปิดข้อความตอบกลับอัตโนมัติ เปิด Webhook
- [x] เตรียม repo สำหรับ GitHub: `.gitignore` (กัน `.env`, key, node_modules, build), `.gitattributes`, CI workflow — ตรวจแล้วไม่มี secret ในไฟล์ที่จะขึ้น
- [x] push ครั้งแรกขึ้น repo https://github.com/OTTOxmessa/Karnjod (commit `75c7d6d`, 38 ไฟล์, ไม่มี `.env`)
- [ ] เช็กว่า GitHub Actions (CI) รันผ่าน — ดูที่แท็บ Actions ของ repo
- [ ] (สัปดาห์ 5) ทำหน้า Privacy Policy / Terms of Use แล้วใส่ลิงก์ในหน้าตั้งค่า Provider (ตอนนี้เว้นว่างไว้)

---

### 2026-11-24 — เปลี่ยนชื่อโปรเจกต์เป็น Karnjod

**ทำอะไรไปแล้ว**
- ชื่อโปรเจกต์ใช้ **Karnjod** (ทับศัพท์จาก "ค้านจด") ทุกที่: README, REQUIREMENTS, PROGRESS, `package.json` (`karnjod`), title หน้า LIFF, คอมเมนต์ใน schema, เอกสารออนไลน์
- ชื่อที่โชว์ใน LINE เปลี่ยนเป็น "Karnjod" แล้ว (ผู้ใช้เปลี่ยนเองใน OA Manager) — ข้อความต้อนรับในแชทยังให้บอทเรียกตัวเองว่า "ค้านจด"
- ชื่อฐานข้อมูล / user / password ใน `docker-compose.yml`, `.env.example`, `.env` เปลี่ยนจาก `nongtang` → `karnjod`
- repo GitHub ชื่อ Karnjod อยู่แล้ว

**ขั้นต่อไป**
- [x] เปลี่ยนชื่อโฟลเดอร์ `O:\in_out_come` → `O:\Karnjod` แล้ว (git และ remote ยังอยู่ครบ)
- [x] commit การเปลี่ยนชื่อแล้ว (`81da5ea`) — ยังไม่ได้ push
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
- [x] commit การเปลี่ยนชื่อ + เปลี่ยน stack แล้ว (`81da5ea`) — [ ] ยังไม่ได้ push

---

### 2026-11-24 — หมวดหมู่อัตโนมัติ (ไม่ใช้ AI)

**ทำอะไรไปแล้ว**
- `default-categories.ts`: หมวดกลาง 9 หมวด (รายจ่าย 7 / รายรับ 2) พร้อม keyword ภาษาไทย/อังกฤษ
- `prisma/seed.ts` + `npm run prisma:seed`: สร้าง/อัปเดตหมวดกลาง รันซ้ำได้ไม่ซ้ำ
- `categorize.ts`: เดาหมวดจาก keyword — คำยาวสุดชนะ ("ค่าน้ำ" → ที่พักและบิล, "น้ำ" → อาหาร), ไม่ตรงใช้ "อื่นๆ"/"รายได้อื่น", หมวดของผู้ใช้เองชนะหมวดกลาง
- บันทึกรายการจากแชทตอนนี้ใส่หมวดให้ และข้อความตอบกลับแสดงหมวด เช่น `- กาแฟ 65 บาท (อาหารและเครื่องดื่ม)`
- unit test เพิ่มเป็น 14 เคส ผ่านทั้งหมด, `tsc` ผ่าน
- commit ในเครื่องแล้ว (ยังไม่ได้ push)

**ยังไม่ได้ทดสอบ**
- seed กับฐานข้อมูลจริง (ต้อง migrate ก่อน)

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
