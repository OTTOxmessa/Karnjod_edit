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
