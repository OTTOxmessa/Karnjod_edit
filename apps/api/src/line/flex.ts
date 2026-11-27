import { messagingApi } from '@line/bot-sdk';
import { formatSatang } from '../finance/money';
import { encodePostback } from './postback';

export type SavedItem = {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  note: string;
  amountSatang: number;
  categoryName: string;
};

const GREEN = '#1DB446';
const RED = '#E5484D';
const GREY = '#8C8C8C';
const MAX_BUBBLES = 12; // ข้อจำกัด carousel ของ LINE

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s) || '-';

function itemBubble(i: SavedItem): messagingApi.FlexBubble {
  const income = i.type === 'INCOME';
  return {
    type: 'bubble',
    size: 'kilo',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        { type: 'text', text: income ? 'รายรับ' : 'รายจ่าย', size: 'xs', weight: 'bold', color: income ? GREEN : RED },
        { type: 'text', text: clip(i.note, 60), weight: 'bold', size: 'md', wrap: true },
        { type: 'text', text: `${income ? '+' : '-'}${formatSatang(i.amountSatang)} บาท`, size: 'xl', weight: 'bold', color: income ? GREEN : RED },
        { type: 'text', text: `หมวด: ${i.categoryName}`, size: 'sm', color: GREY, wrap: true },
      ],
    },
    footer: {
      type: 'box',
      layout: 'horizontal',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          action: { type: 'postback', label: 'เปลี่ยนหมวด', data: encodePostback({ a: 'cat', id: i.id }), displayText: `เปลี่ยนหมวด: ${clip(i.note, 30)}` },
        },
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          action: { type: 'postback', label: 'ยกเลิก', data: encodePostback({ a: 'undo', id: i.id }), displayText: `ยกเลิก: ${clip(i.note, 30)}` },
        },
      ],
    },
  };
}

/** การ์ดยืนยันรายการที่บันทึก (FR-04) — 1 รายการ = 1 การ์ด มีปุ่มเปลี่ยนหมวด/ยกเลิก */
export function savedItemsMessage(items: SavedItem[]): messagingApi.FlexMessage {
  const shown = items.slice(0, MAX_BUBBLES);
  const alt = `บันทึกแล้ว: ${items
    .map((i) => `${i.note} ${formatSatang(i.amountSatang)} บาท`)
    .join(', ')}`;
  return {
    type: 'flex',
    altText: clip(alt, 400),
    contents:
      shown.length === 1
        ? itemBubble(shown[0])
        : { type: 'carousel', contents: shown.map(itemBubble) },
  };
}

/** ปุ่มเลือกหมวดใหม่ (Quick Reply สูงสุด 13 ปุ่ม = หมวด 12 + ปุ่มสร้างหมวดใหม่, label สูงสุด 20 ตัวอักษร) */
export function chooseCategoryMessage(
  txId: string,
  note: string,
  categories: { id: string; name: string }[],
): messagingApi.TextMessage {
  return {
    type: 'text',
    text: `เลือกหมวดใหม่ให้ "${clip(note, 40)}"`,
    quickReply: {
      items: [
        ...categories.slice(0, 12).map((c) => ({
          type: 'action' as const,
          action: {
            type: 'postback' as const,
            label: clip(c.name, 20),
            data: encodePostback({ a: 'setcat', id: txId, c: c.id }),
            displayText: c.name,
          },
        })),
        {
          // ปุ่มสุดท้ายเสมอ: ไม่มีหมวดที่ต้องการ → พิมพ์ชื่อเอง
          type: 'action' as const,
          action: {
            type: 'postback' as const,
            label: '➕ สร้างหมวดใหม่',
            data: encodePostback({ a: 'newcat', id: txId }),
            displayText: 'สร้างหมวดใหม่',
          },
        },
      ],
    },
  };
}

export type SlipCard = {
  slipId: string;
  type: 'INCOME' | 'EXPENSE';
  amountSatang: number;
  occurredAt: Date;
  note: string;
  categoryName: string;
  bank: string | null;
  datetimeFromSlip: boolean;
  datetimeStatus?: 'slip' | 'missing' | 'out_of_range';
  possibleDuplicate: boolean;
};

const thaiDateTime = (d: Date) =>
  new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(d);

/** การ์ดให้ตรวจสลิปก่อนบันทึก (FR-05) */
export function slipConfirmMessage(s: SlipCard): messagingApi.FlexMessage {
  const income = s.type === 'INCOME';
  const row = (label: string, value: string): messagingApi.FlexBox => ({
    type: 'box',
    layout: 'baseline',
    spacing: 'sm',
    contents: [
      { type: 'text', text: label, size: 'sm', color: GREY, flex: 2 },
      { type: 'text', text: clip(value, 60), size: 'sm', wrap: true, flex: 5 },
    ],
  });
  const body: messagingApi.FlexComponent[] = [
    { type: 'text', text: 'อ่านสลิปแล้ว ตรวจก่อนบันทึก', size: 'xs', weight: 'bold', color: GREY },
    { type: 'text', text: `${income ? '+' : '-'}${formatSatang(s.amountSatang)} บาท`, size: 'xl', weight: 'bold', color: income ? GREEN : RED },
    { type: 'text', text: clip(s.note, 60), weight: 'bold', wrap: true },
    row(
      'เวลา',
      s.datetimeFromSlip
        ? thaiDateTime(s.occurredAt)
        : s.datetimeStatus === 'out_of_range'
          ? `${thaiDateTime(s.occurredAt)} (วันที่บนรูปเก่าเกิน 1 ปี ใช้เวลาตอนนี้แทน)`
          : `${thaiDateTime(s.occurredAt)} (อ่านวันที่จากรูปไม่ได้ ใช้เวลาตอนนี้แทน)`,
    ),
    row('หมวด', s.categoryName),
  ];
  if (s.bank) body.push(row('ธนาคาร', s.bank));
  if (s.possibleDuplicate) {
    body.push({ type: 'text', text: '⚠️ มีรายการจากสลิปยอดเท่ากันในเวลาใกล้กันแล้ว อาจซ้ำ', size: 'xs', color: RED, wrap: true });
  }
  return {
    type: 'flex',
    altText: clip(`สลิป ${formatSatang(s.amountSatang)} บาท — กดบันทึกเพื่อยืนยัน`, 400),
    contents: {
      type: 'bubble',
      size: 'kilo',
      body: { type: 'box', layout: 'vertical', spacing: 'sm', contents: body },
      footer: {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            height: 'sm',
            color: GREEN,
            action: { type: 'postback', label: 'บันทึก', data: encodePostback({ a: 'slipok', id: s.slipId }), displayText: 'บันทึกสลิปนี้' },
          },
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: { type: 'postback', label: 'ไม่บันทึก', data: encodePostback({ a: 'slipno', id: s.slipId }), displayText: 'ไม่บันทึกสลิปนี้' },
          },
        ],
      },
    },
  };
}
