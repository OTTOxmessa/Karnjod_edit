import { formatIsoDateBkk, ReportConfig, ReportDataset, sourceThai } from './report-config';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** สร้างไฟล์ CSV พร้อม UTF-8 BOM เพื่อให้ Excel บน Windows เปิดภาษาไทยไม่เพี้ยน (FR-16) */
export function buildCsvBuffer(data: ReportDataset, config: ReportConfig): Buffer {
  const cols: { key: keyof ReportConfig['columns']; header: string }[] = [
    { key: 'date', header: 'วันที่' },
    { key: 'note', header: 'รายการ' },
    { key: 'category', header: 'หมวดหมู่' },
    { key: 'type', header: 'ประเภท' },
    { key: 'amount', header: 'จำนวนเงิน (บาท)' },
    { key: 'source', header: 'ช่องทาง' },
  ];

  const activeCols = cols.filter((c) => config.columns[c.key]);
  const chosen = activeCols.length > 0 ? activeCols : cols.slice(0, 5);

  const lines: string[] = [];
  lines.push(chosen.map((c) => escapeCsvCell(c.header)).join(','));

  for (const tx of data.transactions) {
    const row = chosen.map((c) => {
      switch (c.key) {
        case 'date':
          return escapeCsvCell(formatIsoDateBkk(tx.occurredAt));
        case 'note':
          return escapeCsvCell(tx.note);
        case 'category':
          return escapeCsvCell(tx.categoryName);
        case 'type':
          return escapeCsvCell(tx.type === 'INCOME' ? 'รายรับ' : 'รายจ่าย');
        case 'amount': {
          const signed = (tx.type === 'INCOME' ? 1 : -1) * (tx.amountSatang / 100);
          return escapeCsvCell(signed.toFixed(2));
        }
        case 'source':
          return escapeCsvCell(sourceThai(tx.source));
      }
    });
    lines.push(row.join(','));
  }

  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}