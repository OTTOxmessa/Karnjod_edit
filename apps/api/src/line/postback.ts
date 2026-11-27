/** ข้อมูลในปุ่ม postback (ยาวไม่เกิน 300 ตัวอักษรตามข้อจำกัด LINE) */
export type Postback =
  | { a: 'undo'; id: string }
  | { a: 'cat'; id: string }
  | { a: 'newcat'; id: string }
  | { a: 'slipok'; id: string }
  | { a: 'slipno'; id: string }
  // โหมดกลุ่ม
  | { a: 'gjoin'; id: string } // id = ทริป
  | { a: 'gundo'; id: string } // id = ค่าใช้จ่ายกลุ่ม
  | { a: 'gpaid'; id: string } // id = รายการโอนจากเคลียร์บิล
  | { a: 'setcat'; id: string; c: string };

export function encodePostback(p: Postback): string {
  const s = new URLSearchParams(p as Record<string, string>).toString();
  if (s.length > 300) throw new Error('postback data too long');
  return s;
}

const SIMPLE = new Set(['undo', 'cat', 'newcat', 'slipok', 'slipno', 'gjoin', 'gundo', 'gpaid']);

export function parsePostback(data: string): Postback | null {
  const q = new URLSearchParams(data);
  const a = q.get('a');
  const id = q.get('id');
  if (!id) return null;
  if (a && SIMPLE.has(a)) return { a, id } as Postback;
  if (a === 'setcat') {
    const c = q.get('c');
    return c ? { a, id, c } : null;
  }
  return null;
}
