import { z } from 'zod';

/** JSON ที่ AI ต้องตอบเมื่อแปลงข้อความเป็นรายการ — ไม่ผ่าน schema = ถามผู้ใช้ใหม่ ไม่เดา */
export const ParsedTxSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE']),
  note: z.string().min(1),
  amountBaht: z.number().positive(),
  category: z.string(), // ต้องเป็นชื่อหนึ่งในรายการหมวดที่ส่งไปให้
});
export const ParseResultSchema = z.object({
  /** record = จดรายการ, question = ถามเรื่องเงินของตัวเอง, other = อย่างอื่น */
  intent: z.enum(['record', 'question', 'other']),
  items: z.array(ParsedTxSchema),
  needsClarification: z.string().nullable(),
});

/** JSON ที่ AI ต้องตอบเมื่ออ่านสลิป */
export const SlipSchema = z.object({
  amountBaht: z.number().positive(),
  datetime: z.string().nullable(),
  receiverName: z.string().nullable(),
  bank: z.string().nullable(),
});

export type ParseResult = z.infer<typeof ParseResultSchema>;
export type SlipData = z.infer<typeof SlipSchema>;
