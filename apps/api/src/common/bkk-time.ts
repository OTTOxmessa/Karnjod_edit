/** เวลาทั้งระบบคิดตามเวลาไทย (UTC+7) ไม่ขึ้นกับเครื่องที่รัน server */
const TZ = 'Asia/Bangkok';

/** 'YYYY-MM-DD' ตามเวลาไทย */
export function bkkDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
}

/** เที่ยงคืนเวลาไทยของวันที่ 'YYYY-MM-DD' */
export function bkkStartOfDay(ymd: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) throw new Error(`invalid date: ${ymd}`);
  const d = new Date(`${ymd}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) throw new Error(`invalid date: ${ymd}`);
  return d;
}

/** ช่วง [from, to) ครอบคลุมวันที่ from ถึง to (รวมวัน to) ตามเวลาไทย */
export function bkkRange(fromYmd: string, toYmd: string): { from: Date; to: Date } {
  const from = bkkStartOfDay(fromYmd);
  const to = new Date(bkkStartOfDay(toYmd).getTime() + 24 * 60 * 60 * 1000);
  if (to <= from) throw new Error('to must be on or after from');
  return { from, to };
}

/** ช่วงของเดือนปัจจุบันตามเวลาไทย */
export function bkkMonthRange(now: Date = new Date()): { from: Date; to: Date; label: string } {
  const [y, m] = bkkDate(now).split('-').map(Number);
  const from = new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00+07:00`);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const to = new Date(`${ny}-${String(nm).padStart(2, '0')}-01T00:00:00+07:00`);
  return { from, to, label: `${y}-${String(m).padStart(2, '0')}` };
}
