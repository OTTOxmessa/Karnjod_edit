import { existsSync } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import {
  formatBahtNumber,
  formatBkkDate,
  ReportDesign,
  ReportDataset,
  sourceThai,
} from './report-config';

type ResolvedFonts = { regular: string; bold: string };

const CHART_PALETTE = ['#0F766E', '#0284C7', '#D97706', '#DC2626', '#7C3AED', '#DB2777', '#64748B'];

/** หาฟอนต์ภาษาไทยอัตโนมัติ: assets ในโปรเจกต์ -> Windows Fonts -> Linux Fonts -> Helvetica fallback */
function resolveThaiFonts(): ResolvedFonts {
  const candidates: [string, string][] = [
    [
      path.resolve(process.cwd(), 'apps/api/assets/fonts/NotoSansThai-Regular.ttf'),
      path.resolve(process.cwd(), 'apps/api/assets/fonts/NotoSansThai-Bold.ttf'),
    ],
    [
      path.resolve(process.cwd(), 'assets/fonts/NotoSansThai-Regular.ttf'),
      path.resolve(process.cwd(), 'assets/fonts/NotoSansThai-Bold.ttf'),
    ],
    [
      path.resolve(process.cwd(), 'apps/api/assets/fonts/Sarabun-Regular.ttf'),
      path.resolve(process.cwd(), 'apps/api/assets/fonts/Sarabun-Bold.ttf'),
    ],
    ['C:\\Windows\\Fonts\\tahoma.ttf', 'C:\\Windows\\Fonts\\tahomabd.ttf'],
    ['C:\\Windows\\Fonts\\leelawui.ttf', 'C:\\Windows\\Fonts\\leelauib.ttf'],
    [
      '/usr/share/fonts/truetype/noto/NotoSansThai-Regular.ttf',
      '/usr/share/fonts/truetype/noto/NotoSansThai-Bold.ttf',
    ],
    [
      '/usr/share/fonts/truetype/tlwg/Garuda.ttf',
      '/usr/share/fonts/truetype/tlwg/Garuda-Bold.ttf',
    ],
  ];

  for (const [reg, bold] of candidates) {
    if (existsSync(reg)) {
      return { regular: reg, bold: existsSync(bold) ? bold : reg };
    }
  }
  return { regular: 'Helvetica', bold: 'Helvetica-Bold' };
}

