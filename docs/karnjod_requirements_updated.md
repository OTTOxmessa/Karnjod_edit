# Karnjod (ค้านจด) — AI ผู้ช่วยการเงินใน LINE: Requirements

> ฉบับออนไลน์ (แก้ไข/คอมเมนต์ได้): https://claude.ai/artifact/2ZLYbF1sk7ohVFVSH89miR
> อัปเดตแผนพัฒนาฉบับปรับปรุงเมื่อ 19 ธ.ค. 2569

## ภาพรวมโปรเจกต์

**Karnjod (ค้านจด)** คือ LINE Official Account ที่มี AI ช่วยจดรายรับรายจ่าย ผู้ใช้แค่พิมพ์เป็นภาษาพูด ส่งรูปสลิป หรือถามเป็นภาษาไทย และสามารถจัดการข้อมูล ดูแดชบอร์ด รวมถึงออกแบบและส่งออกเอกสารรายงานทางการเงินได้ทันทีผ่าน LIFF ใน LINE

จุดเด่นหลักของโปรเจกต์:

1. **อ่านสลิปโอนเงินและใบเสร็จด้วย AI** — ส่งรูปเข้าแชทแล้วบันทึกให้อัตโนมัติ ทั้งยอดเงิน วันเวลา ผู้รับ และหมวด พร้อมกันซ้ำด้วย QR
2. **ถามเรื่องเงินตัวเองเป็นภาษาไทย** — เช่น "เดือนนี้ค่ากินไปเท่าไหร่" หรือ "เทียบกับเดือนที่แล้วใช้เยอะขึ้นไหม" โดยใช้ Tool Calling ดึงตัวเลขจริงจากฐานข้อมูล
3. **Dashboard ใน LINE (LIFF) และ UX ที่ใช้งานง่าย** — Rich Menu 6 ช่อง, กราฟรายจ่ายแยกหมวด/รายวัน, เพิ่ม/แก้ไข/ลบรายการ และตั้งงบรายเดือน โดยไม่ต้องออกจาก LINE
4. **Report Designer & Export (PDF + Excel)** — ออกแบบเอกสารรายรับ-รายจ่ายได้เอง ปรับธีมและเลือกองค์ประกอบได้ พร้อมหน้าแรกเป็นแดชบอร์ด ส่งออกได้ทั้ง PDF และ Excel (`.xlsx`)
5. **โหมดกลุ่ม หารค่าใช้จ่าย (แช่แข็ง / เฉพาะแชท)** — รองรับการหารบิลและเคลียร์บิลด้วยอัลกอริทึมลดจำนวนครั้งโอน *(คงไว้เฉพาะในแชท ไม่ขยายเข้า LIFF และระบบออกเอกสาร เพื่อโฟกัสการเงินส่วนตัวเป็นหลัก)*

**กลุ่มผู้ใช้:** นักศึกษาและคนทำงานที่อยากจดรายจ่ายแต่ขี้เกียจเปิดแอป และต้องการสรุปรายงานการเงินแบบเห็นภาพชัด

**ทำไมเหมาะใส่เรซูเม่:** ครอบคลุม LINE Messaging API, LIFF, Webhook, Async Job Queue (Hybrid Push/Poll), LLM Tool Calling, Vision AI, Dashboard และระบบสร้างเอกสาร PDF/Excel ฝั่ง Backend ซึ่งเป็นงานแบบที่ลูกค้าของ software house ไทยขอกันจริง

## Functional requirements

**MVP** = แกนหลักของระบบ · **Phase ใหม่** = ฟีเจอร์ที่เพิ่มในรอบปรับปรุง · **แช่แข็ง (เฉพาะแชท)** = คงโค้ดเดิมไว้ไม่ต่อยอด · **ต่อยอด** = ทำเมื่อมีเวลา

