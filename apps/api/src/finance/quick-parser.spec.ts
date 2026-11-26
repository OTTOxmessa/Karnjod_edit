import { quickParse } from './quick-parser';

describe('quickParse', () => {
  it('อ่านรายการเดียว', () => {
    expect(quickParse('กาแฟ 65')).toEqual([{ type: 'EXPENSE', note: 'กาแฟ', amountSatang: 6500 }]);
  });

  it('อ่านหลายรายการในข้อความเดียว', () => {
    expect(quickParse('ข้าว 50 น้ำ 15 ค่ารถ 30')).toEqual([
      { type: 'EXPENSE', note: 'ข้าว', amountSatang: 5000 },
      { type: 'EXPENSE', note: 'น้ำ', amountSatang: 1500 },
      { type: 'EXPENSE', note: 'ค่ารถ', amountSatang: 3000 },
    ]);
  });

  it('รองรับทศนิยม คอมมา และคำว่า บาท', () => {
    expect(quickParse('ค่าหอ 3,500.50 บาท')).toEqual([
      { type: 'EXPENSE', note: 'ค่าหอ', amountSatang: 350050 },
    ]);
  });

  it('จับคำว่าเงินเดือนเป็นรายรับ', () => {
    expect(quickParse('เงินเดือนเข้า 15000')?.[0].type).toBe('INCOME');
  });

  it('จับคำบอกรายรับอื่นๆ', () => {
    for (const t of ['รับเงิน 509', 'เงินเข้า 200', 'โอนเข้า 1000', 'ขายของได้ 350', 'เงินคืน 40']) {
      expect(quickParse(t)?.[0].type).toBe('INCOME');
    }
    expect(quickParse('ค่าข้าว 50')?.[0].type).toBe('EXPENSE');
  });

  it('คืน null เมื่อไม่แน่ใจ เพื่อส่งต่อให้ AI', () => {
    expect(quickParse('เมื่อวานใช้ไปเท่าไหร่')).toBeNull();
    expect(quickParse('')).toBeNull();
  });
});
