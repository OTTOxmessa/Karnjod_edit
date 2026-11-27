import { bkkDate, bkkMonthRange, bkkRange } from './bkk-time';

describe('bkk-time', () => {
  it('ใช้วันที่ตามเวลาไทย แม้ UTC ยังเป็นวันก่อน', () => {
    expect(bkkDate(new Date('2026-11-26T18:30:00Z'))).toBe('2026-11-27'); // 01:30 เวลาไทย
  });
  it('bkkRange รวมวันสุดท้าย', () => {
    const r = bkkRange('2026-11-01', '2026-11-30');
    expect(r.from.toISOString()).toBe('2026-10-31T17:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-11-30T17:00:00.000Z');
  });
  it('bkkRange ปฏิเสธวันที่ผิด', () => {
    expect(() => bkkRange('2026-13-01', '2026-11-30')).toThrow();
    expect(() => bkkRange('2026-11-30', '2026-11-01')).toThrow();
  });
  it('bkkMonthRange ข้ามปีได้', () => {
    const r = bkkMonthRange(new Date('2026-12-15T05:00:00Z'));
    expect(r.label).toBe('2026-12');
    expect(r.to.toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });
});
