import { validateCategoryName } from './category-name';

describe('validateCategoryName', () => {
  it('ตัดช่องว่างเกินและรับชื่อปกติ', () => {
    expect(validateCategoryName('  ค่า   แมว ')).toEqual({ ok: true, name: 'ค่า แมว' });
  });
  it('ปฏิเสธชื่อว่าง ยาวเกิน ตัวเลขล้วน', () => {
    expect(validateCategoryName('   ').ok).toBe(false);
    expect(validateCategoryName('ก'.repeat(21)).ok).toBe(false);
    expect(validateCategoryName('500').ok).toBe(false);
    expect(validateCategoryName('ไม่มีหมวด').ok).toBe(false);
  });
});
