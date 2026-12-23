# ---------- Stage 1: Build API + LIFF ----------
FROM node:22-slim AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# คัดลอก manifest ก่อนเพื่อให้ Docker cache npm ci ได้
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/liff/package.json ./apps/liff/package.json

RUN npm ci
RUN npm ci && mkdir -p /app/apps/api/node_modules

# คัดลอกซอร์สโค้ด
COPY apps/api ./apps/api
COPY apps/liff ./apps/liff
RUN mkdir -p /app/apps/api/assets

# สำคัญ: Vite ฝัง VITE_* ตอน build — Railway ส่ง Variables เป็น build args ถ้าประกาศ ARG ไว้
ARG VITE_LIFF_ID=""
ARG VITE_API_URL=""
ARG VITE_DEV_BYPASS="false"
ENV VITE_LIFF_ID=$VITE_LIFF_ID
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_DEV_BYPASS=$VITE_DEV_BYPASS

# Generate Prisma Client และ Build ทั้ง 2 ฝั่ง
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma
RUN npm run build -w apps/api
RUN npm run build -w apps/liff

# ---------- Stage 2: Production Runtime ----------
FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# openssl สำหรับ Prisma, fonts-noto-core & fonts-thai-tlwg สำหรับ PDFKit ภาษาไทย
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl ca-certificates fonts-noto-core fonts-thai-tlwg \
  && rm -rf /var/lib/apt/lists/* \
  && find /usr/share/fonts -iname "*NotoSansThai*.ttf" -o -iname "*Garuda*.ttf"

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/assets ./apps/api/assets
COPY --from=builder /app/apps/liff/dist ./apps/liff/dist

# โฟลเดอร์เริ่มต้นสำหรับเก็บสลิป/รายงาน (ผูก Railway Volume เข้าที่ /data/storage)
RUN mkdir -p /data/storage
ENV STORAGE_LOCAL_DIR=/data/storage
ENV PORT=3000

EXPOSE 3000

# รัน migration บน Neon ให้เสร็จก่อนค่อยสตาร์ตเซิร์ฟเวอร์
CMD ["sh", "-c", "npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma && node apps/api/dist/main.js"]