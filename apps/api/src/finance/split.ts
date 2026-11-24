export type Transfer = { from: string; to: string; amountSatang: number };

export type GroupExpenseInput = {
  paidBy: string;
  shares: { userId: string; shareSatang: number }[];
};

/** หารเท่ากัน เศษสตางค์ให้คนแรกๆ คนละ 1 สตางค์ ผลรวมเท่ายอดเดิมเสมอ */
export function splitEqually(amountSatang: number, userIds: string[]) {
  if (userIds.length === 0) throw new Error('no members to split');
  const base = Math.floor(amountSatang / userIds.length);
  const rem = amountSatang - base * userIds.length;
  return userIds.map((userId, i) => ({ userId, shareSatang: base + (i < rem ? 1 : 0) }));
}

/** ยอดสุทธิของแต่ละคน: บวก = ควรได้รับเงินคืน, ลบ = ต้องจ่ายเพิ่ม */
export function computeBalances(expenses: GroupExpenseInput[]): Map<string, number> {
  const bal = new Map<string, number>();
  const add = (id: string, v: number) => bal.set(id, (bal.get(id) ?? 0) + v);
  for (const e of expenses) {
    const total = e.shares.reduce((s, x) => s + x.shareSatang, 0);
    add(e.paidBy, total);
    for (const s of e.shares) add(s.userId, -s.shareSatang);
  }
  return bal;
}

/**
 * เคลียร์บิลแบบ greedy: จับคู่คนที่ติดเงินมากสุดกับคนที่ค้างรับมากสุด
 * ได้จำนวนครั้งโอนไม่เกิน (จำนวนคน - 1)
 */
export function settle(balances: Map<string, number>): Transfer[] {
  const debtors = [...balances].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  const creditors = [...balances].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
  const byAmount = (a: { v: number }, b: { v: number }) => b.v - a.v;
  const transfers: Transfer[] = [];

  while (debtors.length && creditors.length) {
    debtors.sort(byAmount);
    creditors.sort(byAmount);
    const d = debtors[0];
    const c = creditors[0];
    const amount = Math.min(d.v, c.v);
    transfers.push({ from: d.id, to: c.id, amountSatang: amount });
    d.v -= amount;
    c.v -= amount;
    if (d.v === 0) debtors.shift();
    if (c.v === 0) creditors.shift();
  }
  return transfers;
}