| รหัส | โมดูล | Requirement | สถานะ / ลำดับ |
| --- | --- | --- | --- |
| FR-01 | บัญชีผู้ใช้ | เมื่อผู้ใช้เพิ่มเพื่อน ระบบสร้างบัญชีจาก LINE userId อัตโนมัติ และส่งข้อความต้อนรับแบบ Onboarding Carousel พร้อมตัวอย่างวิธีใช้ | MVP (ปรับปรุง UX) |
| FR-02 | บันทึกด้วยข้อความ | พิมพ์ภาษาพูด เช่น "กาแฟ 65" หรือ "เงินเดือนเข้า 15000" แล้วบันทึกเป็นรายจ่ายหรือรายรับ พร้อมหมวดที่ AI เดา | MVP ✅ |
| FR-03 | บันทึกด้วยข้อความ | ข้อความเดียวมีหลายรายการได้ เช่น "ข้าว 50 น้ำ 15 ค่ารถ 30" | MVP ✅ |
| FR-04 | ยืนยันและแก้ไข | ตอบกลับด้วย Flex Message ที่แสดงสิ่งที่บันทึก มีปุ่ม "เปลี่ยนหมวด", "สร้างหมวดใหม่" และ "ยกเลิก" พร้อม Quick Reply ตามบริบท | MVP ✅ (ปรับปรุง UX) |
| FR-05 | อ่านสลิป | ส่งรูปสลิปโอนเงินหรือใบเสร็จ แล้วดึงยอดเงิน วันเวลา และผู้รับเงินออกมาให้ยืนยันก่อนบันทึก | MVP ✅ |
| FR-06 | อ่านสลิป | กันบันทึกซ้ำเมื่อส่งสลิปใบเดิมสองครั้ง (เทียบ QR `trans_ref` หรือเตือนเมื่อยอดและเวลาใกล้เคียง) | MVP ✅ |
| FR-07 | ถามตอบ | ถามเป็นภาษาไทย เช่น "สัปดาห์นี้ใช้ไปเท่าไหร่" แล้วได้คำตอบจากข้อมูลจริงในฐานข้อมูล | MVP ✅ |
| FR-08 | สรุป | ปุ่ม "สรุปเดือนนี้" ใน Rich Menu แสดงยอดรวม หมวดที่ใช้มากสุด และคำแนะนำสั้นๆ จาก AI | MVP ✅ |
| FR-09 | งบประมาณ | ตั้งงบรายเดือนต่อหมวดใน LIFF แสดง Progress Bar และเมื่อใช้เกิน 80% ระบบเตือนในข้อความตอบกลับถัดไป | Phase ใหม่ |
| FR-10 | โหมดกลุ่ม | เมื่อถูกเชิญเข้ากลุ่ม สร้าง "ทริป" ใหม่ และให้สมาชิกกดเข้าร่วม | แช่แข็ง (เฉพาะแชท) |
| FR-11 | โหมดกลุ่ม | บันทึกค่าใช้จ่ายร่วม เช่น "หมูกระทะ 1200 หาร 4 คน เราจ่าย" หรือแท็กเฉพาะคนที่ร่วม | แช่แข็ง (เฉพาะแชท) |
| FR-12 | โหมดกลุ่ม | คำสั่ง "เคลียร์บิล" คำนวณว่าใครต้องโอนให้ใครเท่าไหร่ ให้จำนวนครั้งโอนน้อยที่สุด | แช่แข็ง (เฉพาะแชท) |
| FR-13 | โหมดกลุ่ม | สมาชิกส่งสลิปคืนเงินในกลุ่ม แล้วระบบติ๊กว่าจ่ายแล้วให้อัตโนมัติ | แช่แข็ง (ยังไม่ทำ) |
| FR-14 | Dashboard (LIFF) | หน้าเว็บใน LINE (Mobile-first) แสดงการ์ด KPI, กราฟรายจ่ายตามหมวดและตามวัน, เลือกดูทีละเดือน และเทียบเดือนก่อน | Phase ใหม่ (เร่งด่วน) |
| FR-15 | Dashboard (LIFF) | เพิ่มรายการใหม่ (ปุ่ม `+`), ค้นหา, กรอง, แก้ไข, ลบรายการ และจัดการหมวดหมู่เอง | Phase ใหม่ (เร่งด่วน) |
| FR-16 | ส่งออกข้อมูล | ส่งออกข้อมูลรายการเป็น CSV | Phase ใหม่ |
| FR-17 | ความเป็นส่วนตัว | คำสั่ง "ลบข้อมูลของฉัน" ลบทุกรายการ รูปสลิป และไฟล์รายงานของผู้ใช้ (ตามหลัก PDPA) | Phase ใหม่ |
| FR-18 | Report Designer | หน้าออกแบบเอกสารใน LIFF เลือกช่วงเวลา/หมวด/ธีม/สีหลัก เปิด-ปิดองค์ประกอบหน้าแรกและคอลัมน์ตาราง ดู Live Preview และบันทึก Template ไว้ใช้ซ้ำ | Phase ใหม่ |
| FR-19 | ส่งออก PDF | ส่งออกเอกสาร **PDF** ที่มี **หน้าแรกเป็นแดชบอร์ด** (KPI, กราฟโดนัท, กราฟแนวโน้ม, Top 5 หมวด, งบประมาณ) และหน้าถัดไปเป็นตารางรายการละเอียด รองรับฟอนต์ภาษาไทยสมบูรณ์ | Phase ใหม่ |
| FR-20 | ส่งออก Excel | ส่งออกเอกสาร **Excel (`.xlsx`)** แยกชีต `Dashboard` (สรุป KPI + สูตรสรุปตามหมวด) และชีต `Transactions` (รายการดิบพร้อม filter และฟอร์แมตตัวเลข) | Phase ใหม่ |

