import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { bkkMonthRange } from '../common/bkk-time';
import { CategoryLike, guessCategory, isConfident } from './categorize';
import { TxDraft } from './from-ai';

type TxType = 'INCOME' | 'EXPENSE';
type Cat = CategoryLike & { userId: string | null };

export type SavedTx = {
  id: string;
  type: TxType;
  note: string;
  amountSatang: number;
  categoryName: string;
  occurredAt?: Date;
};

export type CategoryTotal = { category: string; totalSatang: number; count: number };

/** ชื่อซ้ำกันได้ระหว่างหมวดของผู้ใช้กับหมวดกลาง — เก็บตัวแรก (หมวดของผู้ใช้มาก่อน) */
function uniqueByName<T extends { name: string; type: string }>(cats: T[]): T[] {
  const seen = new Set<string>();
  return cats.filter((c) => {
    const k = `${c.type}:${c.name}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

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
  async categoriesFor(userId: string): Promise<Cat[]> {
    const cats: Cat[] = await this.prisma.category.findMany({
      where: { OR: [{ userId }, { userId: null }] },
    });
    return cats.sort((a, b) => Number(b.userId !== null) - Number(a.userId !== null));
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
    const cats = uniqueByName(await this.categoriesFor(user.id));
    return cats.map((c) => ({ name: c.name, type: c.type }));
  }

  /** บันทึกหลายรายการใน transaction เดียว: สำเร็จทั้งหมดหรือไม่บันทึกเลย */
  async recordFromText(lineUserId: string, items: TxDraft[]): Promise<SavedTx[]> {
    const user = await this.upsertUser(lineUserId);
    const categories = await this.categoriesFor(user.id);
    const rows = items.map((it) => ({
      ...it,
      // หมวดที่ AI เลือกใช้ได้เมื่อมีจริงและประเภทตรงกัน ไม่อย่างนั้นเดาจาก keyword
      category:
        categories.find((c) => c.name === it.categoryName && c.type === it.type) ??
        guessCategory(it.note, it.type, categories),
    }));
    const created: { id: string; occurredAt?: Date }[] = await this.prisma.$transaction(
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
    return rows.map((r, i) => ({
      id: created[i].id,
      type: r.type,
      note: r.note,
      amountSatang: r.amountSatang,
      categoryName: r.category?.name ?? 'ไม่มีหมวด',
      ...(created[i].occurredAt ? { occurredAt: created[i].occurredAt } : {}),
    }));
  }

  /** รายการของผู้ใช้คนนี้เท่านั้น (กันกดปุ่มของคนอื่น) */
  private async ownTx(lineUserId: string, txId: string) {
    return this.prisma.transaction.findFirst({
      where: { id: txId, user: { lineUserId } },
      include: { category: true },
    });
  }

  /** ยกเลิกรายการ — คืน null ถ้าไม่เจอหรือไม่ใช่ของผู้ใช้ */
  async undo(lineUserId: string, txId: string) {
    const tx = await this.ownTx(lineUserId, txId);
    if (!tx) return null;
    await this.prisma.$transaction(async (db: Prisma.TransactionClient) => {
      await db.transaction.delete({ where: { id: tx.id } });
      // รายการจากสลิป: ปลดสลิปให้ส่งรูปเดิมมาใหม่ได้ ไม่ถูกมองว่าซ้ำ
      if (tx.slipId) await db.slip.update({ where: { id: tx.slipId }, data: { status: 'REJECTED' } });
    });
    return { note: tx.note, amountSatang: tx.amountSatang, type: tx.type as TxType };
  }

  /** หมวดที่เปลี่ยนไปได้ (ประเภทเดียวกับรายการ) */
  async categoryChoices(lineUserId: string, txId: string) {
    const tx = await this.ownTx(lineUserId, txId);
    if (!tx) return null;
    const cats = uniqueByName(await this.categoriesFor(tx.userId)).filter(
      (c) => c.type === tx.type && c.id !== tx.categoryId && c.name !== tx.category?.name,
    );
    return { note: tx.note, categories: cats.map((c) => ({ id: c.id, name: c.name })) };
  }

  /**
   * เปลี่ยนหมวด + จำไว้: เพิ่มโน้ตเป็น keyword ในหมวดของผู้ใช้คนนี้
   * ครั้งหน้าพิมพ์โน้ตเดิม ระบบจะลงหมวดนี้เองโดยไม่ต้องถาม AI
   */
  async changeCategory(lineUserId: string, txId: string, categoryId: string) {
    const tx = await this.ownTx(lineUserId, txId);
    if (!tx) return null;
    const target = (await this.categoriesFor(tx.userId)).find((c) => c.id === categoryId);
    if (!target || target.type !== tx.type) return null;

    const keyword = tx.note.trim().toLowerCase();
    await this.prisma.$transaction(async (db: Prisma.TransactionClient) => {
      await db.transaction.update({ where: { id: tx.id }, data: { categoryId: target.id } });
      // เอาคำนี้ออกจากหมวดอื่นของผู้ใช้ก่อน (เคยสอนไว้แล้วเปลี่ยนใจ)
      const others = await db.category.findMany({
        where: { userId: tx.userId, keywords: { has: keyword }, NOT: { name: target.name, type: target.type } },
      });
      for (const o of others) {
        await db.category.update({
          where: { id: o.id },
          data: { keywords: o.keywords.filter((k: string) => k !== keyword) },
        });
      }
      const mine = await db.category.findFirst({
        where: { userId: tx.userId, name: target.name, type: target.type },
      });
      if (!mine) {
        await db.category.create({
          data: { userId: tx.userId, name: target.name, type: target.type, keywords: [keyword] },
        });
      } else if (!mine.keywords.includes(keyword)) {
        await db.category.update({ where: { id: mine.id }, data: { keywords: [...mine.keywords, keyword] } });
      }
    });
    return { note: tx.note, categoryName: target.name };
  }

  // ---------- สิ่งที่บอทกำลังรอจากผู้ใช้ (เช่น ชื่อหมวดใหม่) ----------

  /** ตั้งสถานะรอ หมดอายุใน ttlMinutes นาที */
  async setPending(lineUserId: string, action: 'newcat', txId: string, ttlMinutes = 5) {
    await this.prisma.user.update({
      where: { lineUserId },
      data: { pendingAction: action, pendingTxId: txId, pendingUntil: new Date(Date.now() + ttlMinutes * 60_000) },
    });
  }

  /** สถานะรอที่ยังไม่หมดอายุ */
  async getPending(lineUserId: string): Promise<{ action: 'newcat'; txId: string } | null> {
    const u = await this.prisma.user.findUnique({
      where: { lineUserId },
      select: { pendingAction: true, pendingTxId: true, pendingUntil: true },
    });
    if (!u?.pendingAction || !u.pendingTxId || !u.pendingUntil || u.pendingUntil < new Date()) return null;
    return u.pendingAction === 'newcat' ? { action: 'newcat', txId: u.pendingTxId } : null;
  }

  async clearPending(lineUserId: string) {
    await this.prisma.user.updateMany({
      where: { lineUserId },
      data: { pendingAction: null, pendingTxId: null, pendingUntil: null },
    });
  }

  /**
   * สร้างหมวดของผู้ใช้เอง แล้วย้ายรายการไปหมวดนั้น (+ จำ keyword ผ่าน changeCategory)
   * ถ้ามีหมวดชื่อนี้อยู่แล้ว (ของผู้ใช้หรือหมวดกลาง) ใช้ของเดิม ไม่สร้างซ้ำ
   */
  async createCategoryAndMove(lineUserId: string, txId: string, name: string) {
    const tx = await this.ownTx(lineUserId, txId);
    if (!tx) return null;
    const type = tx.type as TxType;
    const existing = (await this.categoriesFor(tx.userId)).find((c) => c.name === name && c.type === type);
    const categoryId =
      existing?.id ??
      (await this.prisma.category.create({ data: { userId: tx.userId, name, type, keywords: [] } })).id;
    const moved = await this.changeCategory(lineUserId, txId, categoryId);
    return moved ? { ...moved, created: !existing } : null;
  }

  /** ยอดรวมรายรับ/รายจ่ายในช่วงเวลา */
  async totalsBetween(lineUserId: string, from: Date, to: Date) {
    const rows = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: { user: { lineUserId }, occurredAt: { gte: from, lt: to } },
      _sum: { amountSatang: true },
    });
    const get = (t: TxType) =>
      rows.find((r: { type: string }) => r.type === t)?._sum.amountSatang ?? 0;
    return { incomeSatang: get('INCOME'), expenseSatang: get('EXPENSE') };
  }

  /** ยอดแยกตามหมวด เรียงจากมากไปน้อย (หมวดชื่อเดียวกันรวมกัน) */
  async breakdownBetween(lineUserId: string, from: Date, to: Date, type: TxType): Promise<CategoryTotal[]> {
    const txs: { amountSatang: number; category: { name: string } | null }[] =
      await this.prisma.transaction.findMany({
        where: { user: { lineUserId }, type, occurredAt: { gte: from, lt: to } },
        select: { amountSatang: true, category: { select: { name: true } } },
      });
    const map = new Map<string, CategoryTotal>();
    for (const t of txs) {
      const name = t.category?.name ?? 'ไม่มีหมวด';
      const cur = map.get(name) ?? { category: name, totalSatang: 0, count: 0 };
      cur.totalSatang += t.amountSatang;
      cur.count += 1;
      map.set(name, cur);
    }
    return [...map.values()].sort((a, b) => b.totalSatang - a.totalSatang);
  }

  /** รายการล่าสุดในช่วงเวลา (ใหม่สุดก่อน) */
  async listBetween(
    lineUserId: string,
    from: Date,
    to: Date,
    opts: { category?: string; type?: TxType; limit?: number } = {},
  ) {
    const txs: {
      occurredAt: Date;
      note: string;
      amountSatang: number;
      type: string;
      category: { name: string } | null;
    }[] = await this.prisma.transaction.findMany({
      where: {
        user: { lineUserId },
        occurredAt: { gte: from, lt: to },
        ...(opts.type ? { type: opts.type } : {}),
        ...(opts.category ? { category: { name: opts.category } } : {}),
      },
      orderBy: { occurredAt: 'desc' },
      take: Math.min(Math.max(opts.limit ?? 10, 1), 20),
      select: { occurredAt: true, note: true, amountSatang: true, type: true, category: { select: { name: true } } },
    });
    return txs;
  }

  /** ยอดรวมของเดือนปัจจุบันตามเวลาไทย */
  monthTotals(lineUserId: string, now = new Date()) {
    const { from, to } = bkkMonthRange(now);
    return this.totalsBetween(lineUserId, from, to);
  }
}
