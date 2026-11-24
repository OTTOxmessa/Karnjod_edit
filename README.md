# Karnjod (ค้านจด)

LINE Official Account ที่มี AI ช่วยจดรายรับรายจ่าย อ่านสลิป ตอบคำถามเรื่องเงิน และหารค่าใช้จ่ายในกลุ่มเพื่อน

- Requirement ทั้งหมด: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- ความคืบหน้า: [PROGRESS.md](PROGRESS.md)

## โครงสร้างโปรเจกต์

```
Karnjod/
├── README.md
├── PROGRESS.md                  บันทึกความคืบหน้า (อัปเดตทุกครั้งที่ทำเสร็จ)
├── docs/
│   └── REQUIREMENTS.md          FR / NFR / AI / ฐานข้อมูล / แผน 5 สัปดาห์
├── package.json                 npm workspaces (รวม apps/api + apps/liff)
├── docker-compose.yml           PostgreSQL 16 สำหรับพัฒนาบนเครื่อง
├── .env.example                 ตัวอย่างค่า config (คัดลอกเป็น .env)
├── .gitignore / .gitattributes  กันความลับขึ้น GitHub / บังคับ line ending เป็น LF
├── .github/workflows/ci.yml     GitHub Actions: compile + unit test ทุก push/PR
└── apps/
    ├── api/                     Backend — NestJS + TypeScript
    │   ├── prisma/
    │   │   └── schema.prisma    โครงสร้างฐานข้อมูลทั้งหมด
    │   └── src/
    │       ├── main.ts          จุดเริ่ม (เปิด rawBody เพื่อตรวจ signature)
    │       ├── app.module.ts    รวมทุก module + GET /health
    │       ├── prisma/          PrismaService (ต่อฐานข้อมูล)
    │       ├── line/            รับ webhook, ตรวจ signature, ตอบกลับ LINE
    │       │   ├── line.controller.ts     POST /line/webhook
    │       │   ├── line-event.handler.ts  แยกการทำงานตามชนิด event
    │       │   └── line.service.ts        reply / loading animation
    │       ├── finance/         ตรรกะเรื่องเงิน (ไม่มี AI)
    │       │   ├── money.ts               บาท ↔ สตางค์
    │       │   ├── quick-parser.ts        แปลง "กาแฟ 65" ด้วย regex
    │       │   ├── split.ts               หารบิล + เคลียร์บิล
    │       │   ├── transaction.service.ts บันทึก/สรุปรายการ
    │       │   └── *.spec.ts              unit test
    │       └── ai/              ชั้น AI (สลับค่ายได้)
    │           ├── ai-provider.interface.ts
    │           ├── schemas.ts             Zod schema ของ JSON ที่ AI ต้องตอบ
    │           └── stub.provider.ts       ตัวสำรองก่อนต่อ AI จริง
    └── liff/                    Dashboard ใน LINE — Vite + React (SPA)
        ├── index.html
        ├── vite.config.ts       อ่าน VITE_* จาก .env ที่ root
        └── src/
            ├── main.tsx         จุดเริ่ม React
            ├── App.tsx          หน้าแรก (liff.init + ชื่อผู้ใช้)
            └── liff.ts          เริ่ม LIFF + ขอ ID token
```

## ต้องมีอะไรบ้าง

**โปรแกรมบนเครื่อง**
- Node.js 20 ขึ้นไป (แนะนำ 22)
- Docker Desktop (สำหรับ PostgreSQL) — หรือใช้ Neon แทนแล้วใส่ `DATABASE_URL` เอง
- ngrok (ให้ LINE ส่ง webhook เข้าเครื่องเราได้ระหว่างพัฒนา)
- Git + บัญชี GitHub

**บัญชี / บริการ**
- LINE Official Account + Messaging API channel → ได้ `Channel secret` และ `Channel access token`
- LINE Login channel + LIFF app → ได้ `LIFF ID` (ใช้ตอนทำ dashboard สัปดาห์ 5)
- API key ของผู้ให้บริการ AI ที่มี vision + tool calling (ใช้ตอนสัปดาห์ 2)
- ที่เก็บรูป เช่น Google Cloud Storage (ใช้ตอนสัปดาห์ 3)

## เริ่มรันครั้งแรก

```bash
# 1) ติดตั้ง dependency ทั้งสอง app
npm install

# 2) ตั้งค่า
copy .env.example .env        # (Windows) — macOS/Linux ใช้ cp แล้วใส่ค่า LINE_CHANNEL_SECRET / LINE_CHANNEL_ACCESS_TOKEN
copy .env apps\api\.env       # Prisma อ่าน DATABASE_URL จากโฟลเดอร์ api

# 3) เปิดฐานข้อมูลและสร้างตาราง
npm run db:up
cd apps/api
npx prisma migrate dev --name init
npm run prisma:seed           # ใส่หมวดหมู่กลาง (รันซ้ำได้)
cd ../..

# 4) รัน backend
npm run dev:api               # http://localhost:3000/health ต้องได้ {"ok":true}

# 5) เปิดทางให้ LINE เข้ามาถึงเครื่อง
ngrok http 3000
# นำ URL ที่ได้ไปใส่ LINE Developers Console > Messaging API > Webhook URL
#   https://xxxx.ngrok-free.app/line/webhook   แล้วกด Verify + เปิด Use webhook
```

ทดสอบใน LINE: แอดเพื่อน OA → พิมพ์ `กาแฟ 65` → พิมพ์ `ข้าว 50 น้ำ 15 ค่ารถ 30` → พิมพ์ `สรุป`

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm test` | รัน unit test ฝั่ง api |
| `npm run dev:api` | รัน backend แบบ watch |
| `npm run dev:liff` | รันหน้า LIFF ที่ port 3001 |
| `npm run db:up` | เปิด PostgreSQL ใน Docker |
| `npx prisma studio` (ใน apps/api) | เปิดดูข้อมูลในฐานข้อมูลผ่านเว็บ |

## ความลับ (ห้ามขึ้น GitHub)

| ไฟล์ | สถานะ |
| --- | --- |
| `.env`, `apps/api/.env`, `.env.*` | 🔒 ถูก ignore — เก็บ Channel secret, access token, API key, `DATABASE_URL` |
| `*.pem`, `*.key`, `service-account*.json` | 🔒 ถูก ignore — key ของ Google Cloud ที่จะใช้สัปดาห์ 3 |
| `.env.example` | ✅ ขึ้น GitHub — มีแค่ชื่อตัวแปร ค่าว่างทั้งหมด |

ถ้าเผลอ push ความลับขึ้นไป การลบไฟล์ทีหลังไม่พอ เพราะยังอยู่ใน history ต้องออก key ใหม่ทันที
