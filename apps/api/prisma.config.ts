import path from 'node:path';
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// ใช้ .env ไฟล์เดียวที่ root ของโปรเจกต์ (O:\Karnjod\.env)
// เมื่อมีไฟล์ config นี้ Prisma จะไม่โหลด .env เอง จึงต้องโหลดตรงนี้
config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: {
    path: path.join('prisma', 'migrations'),
    seed: 'tsx prisma/seed.ts',
  },
});
