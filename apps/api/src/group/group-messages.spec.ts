import { parsePostback } from '../line/postback';
import { expenseCard, joinCard, settleCard, tripLabel, tripSummaryMessage } from './group-messages';
import type { Member, TripLedger } from './group.service';

const m = (id: string, name: string): Member => ({ userId: id, lineUserId: `U_${id}`, name });
const A = m('a', 'เอ');
const B = m('b', 'บี');
const C = m('c', 'ซี');

/** ดึง action ของปุ่มทั้งหมดใน Flex เพื่อตรวจข้อจำกัดของ LINE */
function actions(node: unknown): { label: string; data: string }[] {
  if (!node || typeof node !== 'object') return [];
  const n = node as Record<string, unknown>;
  const own = n.type === 'button' ? [n.action as { label: string; data: string }] : [];
  return [...own, ...Object.values(n).flatMap((v) => (Array.isArray(v) ? v.flatMap(actions) : actions(v)))];
}

describe('tripLabel', () => {
  it('ไม่เติม "ทริป" ซ้ำ', () => {
    expect(tripLabel('ควย')).toBe('ทริป ควย');
    expect(tripLabel('ทริป ควย')).toBe('ทริป ควย');
    expect(tripLabel('ทริปเชียงใหม่')).toBe('ทริปเชียงใหม่');
  });
});

describe('group messages', () => {
  it('การ์ดเข้าร่วมมีปุ่ม gjoin ของทริปนั้น', () => {
    const msg = joinCard('ทริป เชียงใหม่', 2, 'trip1');
    expect(actions(msg).map((a) => parsePostback(a.data))).toEqual([{ a: 'gjoin', id: 'trip1' }]);
  });

  it('การ์ดค่าใช้จ่ายบอกคนจ่าย จำนวนคน และปุ่มยกเลิก', () => {
    const msg = expenseCard({
      ok: true,
      expense: { id: 'e1', note: 'หมูกระทะ', amountSatang: 120000 },
      payer: A,
      shares: [A, B, C].map((member, i) => ({ member, shareSatang: i === 0 ? 40000 : 40000 })),
    });
    expect(msg.altText).toBe('เอ จ่าย หมูกระทะ 1,200 บาท หาร 3 คน');
    expect(JSON.stringify(msg)).toContain('คนละ ~400 บาท');
    expect(parsePostback(actions(msg)[0].data)).toEqual({ a: 'gundo', id: 'e1' });
  });

  it('เคลียร์บิล: 1 ปุ่ม "จ่ายแล้ว" ต่อ 1 การโอน และ label ไม่เกิน 20 ตัวอักษร', () => {
    const msg = settleCard('ทริป ทะเล', [
      { id: 's1', from: B, to: A, amountSatang: 30000 },
      { id: 's2', from: C, to: A, amountSatang: 30050 },
    ]);
    const acts = actions(msg);
    expect(acts.map((a) => parsePostback(a.data))).toEqual([
      { a: 'gpaid', id: 's1' },
      { a: 'gpaid', id: 's2' },
    ]);
    expect(acts.every((a) => a.label.length <= 20)).toBe(true);
    expect((msg as { altText: string }).altText).toBe('เคลียร์บิล: บี→เอ 300, ซี→เอ 300.50');
  });

  it('ไม่มีใครต้องโอน → ข้อความธรรมดา', () => {
    expect(settleCard('ทริป ทะเล', [])).toMatchObject({ type: 'text' });
  });

  it('สรุปทริปเรียงคนที่ได้คืนมากสุดก่อน', () => {
    const ledger: TripLedger = {
      trip: { id: 't', name: 'ทะเล', lineGroupId: 'G', status: 'OPEN' },
      members: [A, B],
      expenseCount: 1,
      totalSatang: 100000,
      stats: [
        { userId: 'b', member: B, paidSatang: 0, shareSatang: 50000, balanceSatang: -50000 },
        { userId: 'a', member: A, paidSatang: 100000, shareSatang: 50000, balanceSatang: 50000 },
      ],
      outstanding: [{ from: 'b', to: 'a', amountSatang: 50000 }],
    };
    const msg = tripSummaryMessage(ledger);
    expect(msg.type).toBe('flex'); // Flex: LINE ไม่ทำตัวเลขเป็นลิงก์เบอร์โทร
    const text = JSON.stringify(msg.contents);
    expect(text.indexOf('"เอ"')).toBeLessThan(text.indexOf('"บี"'));
    expect(text).toContain('ทริป ทะเล');
    expect(text).toContain('ได้คืน 500 บาท');
    expect(text).toContain('ต้องจ่าย 500 บาท');
    expect(text).toContain('เคลียร์บิล');
  });
});