## ส่วนที่ใช้ AI

หลักสำคัญคือ **AI ทำหน้าที่แปลงและอธิบาย ส่วนการคำนวณและการเขียนฐานข้อมูลเป็นหน้าที่ของโค้ดเรา** ตัวเลขที่ผู้ใช้เห็นจะได้ไม่ผิด

| งาน | วิธีทำ | กันพลาดอย่างไร |
| --- | --- | --- |
| แปลงข้อความเป็นรายการ (FR-02, 03) | ลอง regex ก่อนสำหรับรูปแบบง่ายที่มั่นใจ ไม่เจอค่อยส่งให้ LLM ตอบเป็น JSON ตาม schema (structured output) | ตรวจ JSON ด้วย Zod ถ้าไม่ผ่านหรือไม่มียอดเงิน ให้ถามผู้ใช้กลับ ไม่เดา |
| เดาหมวด | LLM เลือกจากรายชื่อหมวดที่มีอยู่เท่านั้น (enum) และจำคำที่ผู้ใช้เคยแก้ | ถ้าผู้ใช้แก้ "ชาไข่มุก → อาหาร" ครั้งหน้าใช้คำนี้เลยโดยไม่ถาม AI |
| อ่านสลิปและใบเสร็จ (FR-05) | ส่งรูปให้ LLM ที่อ่านภาพได้ (vision) ให้ตอบยอด วันเวลา ผู้รับ เป็น JSON | แสดงผลให้ผู้ใช้กดยืนยันก่อนบันทึก ถอด QR ด้วย `jsQR` เอาเลขอ้างอิงไว้กันซ้ำ (FR-06) |
| ถามตอบ (FR-07) | **Tool calling**: เตรียมฟังก์ชันไว้ เช่น `get_totals`, `get_category_breakdown`, `list_transactions` ให้ LLM เลือกเรียก แล้วนำผลมาเรียบเรียงเป็นประโยค | ห้ามให้ LLM เขียน SQL เอง ทุก query บังคับกรองด้วย userId จากโค้ด ไม่ใช่จาก AI |
| สรุปและคำแนะนำ (FR-08, 19) | โค้ดคำนวณตัวเลขทั้งหมดก่อน แล้วส่งตัวเลขให้ LLM เขียนคำแนะนำ 2–3 ประโยค | LLM ไม่คำนวณเลขเอง ตัวเลขจึงไม่เพี้ยน |
| หารบิลกลุ่ม (FR-12) | **ไม่ใช้ AI** เขียนอัลกอริทึม greedy จับคู่คนที่ติดเงินมากสุดกับคนที่ค้างรับมากสุด | มี unit test ครอบคลุมกรณีเศษสตางค์และหารไม่ลงตัว |

