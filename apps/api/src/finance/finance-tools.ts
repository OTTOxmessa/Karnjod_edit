import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ToolDef } from '../ai/ai-provider.interface';
import { bkkDate, bkkRange } from '../common/bkk-time';
import { satangToBaht } from './money';
import { TransactionService } from './transaction.service';

const ymd = { type: 'string', description: 'วันที่รูปแบบ YYYY-MM-DD (เวลาไทย)' };

/** ฟังก์ชันที่ AI เรียกได้ตอนตอบคำถาม — ทุกตัวอ่านอย่างเดียว และกรองด้วย userId จากโค้ดเสมอ */
export const FINANCE_TOOLS: ToolDef[] = [
  {
    name: 'get_totals',
    description: 'ยอดรวมรายรับและรายจ่ายในช่วงวันที่ (รวมวันสุดท้าย) หน่วยบาท',
    parameters: {
      type: 'object',
      properties: { from: ymd, to: ymd },
      required: ['from', 'to'],
    },
  },
  {
    name: 'get_category_breakdown',
    description: 'ยอดแยกตามหมวดในช่วงวันที่ เรียงจากมากไปน้อย หน่วยบาท',
    parameters: {
      type: 'object',
      properties: { from: ymd, to: ymd, type: { type: 'string', enum: ['INCOME', 'EXPENSE'] } },
      required: ['from', 'to', 'type'],
    },
  },
  {
    name: 'list_transactions',
    description: 'รายการล่าสุดในช่วงวันที่ กรองตามหมวดหรือประเภทได้ สูงสุด 20 รายการ',
    parameters: {
      type: 'object',
      properties: {
        from: ymd,
        to: ymd,
        category: { type: 'string', description: 'ชื่อหมวดตรงตัว (ไม่บังคับ)' },
        type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
        limit: { type: 'integer', minimum: 1, maximum: 20 },
      },
      required: ['from', 'to'],
    },
  },
];

const Range = z.object({ from: z.string(), to: z.string() });
const Breakdown = Range.extend({ type: z.enum(['INCOME', 'EXPENSE']) });
const List = Range.extend({
  category: z.string().optional(),
  type: z.enum(['INCOME', 'EXPENSE']).optional(),
  limit: z.number().int().min(1).max(20).optional(),
});

@Injectable()
export class FinanceTools {
  constructor(private readonly tx: TransactionService) {}

  /** system prompt สำหรับโหมดถามตอบ — บอกวันที่วันนี้ให้ AI คำนวณช่วงเวลาเองได้ */
  systemPrompt(now = new Date()): string {
    return `คุณคือ "ค้านจด" ผู้ช่วยการเงินใน LINE วันนี้คือ ${bkkDate(now)} (เวลาไทย)
ตอบคำถามเรื่องรายรับรายจ่ายของผู้ใช้โดยเรียกฟังก์ชันเพื่อดึงตัวเลขจริงเท่านั้น ห้ามเดาตัวเลข
- "เดือนนี้" = วันที่ 1 ของเดือนนี้ถึงวันนี้, "สัปดาห์นี้" = วันจันทร์ถึงวันนี้, "เมื่อวาน" = วันก่อนหน้า
- ตอบสั้น 1–3 ประโยค เป็นภาษาเดียวกับคำถาม ใส่หน่วยบาท ไม่ใช้ markdown
- ถ้าไม่มีข้อมูล ให้บอกตรงๆ ว่ายังไม่มีรายการในช่วงนั้น`;
  }

  /** ตัวรันฟังก์ชันของผู้ใช้คนหนึ่ง — args จาก AI ตรวจด้วย Zod ก่อนเสมอ */
  executorFor(lineUserId: string) {
    return async (name: string, args: Record<string, unknown>): Promise<unknown> => {
      switch (name) {
        case 'get_totals': {
          const a = Range.parse(args);
          const { from, to } = bkkRange(a.from, a.to);
          const t = await this.tx.totalsBetween(lineUserId, from, to);
          return { incomeBaht: satangToBaht(t.incomeSatang), expenseBaht: satangToBaht(t.expenseSatang) };
        }
        case 'get_category_breakdown': {
          const a = Breakdown.parse(args);
          const { from, to } = bkkRange(a.from, a.to);
          const rows = await this.tx.breakdownBetween(lineUserId, from, to, a.type);
          return rows.map((r) => ({ category: r.category, totalBaht: satangToBaht(r.totalSatang), count: r.count }));
        }
        case 'list_transactions': {
          const a = List.parse(args);
          const { from, to } = bkkRange(a.from, a.to);
          const rows = await this.tx.listBetween(lineUserId, from, to, a);
          return rows.map((r) => ({
            date: bkkDate(r.occurredAt),
            note: r.note,
            type: r.type,
            amountBaht: satangToBaht(r.amountSatang),
            category: r.category?.name ?? null,
          }));
        }
        default:
          throw new Error(`unknown tool: ${name}`);
      }
    };
  }
}
