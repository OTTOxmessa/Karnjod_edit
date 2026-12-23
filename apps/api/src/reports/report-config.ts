import { z } from 'zod';

export const REPORT_THEMES = ['minimal', 'formal', 'vibrant'] as const;
export type ReportTheme = (typeof REPORT_THEMES)[number];

const DEFAULT_SECTIONS = {
  kpi: true,
  categoryChart: true,
  dailyChart: true,
  budgetSummary: true,
  aiTip: false,
  transactionsTable: true,
};

const DEFAULT_COLUMNS = {
  date: true,
  note: true,
  category: true,
  type: true,
  amount: true,
  source: false,
};

export const reportConfigSchema = z.object({
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  sections: z
    .object({
      kpi: z.boolean().default(true),
      categoryChart: z.boolean().default(true),
      dailyChart: z.boolean().default(true),
      budgetSummary: z.boolean().default(true),
      aiTip: z.boolean().default(false),
      transactionsTable: z.boolean().default(true),
    })
    .default(DEFAULT_SECTIONS),
  columns: z
    .object({
      date: z.boolean().default(true),
      note: z.boolean().default(true),
      category: z.boolean().default(true),
      type: z.boolean().default(true),
      amount: z.boolean().default(true),
      source: z.boolean().default(false),
    })
    .default(DEFAULT_COLUMNS),
});


export type ReportConfig = z.infer<typeof reportConfigSchema>;

export type ReportDesign = {
  title: string;
  theme: ReportTheme;
  primaryColor: string;
  config: ReportConfig;
};

export type ReportTxRow = {
  id: string;
  occurredAt: Date;
  note: string;
  categoryName: string;
  type: 'INCOME' | 'EXPENSE';
  amountSatang: number;
  source: 'TEXT' | 'SLIP' | 'LIFF';
};

export type ReportDataset = {
  userName: string;
  dateFrom: Date;
  dateTo: Date;
  dateLabel: string;
  totals: {
    incomeSatang: number;
    expenseSatang: number;
    netSatang: number;
    txCount: number;
  };
  breakdown: { category: string; totalSatang: number; count: number; percent: number }[];
  daily: { label: string; incomeSatang: number; expenseSatang: number }[];
  budgets: {
    categoryName: string;
    month: string;
    limitSatang: number;
    spentSatang: number;
    percent: number;
    status: 'OK' | 'WARNING' | 'OVER';
  }[];
  transactions: ReportTxRow[];
  aiTip: string | null;
};

export const DEFAULT_REPORT_CONFIG: ReportConfig = reportConfigSchema.parse({});

export function sanitizeHexColor(color?: string): string {
  if (color && /^#[0-9A-Fa-f]{6}$/.test(color.trim())) {
    return color.trim().toUpperCase();
  }
  return '#0F766E';
}

export function sanitizeTheme(theme?: string): ReportTheme {
  return REPORT_THEMES.includes(theme as ReportTheme) ? (theme as ReportTheme) : 'minimal';
}

export function parseReportConfig(raw: unknown): ReportConfig {
  const parsed = reportConfigSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : DEFAULT_REPORT_CONFIG;
}

export function formatBahtNumber(satang: number): string {
  const baht = satang / 100;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: satang % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(baht);
}

export function formatBkkDate(d: Date): string {
  return new Intl.DateTimeFormat('th-TH', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    timeZone: 'Asia/Bangkok',
  }).format(d);
}

export function formatIsoDateBkk(d: Date): string {
  const bkk = new Date(d.getTime() + 7 * 3600_000);
  return bkk.toISOString().slice(0, 10);
}

export function sourceThai(source: ReportTxRow['source']): string {
  if (source === 'SLIP') return 'สลิป';
  if (source === 'LIFF') return 'LIFF';
  return 'แชท';
}