import { CategoryTotal } from '../finance/transaction.service';
import { formatSatang } from '../finance/money';

/** ข้อความสรุปเดือน (FR-08) — ตัวเลขทั้งหมดมาจากโค้ด AI เขียนแค่คำแนะนำต่อท้าย */
export function summaryText(
  monthLabel: string,
  totals: { incomeSatang: number; expenseSatang: number },
  expenseByCategory: CategoryTotal[],
  topN = 5,
): string {
  const balance = totals.incomeSatang - totals.expenseSatang;
  const lines = [
    `สรุปเดือน${monthLabel}`,
    `รายรับ ${formatSatang(totals.incomeSatang)} บาท`,
    `รายจ่าย ${formatSatang(totals.expenseSatang)} บาท`,
    `คงเหลือ ${formatSatang(balance)} บาท`,
  ];
  if (expenseByCategory.length > 0) {
    lines.push('', 'รายจ่ายตามหมวด');
    for (const c of expenseByCategory.slice(0, topN)) {
      lines.push(`• ${c.category} ${formatSatang(c.totalSatang)} บาท (${c.count} รายการ)`);
    }
    const rest = expenseByCategory.slice(topN);
    if (rest.length > 0) {
      const sum = rest.reduce((s, c) => s + c.totalSatang, 0);
      lines.push(`• หมวดอื่นอีก ${rest.length} หมวด ${formatSatang(sum)} บาท`);
    }
  }
  return lines.join('\n');
}

/** ชื่อเดือนภาษาไทยแบบ พ.ศ. เช่น "พฤศจิกายน 2569" */
export function thaiMonthLabel(now = new Date()): string {
  return new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(now);
}
