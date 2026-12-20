# PROGRESS — บันทึกความคืบหน้า Karnjod (ค้านจด)

อัปเดตไฟล์นี้ทุกครั้งที่ทำงานเสร็จหนึ่งช่วง เขียนสั้นๆ ว่าทำอะไร ติดอะไร และขั้นต่อไปคืออะไร
รหัส FR / NFR อ้างอิงจาก [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

## สถานะรวม (Roadmap ฉบับปรับปรุง 5 เฟส)

| เฟส | เป้าหมาย | สถานะ |
| --- | --- | --- |
| เดิม (สัปดาห์ 0–4) | บอท LINE, Regex/AI จดรายการ, Flex ยืนยัน, ถามตอบ, อ่านสลิป, โหมดกลุ่ม (Feature Freeze เฉพาะแชท) | ✅ เสร็จ (100 tests ผ่าน) |
| **Phase 1** | ฐานข้อมูล Docker + `DIRECT_URL`, ตารางใหม่ (`ai_jobs`, `report_templates`, `generated_reports`), `StorageModule` | ✅ เสร็จ (20 ธ.ค. 2569 — 18 suites / 100 tests ผ่าน) |
| **Phase 2** | ระบบรอ AI นานขึ้น (`AiJobService`, Hybrid Push 45 วิ / 3 นาที + สวิตช์ `push`/`poll` + ปุ่มลองใหม่) | 🟡 กำลังดำเนินการ |
| **Phase 3** | ยกระดับ UI/UX แชท (Rich Menu 6 ช่อง, Onboarding) & LIFF Dashboard (กราฟ, จัดการรายการ, งบ FR-09) | ⬜ ยังไม่เริ่ม |
| **Phase 4** | Report Designer & Export: ออกแบบเอกสาร PDF (แดชบอร์ดหน้าแรก) + Excel (`.xlsx`) + CSV | ⬜ ยังไม่เริ่ม |
| **Phase 5** | เก็บรายละเอียด PDPA (FR-17), Privacy/Terms, เตรียม Deploy Cloud & เดโม | ⬜ ยังไม่เริ่ม |

---

## บันทึกล่าสุด

### 2026-12-20 — จบ Phase 1 และเริ่ม Phase 2

**ทำอะไรไปแล้ว (Phase 1 ✅)**
- อัปเดต `REQUIREMENTS.md` ตามแผนพัฒนาใหม่ (Docker Cloud-ready, Feature Freeze โหมดกลุ่มเฉพาะแชท, Hybrid Push + สวิตช์สลับ, Report Designer PDF + Excel)
- อัปเดต `apps/api/prisma/schema.prisma`: เพิ่ม `directUrl = env("DIRECT_URL")`, ตาราง `AiJob`, `ReportTemplate`, `GeneratedReport` และคอลัมน์ metrics ใน `AiLog`
- อัปเดต `docker-compose.yml` (เพิ่ม `healthcheck` และ `restart: unless-stopped`)
- สร้าง `StorageModule` กลาง (`local` / `gcs` สลับได้ด้วย `STORAGE_DRIVER`) และ `.env.production.example`
- รัน `docker compose up -d` (healthy) และ `npx prisma migrate dev --name phase1_ai_jobs_and_reports` ผ่านเรียบร้อย
- รัน Unit Test ทั้งหมดใน `apps/api`: **18 suites / 100 tests ผ่านครบ**

**กำลังทำ (Phase 2 — ระบบรอ AI นานขึ้น)**
- [ ] ปรับ `apps/api/src/ai/retry.ts` ให้รองรับ `deadlineAt` และ timeout error
- [ ] สร้าง `apps/api/src/ai/ai-job.service.ts` + unit test (`ai-job.service.spec.ts`)
- [ ] เพิ่ม `push` / `pushText` ใน `LineService` และเพิ่ม postback `jobpoll` / `jobretry`
- [ ] เชื่อม `AiJobService` เข้ากับ `LineEventHandler` (ข้อความ AI + รูปสลิป) และขยาย `showLoading` เป็น 60 วินาที
- [ ] ทดสอบในแชทจริง: เคสปกติ (<45 วิ Reply), เคสช้า (>45 วิ Push/Poll), และเคส AI ล่ม (ปุ่มลองใหม่)

---

### ประวัติเดิม (23–27 พ.ย. 2569)
- **สัปดาห์ 1 (26 พ.ย.):** บอทตอบใน LINE จริง, บันทึกด้วย regex + หมวดกลาง 9 หมวด, PostgreSQL ใน Docker port 5433
- **สัปดาห์ 2 (27 พ.ย.):** ใส่ Gemini AI (`GeminiProvider` + retry/fallback), Flex Message ยืนยัน + เปลี่ยนหมวด/สร้างหมวดใหม่, ถามตอบ Tool Calling (FR-07), สรุปเดือน (FR-08)
- **สัปดาห์ 3 (27 พ.ย.):** อ่านสลิปโอนเงิน/ใบเสร็จด้วย Vision AI, ยืนยันก่อนบันทึก, กันซ้ำด้วย QR `jsQR` (FR-05, FR-06)
- **สัปดาห์ 4 (27 พ.ย.):** โหมดกลุ่ม + อัลกอริทึมเคลียร์บิล (FR-10..12) — ตัดสินใจ **Feature Freeze** ไว้เฉพาะแชท ไม่ขยายเข้า LIFF และ Report Designer