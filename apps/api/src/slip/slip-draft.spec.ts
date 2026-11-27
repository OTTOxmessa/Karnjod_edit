import { SlipData } from '../ai/schemas';
import { slipDraftFrom } from './slip-draft';

const now = new Date('2026-11-27T03:00:00Z');
const base: SlipData = {
  kind: 'transfer_slip',
  type: 'EXPENSE',
  amountBaht: 250.5,
  datetime: '2026-11-27T09:31:00+07:00',
  receiverName: 'ร้านป้าแดง',
  bank: 'KBank',
  note: 'โอนให้ ร้านป้าแดง',
  category: 'อาหารและเครื่องดื่ม',
};

describe('slipDraftFrom', () => {
  it('สลิปปกติ ใช้วันเวลาจากสลิป', () => {
    const r = slipDraftFrom(base, now);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.draft.amountSatang).toBe(25050);
    expect(r.draft.occurredAt.toISOString()).toBe('2026-11-27T02:31:00.000Z');
    expect(r.draft.datetimeFromSlip).toBe(true);
  });

  it('ไม่ใช่สลิป หรือไม่มียอด → ไม่บันทึก', () => {
    expect(slipDraftFrom({ ...base, kind: 'other' }, now).ok).toBe(false);
    expect(slipDraftFrom({ ...base, amountBaht: null }, now).ok).toBe(false);
    expect(slipDraftFrom({ ...base, amountBaht: 0 }, now).ok).toBe(false);
  });

  it('วันที่แปลก (อ่านปี พ.ศ. ผิดเป็น 2569) → ใช้เวลาปัจจุบันแทน', () => {
    const r = slipDraftFrom({ ...base, datetime: '2569-11-27T09:31:00+07:00' }, now);
    expect(r.ok && r.draft.occurredAt.getTime()).toBe(now.getTime());
    expect(r.ok && r.draft.datetimeFromSlip).toBe(false);
    expect(r.ok && r.draft.datetimeStatus).toBe('out_of_range');
  });

  it('ใบเสร็จเก่าหลายปี → out_of_range, ไม่มีวันที่ → missing', () => {
    const old = slipDraftFrom({ ...base, datetime: '2019-12-23T14:58:00+07:00' }, now);
    expect(old.ok && old.draft.datetimeStatus).toBe('out_of_range');
    const none = slipDraftFrom({ ...base, datetime: null }, now);
    expect(none.ok && none.draft.datetimeStatus).toBe('missing');
  });

  it('ไม่มีโน้ตจาก AI ใช้ชื่อผู้รับแทน', () => {
    const r = slipDraftFrom({ ...base, note: ' ' }, now);
    expect(r.ok && r.draft.note).toBe('โอนให้ ร้านป้าแดง');
  });
});
