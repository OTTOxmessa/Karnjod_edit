import { bahtToSatang } from './money';

export type QuickTx = {
  type: 'INCOME' | 'EXPENSE';
  note: string;
  amountSatang: number;
};

const INCOME_WORDS = [
  'เงินเดือน', 'รายได้', 'รายรับ', 'ได้เงิน', 'รับเงิน', 'ได้รับ', 'เงินเข้า', 'โอนเข้า',
  'โบนัส', 'ขายของ', 'ขายได้', 'ค่าจ้าง', 'ค่าแรง', 'ดอกเบี้ย', 'คืนเงิน', 'เงินคืน',
];

// จับคู่ "ข้อความ ตัวเลข" ซ้ำได้หลายคู่ เช่น "ข้าว 50 น้ำ 15 ค่ารถ 30"
const PAIR = /([^\d\s][^\d]*?)\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:บาท|บ\.?))?(?=\s|$)/g;

/**
 * ตัวแปลงแบบเร็ว ไม่ใช้ AI — ใช้กับข้อความรูปแบบง่าย
 * คืนค่า null ถ้าไม่แน่ใจ เพื่อส่งต่อให้ AI (สัปดาห์ 2)
 */
export function quickParse(input: string): QuickTx[] | null {
  const text = input.trim();
  if (!text) return null;

  const result: QuickTx[] = [];
  let consumed = '';
  for (const m of text.matchAll(PAIR)) {
    const note = m[1].trim();
    if (!note) continue;
    const amountSatang = bahtToSatang(m[2]);
    if (amountSatang === 0) continue;
    const type = INCOME_WORDS.some((w) => note.includes(w)) ? 'INCOME' : 'EXPENSE';
    result.push({ type, note, amountSatang });
    consumed += m[0];
  }

  // ถ้ามีข้อความเหลือที่ไม่ถูกจับ (เช่น "เมื่อวานกินข้าวกับแม่ไปเท่าไหร่") ให้ AI ทำแทน
  const leftover = text.replace(/\s+/g, '').length - consumed.replace(/\s+/g, '').length;
  if (result.length === 0 || leftover > 0) return null;
  return result;
}
