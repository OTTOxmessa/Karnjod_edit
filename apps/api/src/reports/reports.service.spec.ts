import { ConfigService } from '@nestjs/config';
import { DEFAULT_REPORT_CONFIG, ReportDataset, ReportDesign } from './report-config';
import { buildCsvBuffer } from './report-csv';
import { buildExcelBuffer } from './report-excel';
import { buildPdfBuffer } from './report-pdf';
import { ReportsService } from './reports.service';

const sampleDataset: ReportDataset = {
  userName: 'Otto',
  dateFrom: new Date('2026-12-01T00:00:00+07:00'),
  dateTo: new Date('2027-01-01T00:00:00+07:00'),
  dateLabel: '1 ธ.ค. 69 – 31 ธ.ค. 69',
  totals: { incomeSatang: 3000000, expenseSatang: 450000, netSatang: 2550000, txCount: 2 },
  breakdown: [{ category: 'อาหารและเครื่องดื่ม', totalSatang: 450000, count: 1, percent: 100 }],
  daily: [{ label: '01', incomeSatang: 3000000, expenseSatang: 450000 }],
  budgets: [
    {
      categoryName: 'อาหารและเครื่องดื่ม',
      month: '2026-12',
      limitSatang: 500000,
      spentSatang: 450000,
      percent: 90,
      status: 'WARNING',
    },
  ],
  transactions: [
    {
      id: 'tx1',
      occurredAt: new Date('2026-12-01T05:00:00.000Z'),
      note: 'กาแฟ, ขนม "ร้านประจำ"',
      categoryName: 'อาหารและเครื่องดื่ม',
      type: 'EXPENSE',
      amountSatang: 450000,
      source: 'TEXT',
    },
    {
      id: 'tx2',
      occurredAt: new Date('2026-12-01T03:00:00.000Z'),
      note: 'เงินเดือน',
      categoryName: 'เงินเดือน',
      type: 'INCOME',
      amountSatang: 3000000,
      source: 'LIFF',
    },
  ],
  aiTip: 'คุมค่าอาหารได้ดี เหลืออีก 10% ของงบเดือนนี้',
};

const sampleDesign: ReportDesign = {
  title: 'รายงานประจำเดือนธันวาคม',
  theme: 'vibrant',
  primaryColor: '#0F766E',
  config: {
    ...DEFAULT_REPORT_CONFIG,
    sections: { ...DEFAULT_REPORT_CONFIG.sections, aiTip: true },
  },
};

describe('Report Builders & Signed Token', () => {
  it('builds UTF-8 BOM CSV with proper escaping', () => {
    const buf = buildCsvBuffer(sampleDataset, DEFAULT_REPORT_CONFIG);
    const text = buf.toString('utf8');
    expect(text.startsWith('\uFEFFวันที่,รายการ')).toBe(true);
    expect(text).toContain('"กาแฟ, ขนม ""ร้านประจำ"""');
    expect(text).toContain('-4500.00');
  });

  it('builds a valid XLSX workbook buffer', async () => {
    const buf = await buildExcelBuffer(sampleDataset, sampleDesign);
    expect(buf.byteLength).toBeGreaterThan(2000);
    // ไฟล์ .xlsx เป็น ZIP container ขึ้นต้นด้วย PK (0x50 0x4B)
    expect(buf.subarray(0, 2).toString('utf8')).toBe('PK');
  });

  it('builds a valid PDF buffer with dashboard and table', async () => {
    const buf = await buildPdfBuffer(sampleDataset, sampleDesign);
    expect(buf.byteLength).toBeGreaterThan(1500);
    expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('signs and verifies short-lived download tokens', () => {
    const config = { get: jest.fn(() => 'test-secret') } as unknown as ConfigService;
    const service = new ReportsService({} as never, config, {} as never);
    const now = 1_700_000_000_000;
    const token = service.createDownloadToken('rep_1', now);

    expect(service.verifyDownloadToken('rep_1', token, now + 60_000)).toBe(true);
    expect(service.verifyDownloadToken('rep_2', token, now + 60_000)).toBe(false);
    expect(service.verifyDownloadToken('rep_1', token, now + 20 * 60_000)).toBe(false);
  });
});