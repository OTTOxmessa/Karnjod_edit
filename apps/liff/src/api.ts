export type TxType = 'INCOME' | 'EXPENSE';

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
};