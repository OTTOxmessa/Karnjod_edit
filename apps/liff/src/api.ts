export type TxType = 'INCOME' | 'EXPENSE';
export type ReportTheme = 'minimal' | 'formal' | 'vibrant';
export type ReportFormat = 'PDF' | 'XLSX' | 'CSV';

export type PrivacyStatusResponse = {
  displayName: string | null;
  consentAcceptedAt: string | null;
  consentVersion: string | null;
  currentPolicyVersion: string;
  needsConsent: boolean;
  counts: {
    transactions: number;
    slips: number;
    budgets: number;
    reports: number;
    templates: number;
  };
};


export type ReportConfig = {
  orientation: 'portrait' | 'landscape';
  sections: {
    kpi: boolean;
    categoryChart: boolean;
    dailyChart: boolean;
    budgetSummary: boolean;
    aiTip: boolean;
    transactionsTable: boolean;
  };
  columns: {
    date: boolean;
    note: boolean;
    category: boolean;
    type: boolean;
    amount: boolean;
    source: boolean;
  };
};

export type ReportTemplateItem = {
  id: string;
  name: string;
  theme: ReportTheme;
  primaryColor: string;
  config: ReportConfig;
  updatedAt: string;
};

export type ReportPreviewResponse = {
  userName: string;
  dateLabel: string;
  totals: { incomeSatang: number; expenseSatang: number; netSatang: number; txCount: number };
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
  aiTip: string | null;
  sampleTransactions: TxItem[];
};

export type GeneratedReportItem = {
  id: string;
  format: ReportFormat;
  status: 'PENDING' | 'READY' | 'FAILED';
  title: string;
  dateFrom: string;
  dateTo: string;
  createdAt: string;
  downloadUrl: string | null;
};

export type CategoryItem = {
  id: string;
  name: string;
  type: TxType;
  isCustom: boolean;
};

export type TxItem = {
  id: string;
  type: TxType;
  note: string;
  amountSatang: number;
  occurredAt: string;
  source: 'TEXT' | 'SLIP' | 'LIFF';
  categoryId: string | null;
  categoryName: string;
};

export type BudgetItem = {
  id: string;
  categoryId: string;
  categoryName: string;
  month: string;
  limitSatang: number;
  spentSatang: number;
  percent: number;
  status: 'OK' | 'WARNING' | 'OVER';
};

export type DashboardResponse = {
  month: string;
  totals: {
    incomeSatang: number;
    expenseSatang: number;
    netSatang: number;
    txCount: number;
  };
  breakdown: { category: string; totalSatang: number; count: number }[];
  daily: { day: number; incomeSatang: number; expenseSatang: number }[];
  budgets: BudgetItem[];
};

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

async function apiFetch<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'ngrok-skip-browser-warning': 'true',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `เกิดข้อผิดพลาด (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  dashboard: (token: string, month: string) =>
    apiFetch<DashboardResponse>(`/api/dashboard?month=${encodeURIComponent(month)}`, token),

  categories: (token: string) => apiFetch<CategoryItem[]>('/api/categories', token),

  transactions: (
    token: string,
    params: { month: string; type?: TxType | ''; category?: string; q?: string },
  ) => {
    const sp = new URLSearchParams({ month: params.month });
    if (params.type) sp.set('type', params.type);
    if (params.category) sp.set('category', params.category);
    if (params.q?.trim()) sp.set('q', params.q.trim());
    return apiFetch<{ month: string; items: TxItem[] }>(`/api/transactions?${sp}`, token);
  },

  createTx: (
    token: string,
    body: { type: TxType; note: string; amountSatang: number; categoryId?: string | null; occurredAt?: string },
  ) => apiFetch<TxItem>('/api/transactions', token, { method: 'POST', body: JSON.stringify(body) }),

  updateTx: (
    token: string,
    id: string,
    body: { type?: TxType; note?: string; amountSatang?: number; categoryId?: string | null; occurredAt?: string },
  ) => apiFetch<TxItem>(`/api/transactions/${id}`, token, { method: 'PATCH', body: JSON.stringify(body) }),

  deleteTx: (token: string, id: string) =>
    apiFetch<{ ok: boolean }>(`/api/transactions/${id}`, token, { method: 'DELETE' }),

  upsertBudget: (token: string, body: { categoryId: string; month: string; limitSatang: number }) =>
    apiFetch('/api/budgets', token, { method: 'PUT', body: JSON.stringify(body) }),

  deleteBudget: (token: string, id: string) =>
    apiFetch<{ ok: boolean }>(`/api/budgets/${id}`, token, { method: 'DELETE' }),
  reportTemplates: (token: string) =>
    apiFetch<ReportTemplateItem[]>('/api/reports/templates', token),

  createReportTemplate: (
    token: string,
    body: { name: string; theme: ReportTheme; primaryColor: string; config: ReportConfig },
  ) => apiFetch<ReportTemplateItem>('/api/reports/templates', token, { method: 'POST', body: JSON.stringify(body) }),

  deleteReportTemplate: (token: string, id: string) =>
    apiFetch<{ ok: boolean }>(`/api/reports/templates/${id}`, token, { method: 'DELETE' }),

  previewReport: (
    token: string,
    body: { dateFrom: string; dateTo: string; type?: TxType | ''; includeAiTip?: boolean },
  ) => apiFetch<ReportPreviewResponse>('/api/reports/preview', token, { method: 'POST', body: JSON.stringify(body) }),

  generateReport: (
    token: string,
    body: {
      format: ReportFormat;
      dateFrom: string;
      dateTo: string;
      type?: TxType | '';
      title: string;
      theme: ReportTheme;
      primaryColor: string;
      config: ReportConfig;
    },
  ) =>
    apiFetch<{ id: string; format: ReportFormat; downloadUrl: string }>('/api/reports/generate', token, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  generatedReports: (token: string) =>
    apiFetch<GeneratedReportItem[]>('/api/reports', token),

  deleteGeneratedReport: (token: string, id: string) =>
    apiFetch<{ ok: boolean }>(`/api/reports/${id}`, token, { method: 'DELETE' }),

  privacyStatus: (token: string) =>
    apiFetch<PrivacyStatusResponse>('/api/privacy/me', token),

  acceptConsent: (token: string) =>
    apiFetch<{ ok: boolean; consentAcceptedAt: string | null; consentVersion: string | null }>(
      '/api/privacy/consent',
      token,
      { method: 'POST' },
    ),

  deleteAccount: (token: string, confirmText: string) =>
    apiFetch<{ ok: boolean; mode: 'deleted' | 'anonymized'; deletedFiles: number }>(
      '/api/privacy/account',
      token,
      { method: 'DELETE', body: JSON.stringify({ confirmText }) },
    ),
  
};

