import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CategoryLike, guessCategory, isConfident } from './categorize';
import { TxDraft } from './from-ai';

@Injectable()
export class TransactionService {
  constructor(private readonly prisma: PrismaService) {}

  /** สร้างหรือดึงผู้ใช้จาก LINE userId (เรียกตอน follow และทุกข้อความ) */
  upsertUser(lineUserId: string, displayName?: string) {
    return this.prisma.user.upsert({
      where: { lineUserId },
      update: displayName ? { displayName } : {},
      create: { lineUserId, displayName },
    });
  }

  /** หมวดที่ผู้ใช้คนนี้ใช้ได้: หมวดของตัวเองมาก่อน แล้วตามด้วยหมวดกลาง */
  async categoriesFor(userId: string): Promise<CategoryLike[]> {
    const cats: (CategoryLike & { userId: string | null })[] = await this.prisma.category.findMany({
      where: { OR: [{ userId }, { userId: null }] },
    });
    return cats.sort((a, b) => Number(b.userId !== null) - Number(a.userId !== null));
  }

  /** บันทึกหลายรายการใน transaction เดียว: สำเร็จทั้งหมดหรือไม่บันทึกเลย */
  async recordFromText(lineUserId: string, items: TxDraft[]) {
    const user = await this.upsertUser(lineUserId);
    const categories = await this.categoriesFor(user.id);
    const rows = items.map((it) => ({
      ...it,
      // หมวดที่ AI เลือกใช้ได้เมื่อมีจริงและประเภทตรงกัน ไม่อย่างนั้นเดาจาก keyword
      category:
        categories.find((c) => c.name === it.categoryName && c.type === it.type) ??
        guessCategory(it.note, it.type, categories),
    }));
    await this.prisma.$transaction(
      rows.map((r) =>
        this.prisma.transaction.create({
          data: {
            userId: user.id,
            categoryId: r.category?.id ?? null,
            type: r.type,
            amountSatang: r.amountSatang,
            note: r.note,
            source: 'TEXT',
          },
        }),
      ),
    );
    return rows.map((r) => ({ ...r, categoryName: r.category?.name ?? 'ไม่มีหมวด' }));
  }

  /** ผลจาก regex เชื่อได้ทุกรายการไหม — ถ้าไม่ ให้ส่งข้อความทั้งหมดให้ AI */
  async regexIsConfident(lineUserId: string, items: TxDraft[]) {
    const user = await this.upsertUser(lineUserId);
    const categories = await this.categoriesFor(user.id);
    return items.every((it) => isConfident(it.note, it.type, categories));
  }

  /** รายชื่อหมวดที่ส่งให้ AI เลือก */
  async categoryOptions(lineUserId: string) {
    const user = await this.upsertUser(lineUserId);
    const cats = await this.categoriesFor(user.id);
    return cats.map((c) => ({ name: c.name, type: c.type }));
  }

  /** ยอดรวมรายรับ/รายจ่ายของเดือนปัจจุบัน (ใช้กับปุ่ม "สรุปเดือนนี้") */
  async monthTotals(lineUserId: string, now = new Date()) {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const rows = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: { user: { lineUserId }, occurredAt: { gte: from, lt: to } },
      _sum: { amountSatang: true },
    });
    const get = (t: 'INCOME' | 'EXPENSE') =>
      rows.find((r: { type: string; _sum: { amountSatang: number | null } }) => r.type === t)?._sum.amountSatang ?? 0;
    return { incomeSatang: get('INCOME'), expenseSatang: get('EXPENSE') };
  }
}
