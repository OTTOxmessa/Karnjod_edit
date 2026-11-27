import { bahtToSatang } from '../finance/money';

/** ส่วน mention ที่ LINE ส่งมากับข้อความ (index/length นับแบบ UTF-16 เหมือน string ของ JS) */
export type MentionInput = {
  index: number;
  length: number;
  type: string; // 'user' | 'all'
  userId?: string;
  isSelf?: boolean;
};

/** คนที่ถูกแท็ก — userId อาจไม่มี (LINE ไม่ส่งให้ถ้าคนนั้นไม่ยินยอม) จึงเก็บชื่อที่พิมพ์ไว้ใช้จับคู่แทน */
export type Tagged = { userId?: string; name: string };

export type GroupCommand =
  | { kind: 'join' }
  | { kind: 'summary' }
  | { kind: 'settle' }
  | { kind: 'close'; confirmed: boolean }
  | { kind: 'newtrip'; name: string | null; confirmed: boolean }
  | { kind: 'help' }
  | {
      kind: 'expense';
      note: string;
      amountSatang: number;
      /** "หาร 4" → 4, ไม่ระบุ = null */
      splitCount: number | null;
      /** "ไม่รวมเรา" → คนจ่ายไม่ได้ร่วมหาร */
      excludePayer: boolean;
      tagged: Tagged[];
    };

export const MAX_EXPENSE_SATANG = 1_000_000 * 100; // กันพิมพ์ผิดหลักและกันเกินขนาด Int

const SUMMARY = new Set(['สรุป', 'สรุปทริป', 'ยอดทริป', 'ยอด']);
const SETTLE = new Set(['เคลียร์บิล', 'เคลียบิล', 'เคลียร์', 'เคลียร์เงิน', 'ใครต้องจ่ายใคร']);
const HELP = new Set(['วิธีใช้', 'ช่วยด้วย', 'help', 'คำสั่ง']);
const SELF = '(?:เรา|ฉัน|ผม|หนู|กู|ตัวเอง|คนจ่าย)';

// "หมูกระทะ 1200" + ส่วนท้ายที่อนุญาต (หาร N คน / ไม่รวมเรา / เราจ่าย)
const EXPENSE = /^([^\d\s][^\d]*?)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:บาท|บ\.|฿)?(.*)$/;
const TAIL_TOKENS: RegExp[] = [
  /^หาร\s*(?:กับ)?\s*(\d+)?\s*(?:คน)?/,
  new RegExp(`^ไม่รวม${SELF}?`),
  new RegExp(`^${SELF}?จ่าย(?:ให้)?(?:ก่อน)?`),
  /^กับ/,
];

/** แทนที่ช่วงที่เป็น mention ด้วยช่องว่าง แล้วแยกคนที่ถูกแท็กออกมา */
export function stripMentions(text: string, mentions: MentionInput[] = []) {
  let clean = text;
  const tagged: Tagged[] = [];
  let botMentioned = false;
  let mentionAll = false;
  // ทำจากท้ายไปหน้า index จะได้ไม่เลื่อน
  for (const m of [...mentions].sort((a, b) => b.index - a.index)) {
    const raw = text.slice(m.index, m.index + m.length);
    clean = clean.slice(0, m.index) + ' '.repeat(m.length) + clean.slice(m.index + m.length);
    if (m.type === 'all') mentionAll = true;
    else if (m.isSelf) botMentioned = true;
    else tagged.unshift({ userId: m.userId, name: raw.replace(/^@/, '').trim() });
  }
  return { clean: clean.replace(/\s+/g, ' ').trim(), tagged, botMentioned, mentionAll };
}

/**
 * แปลงข้อความในกลุ่มเป็นคำสั่ง — คืน null ถ้าไม่ใช่ข้อความที่บอทควรตอบ
 * (ในกลุ่มคนคุยกันเยอะ บอทจึงตอบเฉพาะคำสั่งและรูปแบบที่ชัดเจน ไม่เรียก AI)
 */
export function parseGroupMessage(text: string, mentions: MentionInput[] = []): GroupCommand | null {
  const { clean, tagged, botMentioned } = stripMentions(text, mentions);
  const flat = clean.replace(/\s+/g, '');

  if (flat === 'เข้าร่วม' || flat === 'เข้าร่วมทริป' || flat === 'join') return { kind: 'join' };
  if (SUMMARY.has(flat)) return { kind: 'summary' };
  if (SETTLE.has(flat)) return { kind: 'settle' };
  if (HELP.has(flat.toLowerCase())) return { kind: 'help' };
  if (flat === 'ปิดทริป' || flat === 'ปิดทริปยืนยัน') {
    return { kind: 'close', confirmed: flat.endsWith('ยืนยัน') };
  }
  const nt = clean.match(/^เริ่มทริป(?:ใหม่)?\s*(.*)$/);
  if (nt) {
    let name = nt[1].trim();
    const confirmed = /(^|\s)ยืนยัน$/.test(name);
    if (confirmed) name = name.replace(/\s*ยืนยัน$/, '').trim();
    return { kind: 'newtrip', name: name ? name.slice(0, 40) : null, confirmed };
  }

  const expense = parseExpense(clean, tagged);
  if (expense) return expense;
  // แท็กบอทแต่อ่านไม่ออก → ส่งวิธีใช้
  return botMentioned ? { kind: 'help' } : null;
}

function parseExpense(clean: string, tagged: Tagged[]): GroupCommand | null {
  if (clean.length > 80) return null;
  const m = clean.match(EXPENSE);
  if (!m) return null;

  const note = m[1].trim();
  if (!note || note.length > 50) return null;
  const amountSatang = bahtToSatang(m[2]);
  if (amountSatang <= 0 || amountSatang > MAX_EXPENSE_SATANG) return null;

  // ส่วนท้ายต้องเป็นคำที่รู้จักทั้งหมด ไม่งั้นถือว่าเป็นข้อความคุยทั่วไป เช่น "นัด 7 โมงนะ"
  let rest = m[3].trim();
  let splitCount: number | null = null;
  let excludePayer = false;
  while (rest) {
    const hit = TAIL_TOKENS.map((re) => rest.match(re)).find((x) => x && x[0].length > 0);
    if (!hit) return null;
    if (hit[0].startsWith('หาร') && hit[1]) splitCount = Number(hit[1]);
    if (hit[0].startsWith('ไม่รวม')) excludePayer = true;
    rest = rest.slice(hit[0].length).trim();
  }
  if (splitCount !== null && (splitCount < 1 || splitCount > 100)) return null;

  return { kind: 'expense', note, amountSatang, splitCount, excludePayer, tagged };
}
