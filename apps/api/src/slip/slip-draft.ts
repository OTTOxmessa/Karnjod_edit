import { SlipData } from '../ai/schemas';
import { bahtToSatang } from '../finance/money';

export type SlipDraft = {
  type: 'INCOME' | 'EXPENSE';
  amountSatang: number;
  occurredAt: Date;
  note: string;
  categoryName: string;
  bank: string | null;
  receiverName: string | null;
  datetimeFromSlip: boolean;
  /** slip = ใช้เวลาบนสลิป, missing = ไม่มี/อ่านไม่ได้, out_of_range = เก่าเกิน 1 ปีหรือเป็นอนาคต */
  datetimeStatus: 'slip' | 'missing' | 'out_of_range';
};

const DAY = 24 * 60 * 60 * 1000;

/**
 * ตรวจผลที่ AI อ่านจากรูปก่อนเก็บ — ไม่ใช่สลิป/ไม่มียอด = ไม่บันทึก
 * วันเวลาบนสลิปต้องอยู่ในช่วง 1 ปีที่ผ่านมาถึงพรุ่งนี้ ไม่อย่างนั้นใช้เวลาที่ได้รับรูปแทน
 */
export function slipDraftFrom(
  data: SlipData,
  now = new Date(),
): { ok: true; draft: SlipDraft } | { ok: false; reason: string } {
  if (data.kind === 'other') {
    return { ok: false, reason: 'รูปนี้ไม่ใช่สลิปหรือใบเสร็จ ส่งรูปสลิปโอนเงินหรือใบเสร็จมาได้เลย' };
  }
  if (data.amountBaht === null || !(data.amountBaht > 0)) {
    return { ok: false, reason: 'อ่านยอดเงินในรูปไม่ออก ลองส่งรูปที่ชัดกว่านี้ หรือพิมพ์เองแบบ "ค่าข้าว 120"' };
  }
  let occurredAt = now;
  let datetimeStatus: SlipDraft['datetimeStatus'] = 'missing';
  if (data.datetime) {
    const d = new Date(data.datetime);
    if (!Number.isNaN(d.getTime())) {
      if (d.getTime() > now.getTime() - 366 * DAY && d.getTime() < now.getTime() + DAY) {
        occurredAt = d;
        datetimeStatus = 'slip';
      } else {
        datetimeStatus = 'out_of_range';
      }
    }
  }
  const datetimeFromSlip = datetimeStatus === 'slip';
  const note = data.note.trim() || (data.receiverName ? `โอนให้ ${data.receiverName}` : 'สลิป');
  return {
    ok: true,
    draft: {
      type: data.type,
      amountSatang: bahtToSatang(data.amountBaht),
      occurredAt,
      note: note.slice(0, 100),
      categoryName: data.category,
      bank: data.bank,
      receiverName: data.receiverName,
      datetimeFromSlip,
      datetimeStatus,
    },
  };
}
