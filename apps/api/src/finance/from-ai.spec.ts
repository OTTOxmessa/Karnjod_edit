import { draftsFromAi } from './from-ai';

describe('draftsFromAi', () => {
  it('แปลงบาทเป็นสตางค์และเก็บชื่อหมวดที่ AI เลือก', () => {
    const d = draftsFromAi({
      intent: 'record',
      items: [
        { type: 'EXPENSE', note: 'ข้าวกับแม่', amountBaht: 300, category: 'อาหารและเครื่องดื่ม' },
        { type: 'INCOME', note: 'salary', amountBaht: 15000.5, category: 'เงินเดือน' },
      ],
      needsClarification: null,
    });
    expect(d).toEqual([
      { type: 'EXPENSE', note: 'ข้าวกับแม่', amountSatang: 30000, categoryName: 'อาหารและเครื่องดื่ม' },
      { type: 'INCOME', note: 'salary', amountSatang: 1500050, categoryName: 'เงินเดือน' },
    ]);
  });

  it('ตัดรายการที่ยอดปัดแล้วเป็น 0 หรือไม่มีโน้ต', () => {
    const d = draftsFromAi({
      intent: 'record',
      items: [
        { type: 'EXPENSE', note: 'x', amountBaht: 0.001, category: 'อื่นๆ' },
        { type: 'EXPENSE', note: '  ', amountBaht: 10, category: 'อื่นๆ' },
      ],
      needsClarification: null,
    });
    expect(d).toEqual([]);
  });
});
