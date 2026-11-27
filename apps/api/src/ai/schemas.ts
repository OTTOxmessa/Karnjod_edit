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

/** JSON ที่ AI ต้องตอบเมื่ออ่านรูป (สลิปโอนเงิน / ใบเสร็จ / อย่างอื่น) */
export const SlipSchema = z.object({
  kind: z.enum(['transfer_slip', 'receipt', 'other']),
  type: z.enum(['INCOME', 'EXPENSE']),
  amountBaht: z.number().nullable(),
  datetime: z.string().nullable(), // ISO 8601 เวลาไทย
  receiverName: z.string().nullable(),
  bank: z.string().nullable(),
  note: z.string(), // คำอธิบายสั้นๆ เช่น "โอนให้ ร้านป้าแดง"
  category: z.string(),
});

export type ParseResult = z.infer<typeof ParseResultSchema>;
export type SlipData = z.infer<typeof SlipSchema>;
