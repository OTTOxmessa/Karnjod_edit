export type CategoryLike = {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  keywords: string[];
};

export const DEFAULT_EXPENSE = 'อื่นๆ';
export const DEFAULT_INCOME = 'รายได้อื่น';

/**
 * เดาหมวดจากคำในโน้ตแบบไม่ใช้ AI: คำที่ยาวที่สุดที่ตรงชนะ
 * (เช่น "ค่าน้ำ" ชนะ "น้ำ" เพื่อแยกค่าน้ำประปาออกจากน้ำดื่ม)
 * หมวดของผู้ใช้เอง (userId ไม่ว่าง) ควรถูกส่งมาก่อนหมวดกลาง เพื่อชนะเมื่อยาวเท่ากัน
 */
export function guessCategory<T extends CategoryLike>(
  note: string,
  type: 'INCOME' | 'EXPENSE',
  categories: T[],
): T | undefined {
  const text = note.toLowerCase();
  let best: { cat: T; len: number } | undefined;
  for (const cat of categories) {
    if (cat.type !== type) continue;
    for (const kw of cat.keywords) {
      const k = kw.toLowerCase();
      if (k && text.includes(k) && (!best || k.length > best.len)) {
        best = { cat, len: k.length };
      }
    }
  }
  if (best) return best.cat;
  const fallback = type === 'INCOME' ? DEFAULT_INCOME : DEFAULT_EXPENSE;
  return categories.find((c) => c.type === type && c.name === fallback);
}