function clipText(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** สร้างเอกสาร PDF หน้าแรกเป็น Dashboard + กราฟ Vector และหน้าถัดไปเป็นตารางรายการ (FR-19) */
export function buildPdfBuffer(data: ReportDataset, design: ReportDesign): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const { config, theme, primaryColor } = design;
    const doc = new PDFDocument({
      size: 'A4',
      layout: config.orientation,
      margin: 40,
      bufferPages: true,
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    const fonts = resolveThaiFonts();
    const setRegular = () => doc.font(fonts.regular);
    const setBold = () => doc.font(fonts.bold);

    const margin = 40;
    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const contentW = pageW - margin * 2;

    // ---------- ส่วนหัวเอกสาร (เปลี่ยนสไตล์ตาม theme) ----------
    if (theme === 'vibrant') {
      doc.save();
      doc.rect(0, 0, pageW, 96).fill(primaryColor);
      setBold().fontSize(20).fillColor('#FFFFFF').text(design.title || 'รายงานรายรับ-รายจ่าย', margin, 26, { width: contentW });
      setRegular()
        .fontSize(10)
        .fillColor('#E2E8F0')
        .text(`ผู้ใช้งาน: ${data.userName}   |   ช่วงเวลา: ${data.dateLabel}   |   ${data.totals.txCount} รายการ`, margin, 58, { width: contentW });
      doc.restore();
      doc.y = 112;
    } else if (theme === 'formal') {
      doc.save();
      doc.rect(margin, 32, contentW, 4).fill(primaryColor);
      setBold().fontSize(18).fillColor('#0F172A').text(design.title || 'รายงานรายรับ-รายจ่าย', margin, 44, { width: contentW });
      setRegular()
        .fontSize(10)
        .fillColor('#475569')
        .text(`ผู้ใช้งาน: ${data.userName}   |   ช่วงเวลา: ${data.dateLabel}   |   จำนวน ${data.totals.txCount} รายการ`, margin, 70, { width: contentW });
      doc.moveTo(margin, 92).lineTo(pageW - margin, 92).strokeColor('#CBD5E1').lineWidth(1).stroke();
      doc.restore();
      doc.y = 104;
    } else {
      // minimal
      setBold().fontSize(19).fillColor(primaryColor).text(design.title || 'รายงานรายรับ-รายจ่าย', margin, 36, { width: contentW });
      setRegular()
        .fontSize(10)
        .fillColor('#64748B')
        .text(`${data.userName} · ${data.dateLabel} · ${data.totals.txCount} รายการ`, margin, 64, { width: contentW });
      doc.moveTo(margin, 84).lineTo(pageW - margin, 84).strokeColor('#E2E8F0').lineWidth(1).stroke();
      doc.y = 96;
    }

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > pageH - margin) {
        doc.addPage();
        doc.y = margin;
      }
    };

    // ---------- 1. การ์ด KPI ----------
    if (config.sections.kpi) {
      const gap = 10;
      const boxW = (contentW - gap * 2) / 3;
      const boxH = 58;
      const startY = doc.y;

      const kpis = [
        { label: 'รายรับรวม', value: `+${formatBahtNumber(data.totals.incomeSatang)} บาท`, color: '#15803D', bg: '#F0FDF4' },
        { label: 'รายจ่ายรวม', value: `-${formatBahtNumber(data.totals.expenseSatang)} บาท`, color: '#B91C1C', bg: '#FEF2F2' },
        {
          label: 'ยอดสุทธิ',
          value: `${data.totals.netSatang >= 0 ? '+' : ''}${formatBahtNumber(data.totals.netSatang)} บาท`,
          color: data.totals.netSatang >= 0 ? '#0F766E' : '#B91C1C',
          bg: '#F8FAFC',
        },
      ];

      kpis.forEach((k, idx) => {
        const x = margin + idx * (boxW + gap);
        doc.save();
        doc.roundedRect(x, startY, boxW, boxH, 8).fillAndStroke(k.bg, '#E2E8F0');
        setRegular().fontSize(9).fillColor('#64748B').text(k.label, x + 12, startY + 10, { width: boxW - 24 });
        setBold().fontSize(13).fillColor(k.color).text(k.value, x + 12, startY + 27, { width: boxW - 24 });
        doc.restore();
      });

      doc.y = startY + boxH + 16;
    }

    // ---------- 2. กราฟสัดส่วนรายจ่ายตามหมวดหมู่ (Horizontal Bar Chart) ----------
    if (config.sections.categoryChart) {
      const topCats = data.breakdown.slice(0, 6);
      const blockH = 26 + Math.max(topCats.length, 1) * 24 + 14;
      ensureSpace(blockH);

      setBold().fontSize(12).fillColor('#0F172A').text('สัดส่วนรายจ่ายตามหมวดหมู่', margin, doc.y);
      doc.y += 18;

      if (topCats.length === 0) {
        setRegular().fontSize(10).fillColor('#64748B').text('ไม่มีรายจ่ายในช่วงเวลานี้', margin, doc.y);
        doc.y += 22;
      } else {
        const maxVal = Math.max(...topCats.map((c) => c.totalSatang), 1);
        const labelW = 130;
        const valW = 115;
        const barMaxW = contentW - labelW - valW - 16;

        topCats.forEach((item, idx) => {
          const y = doc.y;
          const color = CHART_PALETTE[idx % CHART_PALETTE.length];
          const fillW = Math.max(4, (item.totalSatang / maxVal) * barMaxW);

          setRegular().fontSize(9.5).fillColor('#1E293B').text(clipText(item.category, 20), margin, y + 1, { width: labelW });
          doc.save();
          doc.roundedRect(margin + labelW + 4, y + 3, barMaxW, 11, 4).fill('#F1F5F9');
          doc.roundedRect(margin + labelW + 4, y + 3, fillW, 11, 4).fill(color);
          doc.restore();
          setBold()
            .fontSize(9)
            .fillColor('#334155')
            .text(`${formatBahtNumber(item.totalSatang)} ฿ (${item.percent}%)`, margin + labelW + barMaxW + 10, y + 1, {
              width: valW,
              align: 'right',
            });
          doc.y = y + 22;
        });
        doc.y += 8;
      }
    }

    // ---------- 3. กราฟรายรับ vs รายจ่ายรายวัน (Vertical Bar Chart) ----------
    if (config.sections.dailyChart && data.daily.length > 0) {
      ensureSpace(155);
      setBold().fontSize(12).fillColor('#0F172A').text('แนวโน้มรายรับ-รายจ่ายรายวัน', margin, doc.y);
      doc.y += 18;

      const chartX = margin + 36;
      const chartY = doc.y;
      const chartW = contentW - 40;
      const chartH = 92;
      const maxDaily = Math.max(
        ...data.daily.map((d) => Math.max(d.incomeSatang, d.expenseSatang)),
        100,
      );

      doc.save();
      doc.moveTo(chartX, chartY + chartH).lineTo(chartX + chartW, chartY + chartH).strokeColor('#CBD5E1').lineWidth(1).stroke();
      doc.moveTo(chartX, chartY).lineTo(chartX + chartW, chartY).strokeColor('#F1F5F9').lineWidth(0.5).stroke();

      setRegular().fontSize(8).fillColor('#64748B').text(formatBahtNumber(maxDaily), margin, chartY - 3, { width: 32, align: 'right' });
      setRegular().fontSize(8).fillColor('#64748B').text('0', margin, chartY + chartH - 6, { width: 32, align: 'right' });

      const slotW = chartW / data.daily.length;
      const barW = Math.max(2, Math.min(8, slotW * 0.36));
      const labelEvery = Math.max(1, Math.ceil(data.daily.length / 10));

      data.daily.forEach((d, idx) => {
        const baseX = chartX + idx * slotW + slotW / 2;
        const incH = (d.incomeSatang / maxDaily) * chartH;
        const expH = (d.expenseSatang / maxDaily) * chartH;
        if (incH > 0) {
          doc.rect(baseX - barW - 0.5, chartY + chartH - incH, barW, incH).fill('#16A34A');
        }
        if (expH > 0) {
          doc.rect(baseX + 0.5, chartY + chartH - expH, barW, expH).fill('#DC2626');
        }
        if (idx % labelEvery === 0) {
          setRegular().fontSize(7.5).fillColor('#64748B').text(d.label, baseX - 12, chartY + chartH + 4, { width: 24, align: 'center' });
        }
      });
      doc.restore();
      doc.y = chartY + chartH + 24;
    }

    // ---------- 4. สรุปงบประมาณ ----------
    if (config.sections.budgetSummary && data.budgets.length > 0) {
      ensureSpace(32 + data.budgets.length * 24);
      setBold().fontSize(12).fillColor('#0F172A').text('สถานะงบประมาณรายหมวด', margin, doc.y);
      doc.y += 18;

      for (const b of data.budgets.slice(0, 6)) {
        const y = doc.y;
        const barColor = b.status === 'OVER' ? '#DC2626' : b.status === 'WARNING' ? '#D97706' : primaryColor;
        const pctWidth = Math.min(b.percent, 100) / 100;

        setRegular()
          .fontSize(9.5)
          .fillColor('#1E293B')
          .text(`${b.categoryName} (${b.month})`, margin, y, { width: 170 });
        setRegular()
          .fontSize(9)
          .fillColor('#475569')
          .text(`${formatBahtNumber(b.spentSatang)} / ${formatBahtNumber(b.limitSatang)} ฿ (${b.percent}%)`, margin + 175, y, {
            width: contentW - 175,
            align: 'right',
          });

        doc.save();
        doc.roundedRect(margin, y + 14, contentW, 6, 3).fill('#E2E8F0');
        if (pctWidth > 0) {
          doc.roundedRect(margin, y + 14, Math.max(4, contentW * pctWidth), 6, 3).fill(barColor);
        }
        doc.restore();
        doc.y = y + 26;
      }
      doc.y += 6;
    }

    // ---------- 5. คำแนะนำ AI ----------
    if (config.sections.aiTip && data.aiTip) {
      ensureSpace(64);
      const y = doc.y;
      doc.save();
      doc.roundedRect(margin, y, contentW, 54, 8).fillAndStroke('#F0FDFA', '#99F6E4');
      setBold().fontSize(10).fillColor(primaryColor).text('ข้อเสนอแนะจากผู้ช่วย AI', margin + 12, y + 8);
      setRegular().fontSize(9).fillColor('#1E293B').text(clipText(data.aiTip, 260), margin + 12, y + 23, { width: contentW - 24 });
      doc.restore();
      doc.y = y + 66;
    }

    // ---------- 6. ตารางรายการ (หน้าใหม่ถ้าพื้นที่เหลือไม่พอ) ----------
    if (config.sections.transactionsTable) {
      if (doc.y > pageH - 160) {
        doc.addPage();
        doc.y = margin;
      } else {
        doc.y += 8;
      }

      setBold().fontSize(12).fillColor('#0F172A').text('รายละเอียดรายการทั้งหมด', margin, doc.y);
      doc.y += 18;

      type ColDef = {
        key: keyof ReportDesign['config']['columns'];
        header: string;
        weight: number;
        align?: 'left' | 'right' | 'center';
      };

      const allCols: ColDef[] = [
        { key: 'date', header: 'วันที่', weight: 1.2 },
        { key: 'note', header: 'รายการ', weight: 2.6 },
        { key: 'category', header: 'หมวดหมู่', weight: 1.6 },
        { key: 'type', header: 'ประเภท', weight: 0.9, align: 'center' },
        { key: 'amount', header: 'จำนวนเงิน (฿)', weight: 1.4, align: 'right' },
        { key: 'source', header: 'ช่องทาง', weight: 0.9, align: 'center' },
      ];
      const activeCols = allCols.filter((c) => config.columns[c.key]);
      const cols = activeCols.length > 0 ? activeCols : allCols.slice(0, 5);
      const totalWeight = cols.reduce((s, c) => s + c.weight, 0);
      const colWidths = cols.map((c) => (c.weight / totalWeight) * contentW);

      const drawTableHeader = () => {
        const y = doc.y;
        doc.save();
        doc.rect(margin, y, contentW, 22).fill(primaryColor);
        let x = margin;
        cols.forEach((col, i) => {
          setBold()
            .fontSize(9)
            .fillColor('#FFFFFF')
            .text(col.header, x + 5, y + 6, { width: colWidths[i] - 10, align: col.align ?? 'left' });
          x += colWidths[i];
        });
        doc.restore();
        doc.y = y + 22;
      };

      drawTableHeader();

      if (data.transactions.length === 0) {
        setRegular().fontSize(9.5).fillColor('#64748B').text('ไม่มีรายการในช่วงเวลาที่เลือก', margin, doc.y + 10);
      } else {
        data.transactions.forEach((tx, rowIndex) => {
          if (doc.y + 22 > pageH - margin) {
            doc.addPage();
            doc.y = margin;
            drawTableHeader();
          }
          const y = doc.y;
          if (rowIndex % 2 === 1) {
            doc.save();
            doc.rect(margin, y, contentW, 20).fill('#F8FAFC');
            doc.restore();
          }

          let x = margin;
          cols.forEach((col, i) => {
            let text = '';
            let color = '#1E293B';
            switch (col.key) {
              case 'date':
                text = formatBkkDate(tx.occurredAt);
                break;
              case 'note':
                text = clipText(tx.note, 34);
                break;
              case 'category':
                text = clipText(tx.categoryName, 20);
                break;
              case 'type':
                text = tx.type === 'INCOME' ? 'รายรับ' : 'รายจ่าย';
                color = tx.type === 'INCOME' ? '#15803D' : '#B91C1C';
                break;
              case 'amount':
                text = `${tx.type === 'INCOME' ? '+' : '-'}${formatBahtNumber(tx.amountSatang)}`;
                color = tx.type === 'INCOME' ? '#15803D' : '#B91C1C';
                break;
              case 'source':
                text = sourceThai(tx.source);
                color = '#64748B';
                break;
            }
            (col.key === 'amount' ? setBold() : setRegular())
              .fontSize(8.8)
              .fillColor(color)
              .text(text, x + 5, y + 5, { width: colWidths[i] - 10, align: col.align ?? 'left' });
            x += colWidths[i];
          });

          doc.moveTo(margin, y + 20).lineTo(pageW - margin, y + 20).strokeColor('#F1F5F9').lineWidth(0.5).stroke();
          doc.y = y + 20;
        });
      }
    }

    // เลขหน้ามุมขวาล่างทุกหน้า (ปิด bottom margin ชั่วคราว + lineBreak: false เพื่อไม่ให้ PDFKit ดีดขึ้นหน้าเปล่า)
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      setRegular()
        .fontSize(8)
        .fillColor('#94A3B8')
        .text(`สร้างโดย Karnjod · หน้า ${i + 1} / ${range.count}`, margin, pageH - 26, {
          width: contentW,
          align: 'right',
          lineBreak: false,
        });
      doc.page.margins.bottom = prevBottom;
    }

    doc.end();
  });
}