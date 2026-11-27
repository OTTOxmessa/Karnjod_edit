import { computeBalances, GroupExpenseInput, settle, Transfer } from '../finance/split';

/** ยอดสุทธิของทริป = ค่าใช้จ่ายทั้งหมด + เงินที่โอนคืนกันแล้ว (กด "จ่ายแล้ว") */
export function tripBalances(expenses: GroupExpenseInput[], paid: Transfer[]): Map<string, number> {
  const bal = computeBalances(expenses);
  const add = (id: string, v: number) => bal.set(id, (bal.get(id) ?? 0) + v);
  for (const t of paid) {
    add(t.from, t.amountSatang); // คนโอนจ่ายหนี้ไปแล้ว ยอดติดลบลดลง
    add(t.to, -t.amountSatang); // คนรับได้เงินคืนแล้ว ยอดค้างรับลดลง
  }
  return bal;
}

/** แผนโอนที่เหลือ (จำนวนครั้งโอนไม่เกิน จำนวนคน - 1) */
export function remainingTransfers(expenses: GroupExpenseInput[], paid: Transfer[]): Transfer[] {
  return settle(tripBalances(expenses, paid));
}

export type MemberStat = { userId: string; paidSatang: number; shareSatang: number };

/** แต่ละคนจ่ายไปเท่าไหร่ และส่วนของตัวเองเท่าไหร่ (ใช้แสดงในสรุปทริป) */
export function memberStats(expenses: GroupExpenseInput[], memberIds: string[]): MemberStat[] {
  const stats = new Map<string, MemberStat>(
    memberIds.map((id) => [id, { userId: id, paidSatang: 0, shareSatang: 0 }]),
  );
  const get = (id: string) => {
    if (!stats.has(id)) stats.set(id, { userId: id, paidSatang: 0, shareSatang: 0 });
    return stats.get(id)!;
  };
  for (const e of expenses) {
    get(e.paidBy).paidSatang += e.shares.reduce((s, x) => s + x.shareSatang, 0);
    for (const s of e.shares) get(s.userId).shareSatang += s.shareSatang;
  }
  return [...stats.values()];
}

export type Participants =
  | { ok: true; userIds: string[] }
  | { ok: false; reason: 'empty' | 'count_mismatch'; expected?: number; actual?: number };

/**
 * เลือกคนที่ร่วมหาร
 * - ไม่แท็กใคร = ทุกคนในทริป
 * - แท็ก = คนที่แท็ก + คนจ่าย
 * - "ไม่รวมเรา" = ตัดคนจ่ายออก
 * - "หาร N" ต้องตรงกับจำนวนคนที่ได้ ไม่งั้นถามกลับ (ดีกว่าเดาแล้วหารผิด)
 * คนจ่ายอยู่ลำดับแรกเสมอ จึงรับเศษสตางค์ไปเอง
 */
export function chooseParticipants(opts: {
  payerId: string;
  memberIds: string[];
  taggedIds: string[];
  excludePayer: boolean;
  splitCount: number | null;
}): Participants {
  const base = opts.taggedIds.length > 0 ? [opts.payerId, ...opts.taggedIds] : [opts.payerId, ...opts.memberIds];
  let ids = [...new Set(base)];
  if (opts.excludePayer) ids = ids.filter((id) => id !== opts.payerId);
  if (ids.length === 0) return { ok: false, reason: 'empty' };
  if (opts.splitCount !== null && opts.splitCount !== ids.length) {
    return { ok: false, reason: 'count_mismatch', expected: opts.splitCount, actual: ids.length };
  }
  return { ok: true, userIds: ids };
}