เลือกโมเดลรุ่นเล็ก ราคาถูก ที่อ่านภาพได้และรองรับ tool calling (`gemini-3.1-flash-lite` พร้อมรุ่นสำรอง `gemini-3.7-flash`, `gemini-3.8-flash`) และเขียนชั้น `AiProvider` คั่นไว้ตามหลัก SOLID

## Non-functional requirements

| รหัส | ด้าน | Requirement |
| --- | --- | --- |
| NFR-01 | ความเร็วและการรอ AI | เคสปกติตอบผ่าน Reply API ภายใน 45 วินาที (แสดง Loading Animation สูงสุด 60 วิ) หาก AI ช้ากว่า 45 วินาที ระบบต้องส่งข้อความคั่นเวลาก่อน Reply Token หมดอายุ และรอประมวลผลเบื้องหลังต่อได้สูงสุด 3 นาที (`AI_MAX_WAIT_MS=180000`) |
| NFR-02 | ความปลอดภัย | ตรวจ `X-Line-Signature` ทุก webhook และตรวจ LIFF ID token ฝั่ง server ก่อนเชื่อ userId |
| NFR-03 | ความปลอดภัย | รูปสลิปและไฟล์รายงานเก็บผ่าน `StorageAdapter` (สลับ `local`/`cloud` ด้วย env) บน Cloud ต้องเป็น private bucket เปิดดูผ่าน Signed URL เท่านั้น |
| NFR-04 | ความทนทาน | Webhook ตอบ 200 ทันทีและสร้าง `ai_jobs` ประมวลผลเบื้องหลัง หาก AI ช้าเกิน 45 วิให้สลับโหมดส่งคำตอบได้ด้วย `AI_SLOW_REPLY_MODE=push\|poll` และหาก AI ล่มถาวรให้เก็บ payload ไว้พร้อมปุ่ม "ลองใหม่อีกครั้ง" |
| NFR-05 | คุณภาพโค้ด | unit test ครอบคลุม parser, การหารบิล, ai-job และ service หลัก รันผ่าน GitHub Actions ทุก PR |
| NFR-06 | ต้นทุน | จำกัดจำนวนครั้งเรียก AI ต่อผู้ใช้ต่อวัน (rate limit) และใช้ Reply API เป็นหลักเพื่อประหยัดโควตา Push |
| NFR-07 | การพัฒนาและ Deploy | พัฒนาบนเครื่องด้วย Docker Compose (PostgreSQL 16) แต่วางโครงสร้าง Prisma (`DATABASE_URL` + `DIRECT_URL`) และ `StorageAdapter` ให้ย้ายขึ้น Cloud (เช่น Neon + GCS/R2) ได้โดยแก้แค่ `.env` |

### ข้อจำกัดของ LINE ที่ต้องออกแบบรอบ

- **Reply Token ใช้ได้ครั้งเดียวและหมดอายุใน ~1 นาที** — จึงตั้งเส้นตายที่ 45 วินาที (`AI_REPLY_DEADLINE_MS=45000`) เพื่อส่งคำตอบหรือข้อความคั่นเวลาก่อน token หมดอายุ
- **Hybrid Push + สวิตช์สลับ** — เคสปกติ (<45 วิ) ใช้ Reply API ฟรีโควตา; เคสช้า (>45 วิ) ค่าเริ่มต้นใช้ Push API ส่งผลลัพธ์ตามไป (`push`) และสามารถสลับเป็นปุ่มเช็กผลลัพธ์ (`poll`) เพื่อคุมโควตา Push ให้เป็นศูนย์ได้ทันทีผ่าน `.env`
- **การดาวน์โหลดไฟล์ใน LIFF** — LINE In-App Browser บางรุ่นบล็อกการดาวน์โหลดตรง จึงต้องเปิดลิงก์ดาวน์โหลด PDF/Excel ผ่านเบราว์เซอร์ภายนอก (`external: true`)

