import { messagingApi } from '@line/bot-sdk';
import { formatSatang } from '../finance/money';
import { encodePostback } from './postback';

export type SavedItem = {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  note: string;
  amountSatang: number;
  categoryName: string;
  occurredAt?: Date;
};

const thaiDateShort = (d: Date) =>
  new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(d);

const GREEN = '#1DB446';
const RED = '#E5484D';
const GREY = '#8C8C8C';
const MAX_BUBBLES = 12; // ข้อจำกัด carousel ของ LINE

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s) || '-';

function itemBubble(i: SavedItem): messagingApi.FlexBubble {
  const income = i.type === 'INCOME';
  const bodyContents: messagingApi.FlexComponent[] = [
    { type: 'text', text: income ? 'รายรับ' : 'รายจ่าย', size: 'xs', weight: 'bold', color: income ? GREEN : RED },
    { type: 'text', text: clip(i.note, 60), weight: 'bold', size: 'md', wrap: true },
    { type: 'text', text: `${income ? '+' : '-'}${formatSatang(i.amountSatang)} บาท`, size: 'xl', weight: 'bold', color: income ? GREEN : RED },
    { type: 'text', text: `หมวด: ${i.categoryName}`, size: 'sm', color: GREY, wrap: true },
  ];
  if (i.occurredAt) {
    bodyContents.push({ type: 'text', text: `วันที่: ${thaiDateShort(i.occurredAt)}`, size: 'xs', color: GREY });
  }
  return {
    type: 'bubble',
    size: 'kilo',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: bodyContents,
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

const TEAL = '#0F766E';

/** ปุ่มลัด Quick Reply ใต้ข้อความในแชท */
export function mainQuickReply(): messagingApi.QuickReply {
  return {
    items: [
      {
        type: 'action',
        action: { type: 'message', label: '📈 สรุปเดือนนี้', text: 'สรุป' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '💬 เดือนนี้ใช้ไปเท่าไหร่', text: 'เดือนนี้ใช้จ่ายไปเท่าไหร่แล้ว' },
      },
      {
        type: 'action',
        action: { type: 'message', label: '❓ วิธีใช้', text: 'วิธีใช้' },
      },
    ],
  };
}

/** การ์ดแนะนำการใช้งาน 7 หน้า (Onboarding Carousel) สำหรับ follow และคำสั่ง "วิธีใช้" */
export function onboardingCarouselMessage(
  liffUrl?: string,
  privacyUrl = 'https://karnjodedit-production.up.railway.app/privacy',
): messagingApi.FlexMessage {
  const slide = (
    step: string,
    title: string,
    lines: string[],
    footerBtn: messagingApi.FlexButton,
  ): messagingApi.FlexBubble => ({
    type: 'bubble',
    size: 'kilo',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        { type: 'text', text: step, size: 'xs', weight: 'bold', color: TEAL },
        { type: 'text', text: title, size: 'md', weight: 'bold', wrap: true },
        ...lines.map(
          (t): messagingApi.FlexText => ({ type: 'text', text: t, size: 'sm', color: '#4B5563', wrap: true }),
        ),
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      contents: [footerBtn],
    },
  });

  const liffButton = (
    label: string,
    style: 'primary' | 'secondary' = 'primary',
  ): messagingApi.FlexButton => {
    const action: messagingApi.Action = liffUrl
      ? { type: 'uri', label, uri: liffUrl }
      : { type: 'message', label: 'ลองดูสรุปเดือนนี้', text: 'สรุป' };
    return style === 'primary'
      ? { type: 'button', style: 'primary', color: TEAL, height: 'sm', action }
      : { type: 'button', style: 'secondary', height: 'sm', action };
  };

  return {
    type: 'flex',
    altText: 'ยินดีต้อนรับสู่การจด (Karnjod) — ปัดซ้าย-ขวาเพื่อดูวิธีใช้งานครบทุกฟังก์ชัน',
    contents: {
      type: 'carousel',
      contents: [
        slide(
          '1/7 · จดไวในแชท',
          'พิมพ์สั้นๆ หรือคุยปกติได้เลย',
          [
            '• พิมพ์เร็ว: "กาแฟ 65" หรือ "ข้าว 50 น้ำ 15"',
            '• พิมพ์ประโยค: "เมื่อวานซื้อของเข้าบ้าน 350"',
            '• กดเปลี่ยนหมวด สร้างหมวดใหม่ หรือยกเลิกได้บนการ์ด',
          ],
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: { type: 'message', label: 'ลองดูสรุป', text: 'สรุป' },
          },
        ),
        slide(
          '2/7 · อ่านสลิปอัตโนมัติ',
          'ส่งรูปสลิปหรือใบเสร็จเข้าแชท',
          [
            '• AI อ่านยอดเงิน วันเวลา และธนาคารให้อัตโนมัติ',
            '• ตรวจ QR และแจ้งเตือนเมื่อพบสลิปยอดซ้ำใกล้กัน',
            '• ตรวจข้อมูลก่อนกด "บันทึก" หรือ "ไม่บันทึก" ได้ทุกครั้ง',
          ],
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: { type: 'message', label: 'ถามยอดเดือนนี้', text: 'เดือนนี้ใช้จ่ายไปเท่าไหร่แล้ว' },
          },
        ),
        slide(
          '3/7 · ถาม-ตอบสรุปยอด',
          'เช็กยอดและดูวิธีใช้ได้ทันที',
          [
            '• พิมพ์ "สรุป" เพื่อดูสรุปรายรับ-รายจ่ายเดือนนี้',
            '• ถามเป็นประโยค เช่น "เดือนนี้ใช้จ่ายไปเท่าไหร่แล้ว"',
            '• กดปุ่มลัดด้านล่าง หรือพิมพ์ "วิธีใช้" เพื่อเปิดการ์ดนี้ซ้ำ',
          ],
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: { type: 'message', label: 'ดูสรุปเดือนนี้', text: 'สรุป' },
          },
        ),
        slide(
          '4/7 · แดชบอร์ด & งบประมาณ',
          'เห็นกราฟและคุมงบได้ในที่เดียว',
          [
            '• กราฟสัดส่วนรายจ่ายและรายรับ-รายจ่ายรายวัน',
            '• ค้นหา แก้ไข เพิ่ม และลบรายการย้อนหลัง',
            '• ตั้งงบรายหมวดพร้อมแจ้งเตือนเมื่อใกล้เกินงบ',
          ],
          liffButton('เปิดแดชบอร์ด', 'primary'),
        ),
        slide(
          '5/7 · รายงาน & สลิปย้อนหลัง',
          'ดาวน์โหลดสรุปและดูหลักฐานได้',
          [
            '• เลือกช่วงเวลาสรุปยอดรายรับ-รายจ่ายในหน้าแอป',
            '• ดาวน์โหลดรายงานเป็นไฟล์ PDF, Excel และ CSV',
            '• เปิดดูรูปสลิปที่เคยบันทึกไว้ย้อนหลังจากรายการได้',
          ],
          liffButton('เปิดหน้ารายงาน', 'primary'),
        ),
        slide(
          '6/7 · โหมดแชทกลุ่ม',
          'จดค่าใช้จ่ายร่วมกันในกลุ่มได้',
          [
            '• ดึงบอทเข้ากลุ่มครอบครัวหรือกลุ่มเที่ยวได้',
            '• ช่วยจดและติดตามค่าใช้จ่ายส่วนกลางในแชทกลุ่ม',
            '• ข้อมูลบัญชีส่วนตัวแยกออกจากข้อมูลกลุ่มชัดเจน',
          ],
          liffButton('เปิดแอป Karnjod', 'secondary'),
        ),
        slide(
          '7/7 · ความเป็นส่วนตัว (PDPA)',
          'จัดการสิทธิ์ข้อมูลได้ด้วยตัวเอง',
          [
            '• กดยินยอม PDPA ครั้งแรกครั้งเดียวตอนเปิดแอป',
            '• ส่งออกข้อมูลส่วนตัวทั้งหมดได้ในเมนูตั้งค่า',
            '• ลบบัญชีและข้อมูลทั้งหมดถาวรได้ทุกเมื่อ',
          ],
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: { type: 'uri', label: 'อ่านนโยบาย PDPA', uri: privacyUrl },
          },
        ),
      ],
    },
    quickReply: mainQuickReply(),
  };
}