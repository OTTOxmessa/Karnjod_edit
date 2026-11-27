/** ตรวจชื่อหมวดที่ผู้ใช้พิมพ์เอง — คืนชื่อที่จัดรูปแล้ว หรือข้อความบอกว่าผิดตรงไหน */
export function validateCategoryName(input: string): { ok: true; name: string } | { ok: false; reason: string } {
  const name = input.replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, reason: 'ชื่อหมวดว่างอยู่' };
  if (name.length > 20) return { ok: false, reason: 'ชื่อหมวดยาวเกิน 20 ตัวอักษร' };
  if (/^\d+([.,]\d+)?$/.test(name)) return { ok: false, reason: 'ชื่อหมวดเป็นตัวเลขอย่างเดียวไม่ได้' };
  if (name === 'ไม่มีหมวด') return { ok: false, reason: 'ชื่อนี้ใช้ไม่ได้' };
  return { ok: true, name };
}
