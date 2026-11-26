import { CategoryLike, guessCategory } from './categorize';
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
