/** แปลงจำนวนเงินบาท (เช่น "65" หรือ "12.50") เป็นสตางค์แบบจำนวนเต็ม */
export function bahtToSatang(baht: string | number): number {
  const n = typeof baht === 'number' ? baht : Number(baht.replace(/,/g, ''));
  if (!Number.isFinite(n) || n < 0) throw new Error(`invalid amount: ${baht}`);
  return Math.round(n * 100);
}

/** แสดงสตางค์เป็นข้อความบาท เช่น 6550 -> "65.50" */
export function formatSatang(satang: number): string {
  const sign = satang < 0 ? '-' : '';
  const abs = Math.abs(satang);
  const baht = Math.floor(abs / 100).toLocaleString('en-US');
  const st = abs % 100;
  return st === 0 ? `${sign}${baht}` : `${sign}${baht}.${String(st).padStart(2, '0')}`;
}

/** สตางค์ → บาทแบบตัวเลข (ใช้ส่งให้ AI) */
export function satangToBaht(satang: number): number {
  return Math.round(satang) / 100;
}
