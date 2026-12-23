import { useCallback, useEffect, useState } from 'react';
import {
  api,
  GeneratedReportItem,
  ReportConfig,
  ReportFormat,
  ReportPreviewResponse,
  ReportTemplateItem,
  ReportTheme,
  TxType,
} from './api';
import { openDownloadUrl } from './liff';

const COLORS = [
  { name: 'เขียวหยก', hex: '#0F766E' },
  { name: 'น้ำเงิน', hex: '#1D4ED8' },
  { name: 'ม่วง', hex: '#7C3AED' },
  { name: 'ส้มอิฐ', hex: '#C2410C' },
  { name: 'เทาเข้ม', hex: '#334155' },
];

const DEFAULT_CONFIG: ReportConfig = {
  orientation: 'portrait',
  sections: {
    kpi: true,
    categoryChart: true,
    dailyChart: true,
    budgetSummary: true,
    aiTip: false,
    transactionsTable: true,
  },
  columns: {
    date: true,
    note: true,
    category: true,
    type: true,
    amount: true,
    source: false,
  },
};

function monthDateBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

function formatBaht(satang: number): string {
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: satang % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(satang / 100);
}

type Props = {
  token: string;
  month: string;
};

export default function ReportDesigner({ token, month }: Props) {
  const initialBounds = monthDateBounds(month);
  const [dateFrom, setDateFrom] = useState(initialBounds.from);
  const [dateTo, setDateTo] = useState(initialBounds.to);
  const [filterType, setFilterType] = useState<TxType | ''>('');

  const [title, setTitle] = useState('รายงานรายรับ-รายจ่าย Karnjod');
  const [theme, setTheme] = useState<ReportTheme>('minimal');
  const [primaryColor, setPrimaryColor] = useState('#0F766E');
  const [config, setConfig] = useState<ReportConfig>(DEFAULT_CONFIG);

  const [templates, setTemplates] = useState<ReportTemplateItem[]>([]);
  const [history, setHistory] = useState<GeneratedReportItem[]>([]);
  const [preview, setPreview] = useState<ReportPreviewResponse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // ซิงก์ช่วงวันที่เมื่อผู้ใช้กดเปลี่ยนเดือนด้านบน
  useEffect(() => {
    const b = monthDateBounds(month);
    setDateFrom(b.from);
    setDateTo(b.to);
  }, [month]);

  const loadMeta = useCallback(async () => {
    try {
      const [tpls, hist] = await Promise.all([
        api.reportTemplates(token),
        api.generatedReports(token),
      ]);
      setTemplates(tpls);
      setHistory(hist);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'โหลดข้อมูลรายงานไม่สำเร็จ');
    }
  }, [token]);

  const loadPreview = useCallback(async () => {
    try {
      setErr(null);
      const data = await api.previewReport(token, {
        dateFrom,
        dateTo,
        type: filterType,
        includeAiTip: false,
      });
      setPreview(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'โหลดตัวอย่างรายงานไม่สำเร็จ');
    }
  }, [token, dateFrom, dateTo, filterType]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  function toggleSection(key: keyof ReportConfig['sections']) {
    setConfig((prev) => ({
      ...prev,
      sections: { ...prev.sections, [key]: !prev.sections[key] },
    }));
  }

  function toggleColumn(key: keyof ReportConfig['columns']) {
    setConfig((prev) => ({
      ...prev,
      columns: { ...prev.columns, [key]: !prev.columns[key] },
    }));
  }

  function applyTemplate(tpl: ReportTemplateItem) {
    setTitle(tpl.name);
    setTheme(tpl.theme);
    setPrimaryColor(tpl.primaryColor);
    setConfig(tpl.config);
    setMsg(`โหลดเทมเพลต "${tpl.name}" แล้ว`);
  }

  async function handleSaveTemplate() {
    const name = window.prompt('ตั้งชื่อเทมเพลตสำหรับบันทึกใช้ซ้ำ:', title);
    if (!name?.trim()) return;
    setBusy('save-tpl');
    setErr(null);
    setMsg(null);
    try {
      await api.createReportTemplate(token, {
        name: name.trim(),
        theme,
        primaryColor,
        config,
      });
      await loadMeta();
      setMsg(`บันทึกเทมเพลต "${name.trim()}" เรียบร้อย`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'บันทึกเทมเพลตไม่สำเร็จ');
    } finally {
      setBusy(null);
    }
  }

  async function handleDeleteTemplate(id: string) {
    await api.deleteReportTemplate(token, id);
    await loadMeta();
  }

  async function handleExport(format: ReportFormat) {
    setBusy(format);
    setErr(null);
    setMsg(null);
    try {
      const res = await api.generateReport(token, {
        format,
        dateFrom,
        dateTo,
        type: filterType,
        title: title.trim() || 'รายงานรายรับ-รายจ่าย Karnjod',
        theme,
        primaryColor,
        config,
      });
      await loadMeta();
      setMsg(`สร้างไฟล์ ${format} สำเร็จ กำลังเปิดดาวน์โหลด…`);
      openDownloadUrl(res.downloadUrl);
    } catch (e) {
      setErr(e instanceof Error ? e.message : `สร้างไฟล์ ${format} ไม่สำเร็จ`);
    } finally {
      setBusy(null);
    }
  }

  async function handleDeleteHistory(id: string) {
    await api.deleteGeneratedReport(token, id);
    await loadMeta();
  }

  return (
    <div>
      {err && <div className="alert-banner over">{err}</div>}
      {msg && <div className="alert-banner">{msg}</div>}

      {/* 1. ช่วงเวลาและตัวกรอง */}
      <section className="card">
        <h2 className="section-title">1. ช่วงข้อมูลที่ต้องการส่งออก</h2>
        <div className="date-grid">
          <label className="field-label">
            ตั้งแต่วันที่
            <input className="input" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className="field-label">
            ถึงวันที่
            <input className="input" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
        </div>
        <div className="chips" style={{ marginTop: 8 }}>
          {(['', 'EXPENSE', 'INCOME'] as const).map((t) => (
            <button
              key={t || 'ALL'}
              type="button"
              className={`chip ${filterType === t ? 'active' : ''}`}
              onClick={() => setFilterType(t)}
            >
              {t === '' ? 'ทั้งรับและจ่าย' : t === 'EXPENSE' ? 'เฉพาะรายจ่าย' : 'เฉพาะรายรับ'}
            </button>
          ))}
        </div>
      </section>

      {/* 2. ออกแบบเอกสาร (FR-18) */}
      <section className="card">
        <h2 className="section-title">
          <span>2. ออกแบบเอกสาร</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy !== null}
            onClick={handleSaveTemplate}
          >
            💾 บันทึกเทมเพลต
          </button>
        </h2>

        <input
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="หัวข้อรายงาน เช่น สรุปรายจ่ายเดือนธันวาคม"
          style={{ marginBottom: 10 }}
        />

        <div className="sub-label">ธีมเอกสาร</div>
        <div className="chips" style={{ marginBottom: 10 }}>
          {([
            ['minimal', 'Minimal'],
            ['formal', 'Formal'],
            ['vibrant', 'Vibrant'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`chip ${theme === val ? 'active' : ''}`}
              onClick={() => setTheme(val)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="sub-label">สีหลัก & แนวกระดาษ PDF</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <div className="swatches">
            {COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                className={`swatch ${primaryColor === c.hex ? 'active' : ''}`}
                style={{ background: c.hex }}
                onClick={() => setPrimaryColor(c.hex)}
              />
            ))}
          </div>
          <div className="chips">
            {(['portrait', 'landscape'] as const).map((o) => (
              <button
                key={o}
                type="button"
                className={`chip ${config.orientation === o ? 'active' : ''}`}
                onClick={() => setConfig((p) => ({ ...p, orientation: o }))}
              >
                {o === 'portrait' ? 'แนวตั้ง' : 'แนวนอน'}
              </button>
            ))}
          </div>
        </div>

        <div className="sub-label">ส่วนประกอบในรายงาน</div>
        <div className="toggle-grid">
          {([
            ['kpi', 'สรุป KPI'],
            ['categoryChart', 'กราฟหมวดหมู่'],
            ['dailyChart', 'กราฟรายวัน'],
            ['budgetSummary', 'สถานะงบ'],
            ['aiTip', 'คำแนะนำ AI'],
            ['transactionsTable', 'ตารางรายการ'],
          ] as const).map(([k, label]) => (
            <label key={k} className="check-pill">
              <input
                type="checkbox"
                checked={config.sections[k]}
                onChange={() => toggleSection(k)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="sub-label" style={{ marginTop: 10 }}>คอลัมน์ในตาราง / Excel / CSV</div>
        <div className="toggle-grid">
          {([
            ['date', 'วันที่'],
            ['note', 'รายการ'],
            ['category', 'หมวดหมู่'],
            ['type', 'ประเภท'],
            ['amount', 'จำนวนเงิน'],
            ['source', 'ช่องทาง'],
          ] as const).map(([k, label]) => (
            <label key={k} className="check-pill">
              <input
                type="checkbox"
                checked={config.columns[k]}
                onChange={() => toggleColumn(k)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        {templates.length > 0 && (
          <>
            <div className="sub-label" style={{ marginTop: 12 }}>เทมเพลตที่บันทึกไว้</div>
            <div className="tpl-list">
              {templates.map((tpl) => (
                <div key={tpl.id} className="tpl-chip">
                  <button type="button" className="tpl-apply" onClick={() => applyTemplate(tpl)}>
                    <span className="dot" style={{ background: tpl.primaryColor }} />
                    <span>{tpl.name}</span>
                  </button>
                  <button
                    type="button"
                    className="tpl-del"
                    aria-label="ลบเทมเพลต"
                    onClick={() => handleDeleteTemplate(tpl.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* 3. Live Preview จำลองหน้ากระดาษ */}
      <section className="card">
        <h2 className="section-title">
          <span>3. ตัวอย่างเอกสาร (Live Preview)</span>
          <span className="tx-meta">{preview ? `${preview.totals.txCount} รายการ` : 'กำลังโหลด…'}</span>
        </h2>

        <div className={`paper-preview ${config.orientation}`}>
          <div
            className={`paper-head theme-${theme}`}
            style={{
              background: theme === 'vibrant' ? primaryColor : 'transparent',
              borderTopColor: theme === 'formal' ? primaryColor : 'transparent',
              color: theme === 'vibrant' ? '#fff' : '#0f172a',
            }}
          >
            <div className="paper-title" style={{ color: theme === 'minimal' ? primaryColor : undefined }}>
              {title || 'รายงานรายรับ-รายจ่าย'}
            </div>
            <div className="paper-sub" style={{ color: theme === 'vibrant' ? '#e2e8f0' : '#64748b' }}>
              {preview?.dateLabel ?? `${dateFrom} – ${dateTo}`}
            </div>
          </div>

          {preview && config.sections.kpi && (
            <div className="paper-kpis">
              <div>
                <span>รายรับ</span>
                <strong className="income">+{formatBaht(preview.totals.incomeSatang)}</strong>
              </div>
              <div>
                <span>รายจ่าย</span>
                <strong className="expense">-{formatBaht(preview.totals.expenseSatang)}</strong>
              </div>
              <div>
                <span>สุทธิ</span>
                <strong style={{ color: primaryColor }}>{formatBaht(preview.totals.netSatang)}</strong>
              </div>
            </div>
          )}

          {preview && config.sections.categoryChart && preview.breakdown.length > 0 && (
            <div className="paper-block">
              <div className="paper-block-title">สัดส่วนรายจ่ายหลัก</div>
              {preview.breakdown.slice(0, 3).map((b) => (
                <div key={b.category} className="paper-bar-row">
                  <span>{b.category}</span>
                  <div className="paper-bar-track">
                    <div
                      className="paper-bar-fill"
                      style={{ width: `${Math.max(b.percent, 5)}%`, background: primaryColor }}
                    />
                  </div>
                  <span>{b.percent}%</span>
                </div>
              ))}
            </div>
          )}

          {config.sections.aiTip && (
            <div className="paper-ai-box" style={{ borderColor: primaryColor }}>
              💡 ข้อเสนอแนะจาก AI จะถูกวิเคราะห์และแทรกให้ตอนกดสร้างไฟล์ PDF / Excel
            </div>
          )}

          {preview && config.sections.transactionsTable && (
            <div className="paper-block">
              <div className="paper-block-title">ตัวอย่างตารางรายการ (แสดง 3 แถวแรก)</div>
              {preview.sampleTransactions.slice(0, 3).map((tx) => (
                <div key={tx.id} className="paper-tx-row">
                  <span>{tx.note}</span>
                  <span className={tx.type === 'INCOME' ? 'income' : 'expense'}>
                    {tx.type === 'INCOME' ? '+' : '-'}
                    {formatBaht(tx.amountSatang)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ปุ่มส่งออก 3 รูปแบบ */}
        <div className="export-grid">
          <button
            type="button"
            className="btn btn-primary"
            style={{ background: primaryColor }}
            disabled={busy !== null}
            onClick={() => handleExport('PDF')}
          >
            {busy === 'PDF' ? 'กำลังสร้าง…' : '📄 ส่งออก PDF'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy !== null}
            onClick={() => handleExport('XLSX')}
          >
            {busy === 'XLSX' ? 'กำลังสร้าง…' : '📊 Excel (.xlsx)'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy !== null}
            onClick={() => handleExport('CSV')}
          >
            {busy === 'CSV' ? 'กำลังสร้าง…' : '📑 CSV'}
          </button>
        </div>
      </section>

      {/* 4. ประวัติไฟล์ที่สร้างล่าสุด */}
      <section className="card">
        <h2 className="section-title">ประวัติไฟล์รายงานล่าสุด</h2>
        {history.length === 0 ? (
          <div className="empty">ยังไม่มีประวัติการสร้างไฟล์รายงาน</div>
        ) : (
          <div className="tx-list">
            {history.map((r) => (
              <div key={r.id} className="history-row">
                <div>
                  <div className="tx-note">
                    [{r.format}] {r.title}
                  </div>
                  <div className="tx-meta">
                    {r.dateFrom} ถึง {r.dateTo}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {r.downloadUrl && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openDownloadUrl(r.downloadUrl!)}
                    >
                      โหลด
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteHistory(r.id)}
                  >
                    ลบ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}