## Tech stack และสถาปัตยกรรม

| ชั้น | เทคโนโลยี | เหตุผล |
| --- | --- | --- |
| Backend | NestJS (TypeScript) | ภาษาเดียวกับหน้า LIFF แชร์ type ได้, LINE SDK และ AI SDK รองรับ TypeScript ดีที่สุด, DI ทำให้สลับ AI/Storage provider และเขียน test ง่าย |
| ORM / DB | Prisma + PostgreSQL 16 (Docker local → Cloud-ready) | พัฒนาบน Docker ก่อน (port 5433) พร้อม `DIRECT_URL` เพื่อย้ายขึ้น Cloud PostgreSQL (เช่น Neon) ได้ทันทีโดยไม่ต้องรื้อโค้ด |
| LINE | `@line/bot-sdk`, LIFF SDK, Flex Message, Rich Menu | SDK ทางการของ LINE |
| Frontend | Vite + React + Tailwind CSS + Recharts (เปิดใน LIFF) | SPA เบา โหลดเร็วบนมือถือ เหมาะกับ LIFF และ deploy เป็น static site ได้ |
| AI | Gemini (`@google/genai`) ผ่าน `AiProvider` interface | รองรับ Vision + Tool Calling + Structured Output พร้อมระบบ Deadline-aware Fallback |
| Report Export | Playwright/Puppeteer (PDF + ฝังฟอนต์ไทย) + `exceljs` (Excel `.xlsx`) | เรนเดอร์ PDF ตรงกับ Live Preview 100% หมดปัญหาสระลอยภาษาไทย และสร้าง Excel แยกชีตพร้อมสูตรได้จริง |
| Storage | `StorageAdapter` (`local` ในช่วงพัฒนา / `gcs` หรือ S3 บน Cloud) | สลับได้ด้วย `STORAGE_DRIVER` ใช้ร่วมกันทั้งรูปสลิปและไฟล์รายงาน |
| Test / CI | Jest + GitHub Actions | ตรวจคุณภาพโค้ดอัตโนมัติ |

```
ผู้ใช้ใน LINE ──► LINE Platform ◄──webhook / reply / push──► NestJS API
      │                                                       ├─ Webhook (ตรวจ signature) ──► ai_jobs (Hybrid 45s/3m)
      │ เปิดจาก Rich Menu (6 ช่อง)                            ├─ AI Service (parse · สลิป · ถามตอบ) ──► Gemini LLM
      ▼                                                       ├─ Finance & Report Service (PDF/Excel) ──► StorageAdapter
LIFF App (Vite + React + Tailwind + Recharts) ── REST API ───►└─ PostgreSQL (Docker local / Cloud-ready)
  ├─ แท็บภาพรวม (Dashboard)
  ├─ แท็บรายการ (เพิ่ม/ค้นหา/แก้/ลบ)
  ├─ แท็บงบประมาณและหมวดหมู่ (FR-09)
  └─ แท็บออกแบบเอกสาร (Report Designer FR-18..20)
```

## โครงสร้างฐานข้อมูล

ใช้ PostgreSQL ผ่าน Prisma (`apps/api/prisma/schema.prisma`) เก็บเงินเป็นหน่วยสตางค์ (จำนวนเต็ม) เสมอ เพื่อเลี่ยงปัญหาทศนิยมคลาดเคลื่อน

