import { ParseResult } from '../ai/schemas';
import { bahtToSatang } from './money';
import { QuickTx } from './quick-parser';

export type TxDraft = QuickTx & { categoryName?: string };

/** แปลงผลจาก AI เป็นรายการที่พร้อมบันทึก (เงินเป็นสตางค์) — ตัดรายการยอด 0 ทิ้ง */
export function draftsFromAi(result: ParseResult): TxDraft[] {
  return result.items
    .map((i) => ({
      type: i.type,
      note: i.note.trim(),
      amountSatang: bahtToSatang(i.amountBaht),
      categoryName: i.category,
    }))
    .filter((d) => d.amountSatang > 0 && d.note.length > 0);
}
