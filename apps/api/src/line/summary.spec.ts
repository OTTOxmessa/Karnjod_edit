import { summaryText, thaiMonthLabel } from './summary';

describe('summaryText', () => {
  it('แสดงยอด คงเหลือ และหมวดเรียงตามที่ส่งมา', () => {
    const t = summaryText('พฤศจิกายน 2569', { incomeSatang: 50900, expenseSatang: 18500 }, [
      { category: 'อาหารและเครื่องดื่ม', totalSatang: 18500, count: 2 },
    ]);
    expect(t).toContain('รายรับ 509 บาท');
    expect(t).toContain('รายจ่าย 185 บาท');
    expect(t).toContain('คงเหลือ 324 บาท');
    expect(t).toContain('• อาหารและเครื่องดื่ม 185 บาท (2 รายการ)');
  });

  it('เกิน 5 หมวดรวมที่เหลือเป็นบรรทัดเดียว และคงเหลือติดลบได้', () => {
    const cats = Array.from({ length: 7 }, (_, i) => ({ category: `c${i}`, totalSatang: 100, count: 1 }));
    const t = summaryText('x', { incomeSatang: 0, expenseSatang: 700 }, cats);
    expect(t).toContain('• หมวดอื่นอีก 2 หมวด 2 บาท');
    expect(t).toContain('คงเหลือ -7 บาท');
  });

  it('ชื่อเดือนเป็นภาษาไทย พ.ศ.', () => {
    expect(thaiMonthLabel(new Date('2026-11-27T03:00:00Z'))).toBe('พฤศจิกายน 2569');
  });
});
