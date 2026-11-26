import { CategoryLike, guessCategory, isConfident } from './categorize';
import { DEFAULT_CATEGORIES } from './default-categories';

const cats: CategoryLike[] = DEFAULT_CATEGORIES.map((c, i) => ({ id: String(i), ...c }));
const name = (note: string, type: 'INCOME' | 'EXPENSE' = 'EXPENSE') =>
  guessCategory(note, type, cats)?.name;

describe('guessCategory', () => {
  it('จับคำพื้นฐาน', () => {
    expect(name('กาแฟ')).toBe('อาหารและเครื่องดื่ม');
    expect(name('ค่ารถ')).toBe('เดินทาง');
    expect(name('Shopee')).toBe('ช้อปปิ้ง');
  });

  it('คำที่ยาวกว่าชนะ', () => {
    expect(name('น้ำ')).toBe('อาหารและเครื่องดื่ม');
    expect(name('ค่าน้ำ')).toBe('ที่พักและบิล');
    expect(name('หนังสือ')).toBe('การศึกษา');
    expect(name('ดูหนัง')).toBe('บันเทิง');
  });

  it('ไม่ตรงอะไรเลยใช้หมวดสำรอง', () => {
    expect(name('ของขวัญแม่')).toBe('อื่นๆ');
    expect(name('พ่อให้', 'INCOME')).toBe('รายได้อื่น');
  });

  it('แยกรายรับกับรายจ่าย', () => {
    expect(name('เงินเดือนเข้า', 'INCOME')).toBe('เงินเดือน');
    expect(name('รับเงิน', 'INCOME')).toBe('รายได้อื่น');
  });
});

describe('isConfident', () => {
  const ok = (note: string, type: 'INCOME' | 'EXPENSE' = 'EXPENSE') => isConfident(note, type, cats);
  it('ข้อความสั้นที่ตรง keyword เชื่อได้', () => {
    expect(ok('กาแฟ')).toBe(true);
    expect(ok('ค่ารถ')).toBe(true);
    expect(ok('เงินเดือนเข้า', 'INCOME')).toBe(true);
    expect(ok('รับเงิน', 'INCOME')).toBe(true);
  });
  it('ประโยคยาวหรือไม่เจอ keyword ให้ AI อ่าน', () => {
    expect(ok('ได้ค่าขนมจากพ่อ')).toBe(false);
    expect(ok('เมื่อวานไปกับแม่ไป')).toBe(false);
    expect(ok('lunch')).toBe(false);
  });
});
