import { useState } from 'react';
import { api, PrivacyStatusResponse } from './api';
import { openDownloadUrl } from './liff';

type Props = {
  token: string;
  status: PrivacyStatusResponse;
  requiredConsent: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onDeleted: () => void;
};

export default function PrivacyModal({
  token,
  status,
  requiredConsent,
  onClose,
  onUpdated,
  onDeleted,
}: Props) {
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleAccept() {
    setBusy(true);
    setErr(null);
    try {
      await api.acceptConsent(token);
      await onUpdated();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'บันทึกความยินยอมไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (confirmText.trim() !== 'ลบข้อมูลทั้งหมด') {
      setErr('กรุณาพิมพ์คำว่า ลบข้อมูลทั้งหมด ให้ตรงกัน');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await api.deleteAccount(token, confirmText.trim());
      onDeleted();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'ลบข้อมูลไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => !requiredConsent && onClose()}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <h2 className="section-title" style={{ margin: 0 }}>
          {requiredConsent ? 'ความเป็นส่วนตัวและความยินยอม (PDPA)' : 'ข้อมูลส่วนตัวและบัญชี'}
        </h2>

        {err && <div className="alert-banner over">{err}</div>}

        <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
          Karnjod จัดเก็บข้อมูลบัญชี LINE รายการรายรับ-รายจ่าย รูปสลิป และไฟล์รายงานของคุณเพื่อแสดงสรุปและส่งออกเอกสารเท่านั้น โดยส่งต่อข้อความ/สลิปให้ AI ช่วยวิเคราะห์รายการ
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openDownloadUrl('/privacy')}
          >
            อ่านนโยบายความเป็นส่วนตัว
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openDownloadUrl('/terms')}
          >
            ข้อกำหนดการใช้งาน
          </button>
        </div>

        {requiredConsent ? (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={handleAccept}>
            {busy ? 'กำลังบันทึก…' : 'ยินยอมและเริ่มใช้งาน Karnjod'}
          </button>
        ) : (
          <>
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: 10,
                fontSize: 12.5,
                color: '#334155',
              }}
            >
              <div>
                ยินยอมล่าสุด:{' '}
                <strong>
                  {status.consentAcceptedAt
                    ? new Date(status.consentAcceptedAt).toLocaleDateString('th-TH')
                    : 'ยังไม่ได้กดยืนยัน'}
                </strong>{' '}
                (v{status.consentVersion ?? '-'})
              </div>
              <div style={{ marginTop: 4 }}>
                ข้อมูลในบัญชี: {status.counts.transactions} รายการ · {status.counts.slips} สลิป ·{' '}
                {status.counts.budgets} งบ · {status.counts.reports} รายงาน ·{' '}
                {status.counts.templates} เทมเพลต
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12.5, color: '#b91c1c', fontWeight: 600 }}>
                ลบข้อมูลบัญชีทั้งหมด (ไม่สามารถย้อนกลับได้)
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                พิมพ์คำว่า <strong>ลบข้อมูลทั้งหมด</strong> เพื่อยืนยันการลบรายการ สลิป งบประมาณ และไฟล์รายงานทั้งหมด
              </div>
              <input
                className="input"
                placeholder="พิมพ์: ลบข้อมูลทั้งหมด"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
              <div className="btn-row">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  ปิด
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy || confirmText.trim() !== 'ลบข้อมูลทั้งหมด'}
                  onClick={handleDelete}
                >
                  {busy ? 'กำลังลบ…' : 'ลบข้อมูลบัญชี'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}