import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QuickTx } from './quick-parser';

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

  /** บันทึกหลายรายการใน transaction เดียว: สำเร็จทั้งหมดหรือไม่บันทึกเลย */
  async recordFromText(lineUserId: string, items: QuickTx[]) {
    const user = await this.upsertUser(lineUserId);
    return this.prisma.$transaction(
      items.map((it) =>
        this.prisma.transaction.create({
          data: {
            userId: user.id,
            type: it.type,
            amountSatang: it.amountSatang,
            note: it.note,
            source: 'TEXT',
          },
        }),
      ),
    );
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
