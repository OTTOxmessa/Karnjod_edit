import { chooseCategoryMessage, savedItemsMessage, SavedItem, slipConfirmMessage } from './flex';
import { parsePostback } from './postback';

const item = (n: number, type: 'INCOME' | 'EXPENSE' = 'EXPENSE'): SavedItem => ({
  id: `tx${n}`,
  type,
  note: `รายการ ${n}`,
  amountSatang: 6500,
  categoryName: 'อาหารและเครื่องดื่ม',
});

describe('flex messages', () => {
  it('รายการเดียวเป็น bubble และปุ่มพก id ถูกต้อง', () => {
    const m = savedItemsMessage([item(1)]);
    expect(m.contents.type).toBe('bubble');
    const json = JSON.stringify(m);
    expect(json).toContain('65 บาท');
    const datas = [...json.matchAll(/"data":"([^"]+)"/g)].map((x) => parsePostback(x[1]));
    expect(datas).toEqual([{ a: 'cat', id: 'tx1' }, { a: 'undo', id: 'tx1' }]);
  });

  it('หลายรายการเป็น carousel ไม่เกิน 12 การ์ด และ altText ไม่เกิน 400', () => {
    const m = savedItemsMessage(Array.from({ length: 20 }, (_, i) => item(i)));
    expect(m.contents.type).toBe('carousel');
    expect((m.contents as { contents: unknown[] }).contents).toHaveLength(12);
    expect(m.altText.length).toBeLessThanOrEqual(400);
  });

  it('quick reply หมวดไม่เกิน 13 ปุ่ม และ label ไม่เกิน 20 ตัวอักษร', () => {
    const cats = Array.from({ length: 15 }, (_, i) => ({ id: `c${i}`, name: `หมวดที่ชื่อยาวมากๆๆๆๆๆๆ ${i}` }));
    const m = chooseCategoryMessage('tx1', 'กาแฟ', cats);
    expect(m.quickReply!.items!).toHaveLength(13);
    const last = m.quickReply!.items!.at(-1)!.action as { label: string; data: string };
    expect(last.label).toBe('➕ สร้างหมวดใหม่');
    expect(parsePostback(last.data)).toEqual({ a: 'newcat', id: 'tx1' });
    for (const q of m.quickReply!.items!) {
      expect((q.action as { label: string }).label.length).toBeLessThanOrEqual(20);
    }
    expect(parsePostback((m.quickReply!.items![0].action as { data: string }).data)).toEqual({ a: 'setcat', id: 'tx1', c: 'c0' });
  });

  it('parsePostback ปฏิเสธข้อมูลแปลก', () => {
    expect(parsePostback('a=drop&id=1')).toBeNull();
    expect(parsePostback('a=undo')).toBeNull();
    expect(parsePostback('a=setcat&id=1')).toBeNull();
    expect(parsePostback('a=newcat&id=tx9')).toEqual({ a: 'newcat', id: 'tx9' });
  });

  it('การ์ดสลิปมีปุ่มบันทึก/ไม่บันทึก และเตือนเมื่ออาจซ้ำ', () => {
    const card = {
      slipId: 's1',
      type: 'EXPENSE' as const,
      amountSatang: 25050,
      occurredAt: new Date('2026-11-27T02:31:00Z'),
      note: 'โอนให้ ร้านป้าแดง',
      categoryName: 'อาหารและเครื่องดื่ม',
      bank: 'KBank',
      datetimeFromSlip: true,
      possibleDuplicate: true,
    };
    const json = JSON.stringify(slipConfirmMessage(card));
    expect(json).toContain('-250.50 บาท');
    expect(json).toContain('09:31');
    expect(json).toContain('อาจซ้ำ');
    const datas = [...json.matchAll(/"data":"([^"]+)"/g)].map((x) => parsePostback(x[1]));
    expect(datas).toEqual([{ a: 'slipok', id: 's1' }, { a: 'slipno', id: 's1' }]);
    expect(JSON.stringify(slipConfirmMessage({ ...card, possibleDuplicate: false }))).not.toContain('อาจซ้ำ');
  });
});
