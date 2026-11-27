/** ข้อมูลในปุ่ม postback (ยาวไม่เกิน 300 ตัวอักษรตามข้อจำกัด LINE) */
export type Postback =
  | { a: 'undo'; id: string }
  | { a: 'cat'; id: string }
  | { a: 'newcat'; id: string }
  | { a: 'slipok'; id: string }
  | { a: 'slipno'; id: string }
  | { a: 'setcat'; id: string; c: string };

export function encodePostback(p: Postback): string {
  const s = new URLSearchParams(p as Record<string, string>).toString();
  if (s.length > 300) throw new Error('postback data too long');
  return s;
}

export function parsePostback(data: string): Postback | null {
  const q = new URLSearchParams(data);
  const a = q.get('a');
  const id = q.get('id');
  if (!id) return null;
  if (a === 'undo' || a === 'cat' || a === 'newcat' || a === 'slipok' || a === 'slipno') return { a, id };
  if (a === 'setcat') {
    const c = q.get('c');
    return c ? { a, id, c } : null;
  }
  return null;
}
