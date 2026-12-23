import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TxType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LiffUser } from './liff-auth.guard';

const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;

export function parseMonthRangeBkk(month?: string): { month: string; from: Date; to: Date; daysInMonth: number } {
  const nowBkk = new Date(Date.now() + BKK_OFFSET_MS);
  const fallback = `${nowBkk.getUTCFullYear()}-${String(nowBkk.getUTCMonth() + 1).padStart(2, '0')}`;
  const m = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : fallback;
  const [y, mo] = m.split('-').map(Number);
  const from = new Date(Date.UTC(y, mo - 1, 1, -7, 0, 0, 0));
  const to = new Date(Date.UTC(y, mo, 1, -7, 0, 0, 0));
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { month: m, from, to, daysInMonth };
}

function toBkkDay(d: Date): number {
  return new Date(d.getTime() + BKK_OFFSET_MS).getUTCDate();
}

@Injectable()
export class LiffApiService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureUser(liffUser: LiffUser) {
    return this.prisma.user.upsert({
      where: { lineUserId: liffUser.lineUserId },
      update: liffUser.displayName ? { displayName: liffUser.displayName } : {},
      create: { lineUserId: liffUser.lineUserId, displayName: liffUser.displayName },
    });
  }

  /** หมวดที่ผู้ใช้ใช้ได้ (รวมชื่อซ้ำโดยยึดหมวดของตัวเองก่อน) */
  async listCategories(liffUser: LiffUser) {
    const user = await this.ensureUser(liffUser);
    const cats = await this.prisma.category.findMany({
      where: { OR: [{ userId: user.id }, { userId: null }] },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
    const sorted = cats.sort((a, b) => Number(b.userId !== null) - Number(a.userId !== null));
    const seen = new Set<string>();
    return sorted
      .filter((c) => {
        const k = `${c.type}:${c.name}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((c) => ({ id: c.id, name: c.name, type: c.type, isCustom: c.userId !== null }));
  }

  async createCategory(liffUser: LiffUser, input: { name: string; type: TxType }) {
    const user = await this.ensureUser(liffUser);
    const name = input.name.trim();
    if (!name || name.length > 40) throw new BadRequestException('ชื่อหมวดหมู่ต้องยาว 1-40 ตัวอักษร');
    const existing = await this.prisma.category.findFirst({
      where: { OR: [{ userId: user.id }, { userId: null }], name, type: input.type },
    });
    if (existing) {
      return { id: existing.id, name: existing.name, type: existing.type, isCustom: existing.userId !== null };
    }
    const created = await this.prisma.category.create({
      data: { userId: user.id, name, type: input.type, keywords: [] },
    });
    return { id: created.id, name: created.name, type: created.type, isCustom: true };
  }

  /** ภาพรวมแดชบอร์ดรายเดือน: KPI + สัดส่วนหมวด + รายวัน + สถานะงบ (FR-14, FR-09) */
  async getDashboard(liffUser: LiffUser, monthParam?: string) {
    const user = await this.ensureUser(liffUser);
    const { month, from, to, daysInMonth } = parseMonthRangeBkk(monthParam);

    const [txs, budgets] = await Promise.all([
      this.prisma.transaction.findMany({
        where: { userId: user.id, occurredAt: { gte: from, lt: to } },
        include: { category: { select: { id: true, name: true } } },
        orderBy: { occurredAt: 'desc' },
      }),
      this.prisma.budget.findMany({
        where: { userId: user.id, month },
        include: { category: { select: { id: true, name: true } } },
      }),
    ]);

    let incomeSatang = 0;
    let expenseSatang = 0;
    const expenseByCat = new Map<string, { category: string; totalSatang: number; count: number }>();
    const dailyMap = new Map<number, { day: number; incomeSatang: number; expenseSatang: number }>();

    for (let d = 1; d <= daysInMonth; d++) {
      dailyMap.set(d, { day: d, incomeSatang: 0, expenseSatang: 0 });
    }

    for (const tx of txs) {
      const dayBucket = dailyMap.get(toBkkDay(tx.occurredAt));
      if (tx.type === 'INCOME') {
        incomeSatang += tx.amountSatang;
        if (dayBucket) dayBucket.incomeSatang += tx.amountSatang;
      } else {
        expenseSatang += tx.amountSatang;
        if (dayBucket) dayBucket.expenseSatang += tx.amountSatang;
        const catName = tx.category?.name ?? 'ไม่มีหมวด';
        const cur = expenseByCat.get(catName) ?? { category: catName, totalSatang: 0, count: 0 };
        cur.totalSatang += tx.amountSatang;
        cur.count += 1;
        expenseByCat.set(catName, cur);
      }
    }

    const breakdown = [...expenseByCat.values()].sort((a, b) => b.totalSatang - a.totalSatang);

    const budgetSummary = budgets.map((b) => {
      const spentSatang = expenseByCat.get(b.category.name)?.totalSatang ?? 0;
      const percent = b.limitSatang > 0 ? Math.round((spentSatang / b.limitSatang) * 100) : 0;
      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: b.category.name,
        month: b.month,
        limitSatang: b.limitSatang,
        spentSatang,
        percent,
        status: percent >= 100 ? 'OVER' : percent >= 80 ? 'WARNING' : 'OK',
      };
    });

    return {
      month,
      totals: {
        incomeSatang,
        expenseSatang,
        netSatang: incomeSatang - expenseSatang,
        txCount: txs.length,
      },
      breakdown,
      daily: [...dailyMap.values()],
      budgets: budgetSummary.sort((a, b) => b.percent - a.percent),
    };
  }

  /** ค้นหาและกรองรายการ (FR-15) */
  async listTransactions(
    liffUser: LiffUser,
    query: { month?: string; type?: TxType; categoryName?: string; q?: string },
  ) {
    const user = await this.ensureUser(liffUser);
    const { month, from, to } = parseMonthRangeBkk(query.month);
    const search = query.q?.trim();

    const rows = await this.prisma.transaction.findMany({
      where: {
        userId: user.id,
        occurredAt: { gte: from, lt: to },
        ...(query.type ? { type: query.type } : {}),
        ...(query.categoryName ? { category: { name: query.categoryName } } : {}),
        ...(search ? { note: { contains: search, mode: 'insensitive' } } : {}),
      },
      include: { category: { select: { id: true, name: true } } },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      take: 300,
    });

    return {
      month,
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        note: r.note,
        amountSatang: r.amountSatang,
        occurredAt: r.occurredAt.toISOString(),
        source: r.source,
        categoryId: r.categoryId,
        categoryName: r.category?.name ?? 'ไม่มีหมวด',
      })),
    };
  }

  /** เพิ่มรายการใหม่จากปุ่ม + ใน LIFF */
  async createTransaction(
    liffUser: LiffUser,
    input: { type: TxType; note: string; amountSatang: number; categoryId?: string | null; occurredAt?: string },
  ) {
    const user = await this.ensureUser(liffUser);
    const note = input.note.trim();
    if (!note) throw new BadRequestException('กรุณากรอกรายละเอียดรายการ');
    if (!Number.isInteger(input.amountSatang) || input.amountSatang <= 0) {
      throw new BadRequestException('จำนวนเงินต้องมากกว่า 0');
    }

    let validCategoryId: string | null = null;
    if (input.categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: input.categoryId, type: input.type, OR: [{ userId: user.id }, { userId: null }] },
      });
      if (!cat) throw new BadRequestException('หมวดหมู่ไม่ถูกต้อง');
      validCategoryId = cat.id;
    }

    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (Number.isNaN(occurredAt.getTime())) throw new BadRequestException('วันที่ไม่ถูกต้อง');

    const created = await this.prisma.transaction.create({
      data: {
        userId: user.id,
        type: input.type,
        note,
        amountSatang: input.amountSatang,
        categoryId: validCategoryId,
        occurredAt,
        source: 'LIFF',
      },
      include: { category: { select: { id: true, name: true } } },
    });

    return {
      id: created.id,
      type: created.type,
      note: created.note,
      amountSatang: created.amountSatang,
      occurredAt: created.occurredAt.toISOString(),
      source: created.source,
      categoryId: created.categoryId,
      categoryName: created.category?.name ?? 'ไม่มีหมวด',
    };
  }

  /** แก้ไขรายการเดิม (FR-15) */
  async updateTransaction(
    liffUser: LiffUser,
    txId: string,
    input: { type?: TxType; note?: string; amountSatang?: number; categoryId?: string | null; occurredAt?: string },
  ) {
    const user = await this.ensureUser(liffUser);
    const existing = await this.prisma.transaction.findFirst({
      where: { id: txId, userId: user.id },
    });
    if (!existing) throw new NotFoundException('ไม่พบรายการนี้');

    const nextType = input.type ?? existing.type;
    const data: Prisma.TransactionUpdateInput = {};

    if (input.type !== undefined) data.type = input.type;
    if (input.note !== undefined) {
      const trimmed = input.note.trim();
      if (!trimmed) throw new BadRequestException('รายละเอียดห้ามว่าง');
      data.note = trimmed;
    }
    if (input.amountSatang !== undefined) {
      if (!Number.isInteger(input.amountSatang) || input.amountSatang <= 0) {
        throw new BadRequestException('จำนวนเงินต้องมากกว่า 0');
      }
      data.amountSatang = input.amountSatang;
    }
    if (input.occurredAt !== undefined) {
      const parsed = new Date(input.occurredAt);
      if (Number.isNaN(parsed.getTime())) throw new BadRequestException('วันที่ไม่ถูกต้อง');
      data.occurredAt = parsed;
    }
    if (input.categoryId !== undefined) {
      if (input.categoryId === null || input.categoryId === '') {
        data.category = { disconnect: true };
      } else {
        const cat = await this.prisma.category.findFirst({
          where: { id: input.categoryId, type: nextType, OR: [{ userId: user.id }, { userId: null }] },
        });
        if (!cat) throw new BadRequestException('หมวดหมู่ไม่ตรงกับประเภทรายการ');
        data.category = { connect: { id: cat.id } };
      }
    }

    const updated = await this.prisma.transaction.update({
      where: { id: existing.id },
      data,
      include: { category: { select: { id: true, name: true } } },
    });

    return {
      id: updated.id,
      type: updated.type,
      note: updated.note,
      amountSatang: updated.amountSatang,
      occurredAt: updated.occurredAt.toISOString(),
      source: updated.source,
      categoryId: updated.categoryId,
      categoryName: updated.category?.name ?? 'ไม่มีหมวด',
    };
  }

  /** ลบรายการ (ถ้าผูกกับสลิปจะปลดสถานะสลิปให้ส่งซ้ำได้เหมือนปุ่มยกเลิกในแชท) */
  async deleteTransaction(liffUser: LiffUser, txId: string) {
    const user = await this.ensureUser(liffUser);
    const existing = await this.prisma.transaction.findFirst({
      where: { id: txId, userId: user.id },
    });
    if (!existing) throw new NotFoundException('ไม่พบรายการนี้');

    await this.prisma.$transaction(async (db: Prisma.TransactionClient) => {
      await db.transaction.delete({ where: { id: existing.id } });
      if (existing.slipId) {
        await db.slip.update({ where: { id: existing.slipId }, data: { status: 'REJECTED' } });
      }
    });
    return { ok: true };
  }

  /** ตั้งหรือแก้เพดานงบประมาณรายเดือนตามหมวดหมู่ (FR-09) */
  async upsertBudget(
    liffUser: LiffUser,
    input: { categoryId: string; month: string; limitSatang: number },
  ) {
    const user = await this.ensureUser(liffUser);
    const { month } = parseMonthRangeBkk(input.month);
    if (!Number.isInteger(input.limitSatang) || input.limitSatang <= 0) {
      throw new BadRequestException('วงเงินงบประมาณต้องมากกว่า 0');
    }

    const cat = await this.prisma.category.findFirst({
      where: { id: input.categoryId, type: 'EXPENSE', OR: [{ userId: user.id }, { userId: null }] },
    });
    if (!cat) throw new BadRequestException('เลือกได้เฉพาะหมวดหมู่รายจ่าย');

    return this.prisma.budget.upsert({
      where: {
        userId_categoryId_month: {
          userId: user.id,
          categoryId: cat.id,
          month,
        },
      },
      update: { limitSatang: input.limitSatang },
      create: {
        userId: user.id,
        categoryId: cat.id,
        month,
        limitSatang: input.limitSatang,
      },
    });
  }

  async deleteBudget(liffUser: LiffUser, budgetId: string) {
    const user = await this.ensureUser(liffUser);
    const existing = await this.prisma.budget.findFirst({
      where: { id: budgetId, userId: user.id },
    });
    if (!existing) throw new NotFoundException('ไม่พบงบประมาณนี้');
    await this.prisma.budget.delete({ where: { id: existing.id } });
    return { ok: true };
  }
}