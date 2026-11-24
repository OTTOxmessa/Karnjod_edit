import { computeBalances, settle, splitEqually } from './split';

describe('splitEqually', () => {
  it('ผลรวมเท่ายอดเดิมเสมอ แม้หารไม่ลงตัว', () => {
    const shares = splitEqually(100, ['a', 'b', 'c']);
    expect(shares.map((s) => s.shareSatang)).toEqual([34, 33, 33]);
    expect(shares.reduce((s, x) => s + x.shareSatang, 0)).toBe(100);
  });

  it('ไม่มีสมาชิก = error', () => {
    expect(() => splitEqually(100, [])).toThrow();
  });
});

describe('settle', () => {
  it('หมูกระทะ 1200 บาท หาร 4 คน A จ่ายคนเดียว', () => {
    const exp = [{ paidBy: 'A', shares: splitEqually(120000, ['A', 'B', 'C', 'D']) }];
    const t = settle(computeBalances(exp));
    expect(t).toHaveLength(3);
    expect(t.every((x) => x.to === 'A' && x.amountSatang === 30000)).toBe(true);
  });

  it('หลายบิลหักลบกันแล้วโอนไม่เกิน n-1 ครั้ง และทุกคนเป็นศูนย์', () => {
    const exp = [
      { paidBy: 'A', shares: splitEqually(90000, ['A', 'B', 'C']) },
      { paidBy: 'B', shares: splitEqually(30000, ['A', 'B', 'C']) },
      { paidBy: 'C', shares: splitEqually(60000, ['B', 'C']) },
    ];
    const bal = computeBalances(exp);
    const transfers = settle(bal);
    expect(transfers.length).toBeLessThanOrEqual(2);
    for (const tr of transfers) {
      bal.set(tr.from, bal.get(tr.from)! + tr.amountSatang);
      bal.set(tr.to, bal.get(tr.to)! - tr.amountSatang);
    }
    expect([...bal.values()].every((v) => v === 0)).toBe(true);
  });

  it('ทุกคนจ่ายเท่ากันแล้ว = ไม่ต้องโอน', () => {
    const exp = [
      { paidBy: 'A', shares: splitEqually(10000, ['A', 'B']) },
      { paidBy: 'B', shares: splitEqually(10000, ['A', 'B']) },
    ];
    expect(settle(computeBalances(exp))).toEqual([]);
  });
});
