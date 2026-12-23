import ExcelJS from 'exceljs';
import {
  formatIsoDateBkk,
  ReportDesign,
  ReportDataset,
  sourceThai,
} from './report-config';

function hexToArgb(hex: string): string {
  return `FF${hex.replace('#', '').toUpperCase()}`;
}

/** สร้างไฟล์ Excel (.xlsx) แยกชีต Dashboard + Transactions (FR-20) */
export async function buildExcelBuffer(data: ReportDataset, design: ReportDesign): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Karnjod';
  wb.created = new Date();

  const primaryArgb = hexToArgb(design.primaryColor);
  const { config } = design;

  // ---------- ชีตที่ 1: Dashboard ----------
  const dash = wb.addWorksheet('Dashboard', { views: [{ showGridLines: true }] });
  dash.columns = [
    { width: 26 },
    { width: 20 },
    { width: 16 },
    { width: 18 },
  ];

  // หัวเอกสาร
  dash.mergeCells('A1:D1');
  const titleCell = dash.getCell('A1');
  titleCell.value = design.title || 'รายงานรายรับ-รายจ่าย Karnjod';
  titleCell.font = { name: 'Tahoma', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryArgb } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  dash.getRow(1).height = 30;

  dash.mergeCells('A2:D2');
  const metaCell = dash.getCell('A2');
  metaCell.value = `ผู้ใช้งาน: ${data.userName}   |   ช่วงเวลา: ${data.dateLabel}   |   จำนวนรายการ: ${data.totals.txCount} รายการ`;
  metaCell.font = { name: 'Tahoma', size: 10, color: { argb: 'FF475569' } };
  dash.getRow(2).height = 20;

  let rowIdx = 4;

  if (config.sections.kpi) {
    const kpiHeader = dash.getRow(rowIdx++);
    kpiHeader.values = ['สรุปภาพรวม (KPI)', 'จำนวนเงิน (บาท)', '', ''];
    kpiHeader.font = { name: 'Tahoma', size: 11, bold: true, color: { argb: primaryArgb } };

    const kpiRows: [string, number, string][] = [
      ['รายรับรวม', data.totals.incomeSatang / 100, 'FF15803D'],
      ['รายจ่ายรวม', data.totals.expenseSatang / 100, 'FFB91C1C'],
      ['ยอดสุทธิ (คงเหลือ)', data.totals.netSatang / 100, data.totals.netSatang >= 0 ? 'FF15803D' : 'FFB91C1C'],
    ];

    for (const [label, val, color] of kpiRows) {
      const r = dash.getRow(rowIdx++);
      r.getCell(1).value = label;
      r.getCell(1).font = { name: 'Tahoma', size: 10 };
      r.getCell(2).value = val;
      r.getCell(2).numFmt = '#,##0.00';
      r.getCell(2).font = { name: 'Tahoma', size: 11, bold: true, color: { argb: color } };
    }
    rowIdx += 1;
  }

  if (config.sections.categoryChart && data.breakdown.length > 0) {
    const h = dash.getRow(rowIdx++);
    h.values = ['สัดส่วนรายจ่ายตามหมวดหมู่', 'ยอดรวม (บาท)', 'จำนวนรายการ', 'สัดส่วน (%)'];
    h.eachCell((cell) => {
      cell.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryArgb } };
    });

    for (const b of data.breakdown) {
      const r = dash.getRow(rowIdx++);
      r.getCell(1).value = b.category;
      r.getCell(2).value = b.totalSatang / 100;
      r.getCell(2).numFmt = '#,##0.00';
      r.getCell(3).value = b.count;
      r.getCell(4).value = b.percent / 100;
      r.getCell(4).numFmt = '0.0%';
      r.font = { name: 'Tahoma', size: 10 };
    }
    rowIdx += 1;
  }

  if (config.sections.budgetSummary && data.budgets.length > 0) {
    const h = dash.getRow(rowIdx++);
    h.values = ['งบประมาณรายหมวด', 'ใช้ไป (บาท)', 'วงเงิน (บาท)', 'ใช้ไป (%)'];
    h.eachCell((cell) => {
      cell.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryArgb } };
    });

    for (const b of data.budgets) {
      const r = dash.getRow(rowIdx++);
      r.getCell(1).value = `${b.categoryName} (${b.month})`;
      r.getCell(2).value = b.spentSatang / 100;
      r.getCell(2).numFmt = '#,##0.00';
      r.getCell(3).value = b.limitSatang / 100;
      r.getCell(3).numFmt = '#,##0.00';
      r.getCell(4).value = b.percent / 100;
      r.getCell(4).numFmt = '0%';
      r.font = {
        name: 'Tahoma',
        size: 10,
        color: { argb: b.status === 'OVER' ? 'FFB91C1C' : b.status === 'WARNING' ? 'FFB45309' : 'FF0F172A' },
      };
    }
    rowIdx += 1;
  }

  if (config.sections.aiTip && data.aiTip) {
    const h = dash.getRow(rowIdx++);
    h.getCell(1).value = 'ข้อเสนอแนะจากผู้ช่วย AI';
    h.getCell(1).font = { name: 'Tahoma', size: 11, bold: true, color: { argb: primaryArgb } };

    dash.mergeCells(`A${rowIdx}:D${rowIdx}`);
    const tipCell = dash.getCell(`A${rowIdx}`);
    tipCell.value = data.aiTip;
    tipCell.font = { name: 'Tahoma', size: 10 };
    tipCell.alignment = { wrapText: true, vertical: 'top' };
    dash.getRow(rowIdx).height = 48;
  }

  // ---------- ชีตที่ 2: Transactions ----------
  const txSheet = wb.addWorksheet('Transactions', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const colSpecs: { key: keyof ReportDesign['config']['columns']; header: string; width: number }[] = [
    { key: 'date', header: 'วันที่', width: 14 },
    { key: 'note', header: 'รายการ', width: 32 },
    { key: 'category', header: 'หมวดหมู่', width: 20 },
    { key: 'type', header: 'ประเภท', width: 12 },
    { key: 'amount', header: 'จำนวนเงิน (บาท)', width: 18 },
    { key: 'source', header: 'ช่องทาง', width: 12 },
  ];
  const activeCols = colSpecs.filter((c) => config.columns[c.key]);
  const chosenCols = activeCols.length > 0 ? activeCols : colSpecs.slice(0, 5);

  txSheet.columns = chosenCols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  const txHeader = txSheet.getRow(1);
  txHeader.height = 24;
  txHeader.eachCell((cell) => {
    cell.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryArgb } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  for (const tx of data.transactions) {
    const signedAmount = (tx.type === 'INCOME' ? 1 : -1) * (tx.amountSatang / 100);
    const rowData: Record<string, string | number> = {
      date: formatIsoDateBkk(tx.occurredAt),
      note: tx.note,
      category: tx.categoryName,
      type: tx.type === 'INCOME' ? 'รายรับ' : 'รายจ่าย',
      amount: signedAmount,
      source: sourceThai(tx.source),
    };
    const r = txSheet.addRow(rowData);
    r.font = { name: 'Tahoma', size: 10 };
    const amountColIdx = chosenCols.findIndex((c) => c.key === 'amount');
    if (amountColIdx >= 0) {
      const c = r.getCell(amountColIdx + 1);
      c.numFmt = '#,##0.00';
      c.font = {
        name: 'Tahoma',
        size: 10,
        bold: true,
        color: { argb: tx.type === 'INCOME' ? 'FF15803D' : 'FFB91C1C' },
      };
    }
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}