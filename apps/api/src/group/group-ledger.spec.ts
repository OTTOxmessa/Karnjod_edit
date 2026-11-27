import { splitEqually } from '../finance/split';
import { chooseParticipants, memberStats, remainingTransfers, tripBalances } from './group-ledger';

const members = ['A', 'B', 'C', 'D'];

describe('tripBalances / remainingTransfers', () => {
  const expenses = [{ paidBy: 'A', shares: splitEqually(120000, members) }]; // หมูกระทะ 1200 หาร 4

  it('ยังไม่มีใครโอน → B, C, D โอนให้ A คนละ 300', () => {
    const t = remainingTransfers(expenses, []);
    expect(t).toHaveLength(3);
    expect(t.every((x) => x.to === 'A' && x.amountSatang === 30000)).toBe(true);
  });

  it('B กดจ่ายแล้ว → เหลือ C, D', () => {
    const t = remainingTransfers(expenses, [{ from: 'B', to: 'A', amountSatang: 30000 }]);
    expect(t.map((x) => x.from).sort()).toEqual(['C', 'D']);
  });

  it('จ่ายครบทุกคน → ทุกคนเป็นศูนย์', () => {
    const paid = ['B', 'C', 'D'].map((from) => ({ from, to: 'A', amountSatang: 30000 }));
    expect([...tripBalances(expenses, paid).values()].every((v) => v === 0)).toBe(true);
    expect(remainingTransfers(expenses, paid)).toEqual([]);
  });

  it('เพิ่มบิลหลังเคลียร์บางส่วน → คิดต่อจากยอดที่จ่ายแล้ว', () => {
    const more = [...expenses, { paidBy: 'B', shares: splitEqually(40000, members) }]; // B จ่ายค่าน้ำ 400
    const t = remainingTransfers(more, [{ from: 'B', to: 'A', amountSatang: 30000 }]);
    const bal = tripBalances(more, [{ from: 'B', to: 'A', amountSatang: 30000 }]);
    for (const tr of t) {
      bal.set(tr.from, bal.get(tr.from)! + tr.amountSatang);
      bal.set(tr.to, bal.get(tr.to)! - tr.amountSatang);
    }
    expect([...bal.values()].every((v) => v === 0)).toBe(true);
    expect(t.length).toBeLessThanOrEqual(3);
  });
});

describe('memberStats', () => {
  it('จ่ายไป / ส่วนของตัวเอง รวมคนที่ยังไม่มีรายการด้วย', () => {
    const s = memberStats([{ paidBy: 'A', shares: splitEqually(1000, ['A', 'B']) }], ['A', 'B', 'C']);
    expect(s).toEqual([
      { userId: 'A', paidSatang: 1000, shareSatang: 500 },
      { userId: 'B', paidSatang: 0, shareSatang: 500 },
      { userId: 'C', paidSatang: 0, shareSatang: 0 },
    ]);
  });
});

describe('chooseParticipants', () => {
  const base = { payerId: 'A', memberIds: members, taggedIds: [] as string[], excludePayer: false, splitCount: null };

  it('ไม่แท็ก = ทุกคน คนจ่ายอยู่ลำดับแรก', () => {
    expect(chooseParticipants({ ...base, memberIds: ['B', 'A', 'C'] })).toEqual({ ok: true, userIds: ['A', 'B', 'C'] });
  });

  it('แท็ก = คนที่แท็ก + คนจ่าย', () => {
    expect(chooseParticipants({ ...base, taggedIds: ['C'] })).toEqual({ ok: true, userIds: ['A', 'C'] });
  });

  it('ไม่รวมเรา', () => {
    expect(chooseParticipants({ ...base, taggedIds: ['B', 'C'], excludePayer: true })).toEqual({
      ok: true, userIds: ['B', 'C'],
    });
  });

  it('หาร 4 ตรงกับสมาชิก 4 คน', () => {
    expect(chooseParticipants({ ...base, splitCount: 4 })).toMatchObject({ ok: true });
  });

  it('หาร 5 แต่มี 4 คน → ถามกลับ ไม่เดา', () => {
    expect(chooseParticipants({ ...base, splitCount: 5 })).toEqual({
      ok: false, reason: 'count_mismatch', expected: 5, actual: 4,
    });
  });

  it('ไม่รวมเราแต่ไม่มีคนอื่น → empty', () => {
    expect(chooseParticipants({ ...base, memberIds: ['A'], excludePayer: true })).toEqual({ ok: false, reason: 'empty' });
  });
});