| ตาราง | คอลัมน์หลัก | หมายเหตุ |
| --- | --- | --- |
| `users` | id, line_user_id (unique), display_name, pending_action, pending_tx_id, pending_until, created_at | สร้างตอน follow |
| `categories` | id, user_id (null = หมวดกลาง), name, type (income/expense), keywords[] | keywords เก็บคำที่ผู้ใช้เคยแก้หมวด |
| `transactions` | id, user_id, category_id, type, amount_satang, note, occurred_at, source (text/slip/liff), slip_id | index (user_id, occurred_at) |
| `slips` | id, user_id, image_key, trans_ref, raw_ai_json, status | `@@unique([userId, transRef])` ใช้กันซ้ำ |
| `budgets` | id, user_id, category_id, month, limit_satang | unique (user_id, category_id, month) |
| `ai_logs` | id, user_id, task, model_used, latency_ms, fallback_count, reply_mode, token, input, output | ใช้วิเคราะห์ความเร็วและความแม่นยำ AI |
| `ai_jobs` *(ใหม่)* | id, user_id, source_type, payload_json, status, reply_mode, result_json, error_message, attempts, created_at, finished_at | รองรับการรอ AI เกิน 1 นาที และปุ่มลองใหม่ |
| `report_templates` *(ใหม่)* | id, user_id, name, theme, primary_color, config_json, created_at, updated_at | เก็บ preset การออกแบบเอกสารของผู้ใช้ |
| `generated_reports` *(ใหม่)* | id, user_id, template_id, format (pdf/xlsx/csv), date_from, date_to, filter_json, storage_key, status, expires_at, created_at | เก็บประวัติไฟล์รายงานและลิงก์ดาวน์โหลด |
| `groups`, `group_members`, `group_expenses`, `expense_shares`, `settlements` | โครงสร้างทริปและหารบิลกลุ่ม | **แช่แข็ง (Feature Freeze)** เฉพาะโหมดแชท |

## แผนการทำงาน (Roadmap ฉบับปรับปรุง 5 เฟส)

1. **Phase 1 — ฐานข้อมูล Docker & โครงพร้อมขึ้น Cloud:** เพิ่ม `DIRECT_URL`, สร้าง migration สำหรับ 3 ตารางใหม่ (`ai_jobs`, `report_templates`, `generated_reports`), ปรับ `StorageAdapter` สลับ `local`/`cloud` ได้ด้วย env, เก็บเทสต์โหมดกลุ่มที่ค้างแล้วแช่แข็งไว้เฉพาะแชท
2. **Phase 2 — ระบบรอ AI นานขึ้น (Hybrid Push + สวิตช์สลับ):** ผูก `ai_jobs` เข้ากับ flow ข้อความ/สลิป, ตั้งเส้นตาย Reply 45 วิ + รอสูงสุด 3 นาที + สวิตช์ `AI_SLOW_REPLY_MODE=push|poll` + ปุ่ม "ลองใหม่อีกครั้ง" + เก็บ metrics เพิ่มใน `ai_logs`
3. **Phase 3 — ยกระดับ UI/UX แชท & LIFF Dashboard:** สร้าง Rich Menu 6 ช่อง, ปรับ Onboarding Carousel & Flex Cards + Quick Replies, พัฒนา `apps/liff` เต็มรูปแบบ (Dashboard กราฟ, จัดการรายการ + ปุ่ม `+`, ตั้งงบประมาณ FR-09)
4. **Phase 4 — Report Designer & Export (PDF + Excel):** สร้างแท็บออกแบบเอกสารใน LIFF พร้อม Live Preview และบันทึก Template, พัฒนา Backend สร้าง **PDF** (หน้าแรกเป็นแดชบอร์ด + ฟอนต์ไทย) และ **Excel `.xlsx`** (แยกชีต Dashboard + Transactions) + CSV + ลิงก์ดาวน์โหลด
5. **Phase 5 — เก็บรายละเอียด & เตรียม Deploy:** คำสั่งลบข้อมูล PDPA (FR-17), หน้า Privacy Policy/Terms, เช็กลิสต์ `.env.production.example` สำหรับย้ายขึ้น Cloud, อัปเดต README และอัดวิดีโอเดโม