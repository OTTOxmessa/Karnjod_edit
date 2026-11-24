import { PrismaClient } from '@prisma/client';
import { DEFAULT_CATEGORIES } from '../src/finance/default-categories';

const prisma = new PrismaClient();

/** สร้าง/อัปเดตหมวดกลาง — รันซ้ำได้ ไม่สร้างซ้ำ */
async function main() {
  for (const c of DEFAULT_CATEGORIES) {
    const existing = await prisma.category.findFirst({
      where: { userId: null, name: c.name, type: c.type },
    });
    if (existing) {
      await prisma.category.update({ where: { id: existing.id }, data: { keywords: c.keywords } });
    } else {
      await prisma.category.create({ data: { ...c, userId: null } });
    }
  }
  console.log(`seeded ${DEFAULT_CATEGORIES.length} categories`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
