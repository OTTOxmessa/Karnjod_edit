import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { initLiff, LiffSession } from './liff';
import ReportDesigner from './ReportDesigner';
import {
  api,
  CategoryItem,
  DashboardResponse,
  PrivacyStatusResponse,
  TxItem,
  TxType,
} from './api';
import PrivacyModal from './PrivacyModal';


type Tab = 'dashboard' | 'transactions' | 'budgets' | 'reports';


const PIE_COLORS = ['#0f766e', '#0284c7', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#64748b'];

function currentBkkMonth(): string {
  const d = new Date(Date.now() + 7 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatThaiMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('th-TH', { month: 'short', year: 'numeric' }).format(
    new Date(Date.UTC(y, m - 1, 15)),
  );
}

function formatBaht(satang: number): string {
  const baht = satang / 100;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: satang % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(baht);
}

function toInputDateBkk(iso?: string): string {
  const d = new Date((iso ? new Date(iso).getTime() : Date.now()) + 7 * 3600_000);
  return d.toISOString().slice(0, 10);
}

function sourceLabel(s: TxItem['source']): string {
  if (s === 'SLIP') return 'สลิป';
  if (s === 'LIFF') return 'LIFF';
  return 'แชท';
}

export default function App() {
  const [session, setSession] = useState<LiffSession | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>(() => {
  const t = new URLSearchParams(window.location.search).get('tab');
  return t === 'transactions' || t === 'budgets' || t === 'reports' ? t : 'dashboard';
  });
  const [month, setMonth] = useState<string>(currentBkkMonth);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [txs, setTxs] = useState<TxItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // ตัวกรองหน้ารายการ
  const [filterType, setFilterType] = useState<TxType | ''>('');
  const [filterCat, setFilterCat] = useState('');
  const [searchQ, setSearchQ] = useState('');

  // Modal เพิ่ม / แก้ไขรายการ
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TxItem | null>(null);
  const [formType, setFormType] = useState<TxType>('EXPENSE');
  const [formNote, setFormNote] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formDate, setFormDate] = useState(toInputDateBkk());
  const [saving, setSaving] = useState(false);

  // ฟอร์มงบประมาณ
  const [budgetCatId, setBudgetCatId] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');

  // สถานะ PDPA / ความยินยอม / ลบบัญชี
  const [privacy, setPrivacy] = useState<PrivacyStatusResponse | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(false);

  useEffect(() => {
    initLiff()
      .then((s) => s && setSession(s))
      .catch((e: Error) => setInitError(e.message));
  }, []);

  const loadData = useCallback(async () => {
    if (!session || accountDeleted) return;
    setLoading(true);
    setBannerError(null);
    try {
      const [dash, txRes, cats, priv] = await Promise.all([
        api.dashboard(session.idToken, month),
        api.transactions(session.idToken, {
          month,
          type: filterType,
          category: filterCat,
          q: searchQ,
        }),
        api.categories(session.idToken),
        api.privacyStatus(session.idToken),
      ]);
      setDashboard(dash);
      setTxs(txRes.items);
      setCategories(cats);
      setPrivacy(priv);
    } catch (e) {
      setBannerError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [session, accountDeleted, month, filterType, filterCat, searchQ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'EXPENSE'),
    [categories],
  );
  const formCategories = useMemo(
    () => categories.filter((c) => c.type === formType),
    [categories, formType],
  );

  function openAddModal() {
    setEditingTx(null);
    setFormType('EXPENSE');
    setFormNote('');
    setFormAmount('');
    setFormCategoryId(expenseCategories[0]?.id ?? '');
    setFormDate(toInputDateBkk());
    setModalOpen(true);
  }

  function openEditModal(tx: TxItem) {
    setEditingTx(tx);
    setFormType(tx.type);
    setFormNote(tx.note);
    setFormAmount(String(tx.amountSatang / 100));
    setFormCategoryId(tx.categoryId ?? '');
    setFormDate(toInputDateBkk(tx.occurredAt));
    setModalOpen(true);
  }

  async function handleSaveTx(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    const satang = Math.round(Number(formAmount) * 100);
    if (!formNote.trim() || !Number.isFinite(satang) || satang <= 0) {
      setBannerError('กรุณากรอกรายละเอียดและจำนวนเงินให้ถูกต้อง');
      return;
    }

    setSaving(true);
    try {
      const occurredAt = `${formDate}T12:00:00+07:00`;
      if (editingTx) {
        await api.updateTx(session.idToken, editingTx.id, {
          type: formType,
          note: formNote.trim(),
          amountSatang: satang,
          categoryId: formCategoryId || null,
          occurredAt,
        });
      } else {
        await api.createTx(session.idToken, {
          type: formType,
          note: formNote.trim(),
          amountSatang: satang,
          categoryId: formCategoryId || null,
          occurredAt,
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTx() {
    if (!session || !editingTx) return;
    if (!window.confirm(`ลบรายการ "${editingTx.note}" ใช่ไหม?`)) return;
    setSaving(true);
    try {
      await api.deleteTx(session.idToken, editingTx.id);
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'ลบรายการไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBudget(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    const catId = budgetCatId || expenseCategories[0]?.id;
    const satang = Math.round(Number(budgetAmount) * 100);
    if (!catId || !Number.isFinite(satang) || satang <= 0) return;

    setSaving(true);
    try {
      await api.upsertBudget(session.idToken, { categoryId: catId, month, limitSatang: satang });
      setBudgetAmount('');
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'ตั้งงบไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBudget(id: string) {
    if (!session) return;
    await api.deleteBudget(session.idToken, id);
    await loadData();
  }

  if (initError) {
    return (
      <div className="center-state">
        <strong>เปิด Karnjod LIFF ไม่สำเร็จ</strong>
        <span>{initError}</span>
      </div>
    );
  }
  if (!session) {
    return (
      <div className="center-state">
        <strong>Karnjod</strong>
        <span>กำลังเชื่อมต่อบัญชี LINE…</span>
      </div>
    );
  }

  if (accountDeleted) {
    return (
      <div className="center-state">
        <strong>ลบข้อมูลบัญชีเรียบร้อยแล้ว</strong>
        <span>คุณสามารถปิดหน้าต่างนี้ได้ทันที</span>
      </div>
    );
  }

  const alertBudgets = dashboard?.budgets.filter((b) => b.status !== 'OK') ?? [];

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1 className="user-title">Karnjod</h1>
          <p className="user-sub">สวัสดี {session.displayName}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div className="month-nav">
            <button type="button" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
              ◀
            </button>
            <span>{formatThaiMonth(month)}</span>
            <button type="button" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
              ▶
            </button>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-label="ความเป็นส่วนตัวและบัญชี"
            disabled={!privacy}
            onClick={() => setPrivacyOpen(true)}
            style={{ padding: '6px 8px', lineHeight: 1, flexShrink: 0 }}
          >
            ⚙️
          </button>
        </div>
      </header>

      {bannerError && <div className="alert-banner over">{bannerError}</div>}

      {tab === 'dashboard' && dashboard && (
        <>
          <div className="kpi-grid">
            <div className="card kpi">
              <div className="kpi-label">รายรับ</div>
              <div className="kpi-val income">+{formatBaht(dashboard.totals.incomeSatang)}</div>
            </div>
            <div className="card kpi">
              <div className="kpi-label">รายจ่าย</div>
              <div className="kpi-val expense">-{formatBaht(dashboard.totals.expenseSatang)}</div>
            </div>
            <div className="card kpi">
              <div className="kpi-label">คงเหลือ</div>
              <div className={`kpi-val ${dashboard.totals.netSatang >= 0 ? 'income' : 'expense'}`}>
                {dashboard.totals.netSatang >= 0 ? '+' : ''}
                {formatBaht(dashboard.totals.netSatang)}
              </div>
            </div>
          </div>

          {alertBudgets.length > 0 && (
            <div className={`alert-banner ${alertBudgets.some((b) => b.status === 'OVER') ? 'over' : ''}`}>
              {alertBudgets
                .map((b) =>
                  b.status === 'OVER'
                    ? `⚠️ หมวด "${b.categoryName}" เกินงบแล้ว (${b.percent}%)`
                    : `🔔 หมวด "${b.categoryName}" ใช้ไป ${b.percent}% ของงบ`,
                )
                .join(' · ')}
            </div>
          )}

          <section className="card">
            <h2 className="section-title">
              <span>สัดส่วนรายจ่ายตามหมวด</span>
              <span className="tx-meta">{dashboard.totals.txCount} รายการ</span>
            </h2>
            {dashboard.breakdown.length === 0 ? (
              <div className="empty">ยังไม่มีรายจ่ายในเดือนนี้</div>
            ) : (
              <>
                <div style={{ width: '100%', height: 210 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={dashboard.breakdown.map((b) => ({
                          name: b.category,
                          value: b.totalSatang / 100,
                        }))}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {dashboard.breakdown.map((b, idx) => (
                          <Cell key={b.category} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => `${Number(v ?? 0).toLocaleString('th-TH')} บาท`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="legend-list">
                  {dashboard.breakdown.map((b, idx) => (
                    <div key={b.category} className="legend-row">
                      <span className="legend-left">
                        <span
                          className="dot"
                          style={{ background: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        {b.category} ({b.count})
                      </span>
                      <strong>{formatBaht(b.totalSatang)} ฿</strong>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h2 className="section-title">รายรับ vs รายจ่ายรายวัน</h2>
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer>
                <BarChart
                  data={dashboard.daily.map((d) => ({
                    day: String(d.day),
                    รายรับ: d.incomeSatang / 100,
                    รายจ่าย: d.expenseSatang / 100,
                  }))}
                >
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} interval={4} />
                  <YAxis tick={{ fontSize: 10 }} width={40} />
                  <Tooltip formatter={(v) => `${Number(v ?? 0).toLocaleString('th-TH')} บาท`} />
                  <Bar dataKey="รายรับ" fill="#16a34a" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="รายจ่าย" fill="#dc2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}

      {tab === 'transactions' && (
        <>
          <div className="filter-bar">
            <input
              className="input"
              placeholder="ค้นหารายการ เช่น กาแฟ, น้ำมัน..."
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
            />
            <div className="chips">
              {(['', 'EXPENSE', 'INCOME'] as const).map((t) => (
                <button
                  key={t || 'ALL'}
                  type="button"
                  className={`chip ${filterType === t ? 'active' : ''}`}
                  onClick={() => setFilterType(t)}
                >
                  {t === '' ? 'ทั้งหมด' : t === 'EXPENSE' ? 'รายจ่าย' : 'รายรับ'}
                </button>
              ))}
            </div>
            <select
              className="select"
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
            >
              <option value="">ทุกหมวดหมู่</option>
              {[...new Set(categories.map((c) => c.name))].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          {loading && txs.length === 0 ? (
            <div className="empty">กำลังโหลดรายการ…</div>
          ) : txs.length === 0 ? (
            <div className="empty">ไม่พบรายการที่ตรงเงื่อนไข</div>
          ) : (
            <div className="tx-list">
              {txs.map((tx) => (
                <div key={tx.id} className="tx-row" onClick={() => openEditModal(tx)}>
                  <div>
                    <div className="tx-note">{tx.note}</div>
                    <div className="tx-meta">
                      {tx.categoryName} · {toInputDateBkk(tx.occurredAt)} · {sourceLabel(tx.source)}
                    </div>
                  </div>
                  <div className={`tx-amount ${tx.type === 'INCOME' ? 'income' : 'expense'}`}>
                    {tx.type === 'INCOME' ? '+' : '-'}
                    {formatBaht(tx.amountSatang)} ฿
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'budgets' && (
        <>
          <section className="card">
            <h2 className="section-title">ตั้งงบประมาณ ({formatThaiMonth(month)})</h2>
            <form onSubmit={handleSaveBudget} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <select
                className="select"
                value={budgetCatId || expenseCategories[0]?.id || ''}
                onChange={(e) => setBudgetCatId(e.target.value)}
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                className="input"
                type="number"
                step="0.01"
                min="1"
                placeholder="วงเงินต่อเดือน (บาท) เช่น 5000"
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
                required
              />
              <button className="btn btn-primary" type="submit" disabled={saving}>
                บันทึกงบประมาณ
              </button>
            </form>
          </section>

          <section className="card">
            <h2 className="section-title">สถานะงบเดือนนี้</h2>
            {!dashboard?.budgets.length ? (
              <div className="empty">ยังไม่ได้ตั้งงบประมาณสำหรับเดือนนี้</div>
            ) : (
              dashboard.budgets.map((b) => {
                const color =
                  b.status === 'OVER' ? '#dc2626' : b.status === 'WARNING' ? '#d97706' : '#0f766e';
                return (
                  <div key={b.id} className="budget-row">
                    <div className="budget-head">
                      <strong>{b.categoryName}</strong>
                      <span>
                        {formatBaht(b.spentSatang)} / {formatBaht(b.limitSatang)} ฿ ({b.percent}%)
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.min(b.percent, 100)}%`, background: color }}
                      />
                    </div>
                    <div style={{ textAlign: 'right', marginTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteBudget(b.id)}
                      >
                        ลบงบ
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </>
      )}

      {tab === 'reports' && <ReportDesigner token={session.idToken} month={month} />}

      {tab !== 'reports' && (
        <button type="button" className="fab" aria-label="เพิ่มรายการ" onClick={openAddModal}>
          +
        </button>
      )}


      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          <button
            type="button"
            className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setTab('dashboard')}
          >
            <span>📊</span>
            <span>ภาพรวม</span>
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'transactions' ? 'active' : ''}`}
            onClick={() => setTab('transactions')}
          >
            <span>🧾</span>
            <span>รายการ</span>
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'budgets' ? 'active' : ''}`}
            onClick={() => setTab('budgets')}
          >
            <span>🎯</span>
            <span>งบประมาณ</span>
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'reports' ? 'active' : ''}`}
            onClick={() => setTab('reports')}
          >
            <span>📄</span>
            <span>รายงาน</span>
          </button>
        </div>
      </nav>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <form
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveTx}
          >
            <h2 className="section-title" style={{ margin: 0 }}>
              {editingTx ? 'แก้ไขรายการ' : 'เพิ่มรายการใหม่'}
            </h2>
            <div className="chips">
              {(['EXPENSE', 'INCOME'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip ${formType === t ? 'active' : ''}`}
                  onClick={() => {
                    setFormType(t);
                    const first = categories.find((c) => c.type === t);
                    setFormCategoryId(first?.id ?? '');
                  }}
                >
                  {t === 'EXPENSE' ? 'รายจ่าย' : 'รายรับ'}
                </button>
              ))}
            </div>
            <input
              className="input"
              placeholder="รายละเอียด เช่น ข้าวมันไก่, เงินเดือน"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              required
            />
            <input
              className="input"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="จำนวนเงิน (บาท)"
              value={formAmount}
              onChange={(e) => setFormAmount(e.target.value)}
              required
            />
            <select
              className="select"
              value={formCategoryId}
              onChange={(e) => setFormCategoryId(e.target.value)}
            >
              <option value="">ไม่ระบุหมวด</option>
              {formCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              className="input"
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              required
            />
            <div className="btn-row">
              {editingTx && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={saving}
                  onClick={handleDeleteTx}
                >
                  ลบ
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setModalOpen(false)}
              >
                ปิด
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'กำลังบันทึก…' : 'บันทึก'}
              </button>
            </div>
          </form>
        </div>
      )}
      {privacy && (privacy.needsConsent || privacyOpen) && (
        <PrivacyModal
          token={session.idToken}
          status={privacy}
          requiredConsent={privacy.needsConsent}
          onClose={() => setPrivacyOpen(false)}
          onUpdated={loadData}
          onDeleted={() => {
            setPrivacyOpen(false);
            setAccountDeleted(true);
          }}
        />
      )}
    </div>
  );
}