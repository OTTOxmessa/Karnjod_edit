import { messagingApi } from '@line/bot-sdk';
import { formatSatang } from '../finance/money';
import { encodePostback } from '../line/postback';
import type { ExpenseResult, PlannedTransfer, TripLedger } from './group.service';

const GREEN = '#1DB446';
const BLUE = '#2F6FED';
const GREY = '#8C8C8C';
const MAX_ROWS = 20; // กันการ์ดยาวเกินขนาดที่ LINE รับ

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s) || '-';
const baht = (satang: number) => `${formatSatang(satang)} บาท`;
const RED = '#E5484D';

/** ชื่อทริปสำหรับแสดงผล — เติม "ทริป" ข้างหน้าถ้ายังไม่มี (กัน "ทริป ทริป ...") */
export const tripLabel = (name: string) => {
  const n = name.trim();
  return n.startsWith('ทริป') ? n : `ทริป ${n}`;
};

export const GROUP_HELP =
  'ค้านจดช่วยหารค่าใช้จ่ายในกลุ่มนี้ 🧾\n' +
  '1) ทุกคนกด "เข้าร่วม" ในการ์ดทริป (หรือพิมพ์ เข้าร่วม)\n' +
  '2) คนที่จ่ายพิมพ์ เช่น\n' +
  '   หมูกระทะ 1200 → หารทุกคนในทริป\n' +
  '   ค่าแท็กซี่ 300 @เพื่อน1 @เพื่อน2 → หารเฉพาะคนที่แท็ก + คนจ่าย\n' +
  '   ค่าเหล้า 500 @เพื่อน1 ไม่รวมเรา → คนจ่ายไม่ร่วมหาร\n' +
  '   หมูกระทะ 1200 หาร 4 → เช็กให้ว่าหาร 4 คนจริง\n' +
  '3) พิมพ์ "สรุป" ดูยอดทริป, "เคลียร์บิล" ดูว่าใครต้องโอนให้ใคร\n' +
  'ปิดทริป / เริ่มทริปใหม่ <ชื่อ> เมื่อจบทริป';

/** การ์ดเชิญเข้าร่วมทริป (FR-10) */
export function joinCard(tripName: string, memberCount: number, tripId: string, intro?: string): messagingApi.FlexMessage {
  const body: messagingApi.FlexComponent[] = [
    { type: 'text', text: 'หารค่าใช้จ่าย', size: 'xs', weight: 'bold', color: BLUE },
    { type: 'text', text: clip(tripLabel(tripName), 45), weight: 'bold', size: 'lg', wrap: true },
    {
      type: 'text',
      text: intro ?? 'กดเข้าร่วมเพื่อหารค่าใช้จ่ายในทริปนี้ คนจ่ายพิมพ์ เช่น "หมูกระทะ 1200" แล้วค้านจดหารให้',
      size: 'sm',
      color: GREY,
      wrap: true,
    },
    { type: 'text', text: `สมาชิกตอนนี้ ${memberCount} คน`, size: 'sm', wrap: true },
  ];
  return {
    type: 'flex',
    altText: `${clip(tripLabel(tripName), 45)} — กดเข้าร่วมเพื่อหารค่าใช้จ่าย`,
    contents: {
      type: 'bubble',
      size: 'kilo',
      body: { type: 'box', layout: 'vertical', spacing: 'sm', contents: body },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'primary',
            height: 'sm',
            color: BLUE,
            action: { type: 'postback', label: 'เข้าร่วม', data: encodePostback({ a: 'gjoin', id: tripId }), displayText: 'เข้าร่วม' },
          },
        ],
      },
    },
  };
}

/** การ์ดยืนยันค่าใช้จ่ายกลุ่ม (FR-11) มีปุ่มยกเลิก (กดได้เฉพาะคนจ่าย) */
export function expenseCard(r: Extract<ExpenseResult, { ok: true }>): messagingApi.FlexMessage {
  const equal = r.shares.every((s) => Math.abs(s.shareSatang - r.shares[0].shareSatang) <= 1);
  const per = r.shares[r.shares.length - 1].shareSatang;
  const names = r.shares.map((s) => s.member.name);
  const who = names.length <= 8 ? names.join(', ') : `${names.slice(0, 8).join(', ')} และอีก ${names.length - 8} คน`;
  return {
    type: 'flex',
    altText: clip(`${r.payer.name} จ่าย ${r.expense.note} ${baht(r.expense.amountSatang)} หาร ${r.shares.length} คน`, 400),
    contents: {
      type: 'bubble',
      size: 'kilo',
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          { type: 'text', text: 'ค่าใช้จ่ายกลุ่ม', size: 'xs', weight: 'bold', color: BLUE },
          { type: 'text', text: clip(r.expense.note, 50), weight: 'bold', wrap: true },
          { type: 'text', text: baht(r.expense.amountSatang), size: 'xl', weight: 'bold' },
          { type: 'text', text: `${clip(r.payer.name, 30)} จ่าย`, size: 'sm', wrap: true },
          {
            type: 'text',
            text: equal ? `หาร ${r.shares.length} คน คนละ ~${baht(per)}` : `หาร ${r.shares.length} คน`,
            size: 'sm',
            wrap: true,
          },
          { type: 'text', text: clip(who, 300), size: 'xs', color: GREY, wrap: true },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: {
              type: 'postback',
              label: 'ยกเลิก',
              data: encodePostback({ a: 'gundo', id: r.expense.id }),
              displayText: `ยกเลิก: ${clip(r.expense.note, 30)}`,
            },
          },
        ],
      },
    },
  };
}

/**
 * สรุปทริป: รวมเท่าไหร่ ใครจ่ายไปเท่าไหร่ ส่วนของใครเท่าไหร่ ได้คืน/ต้องจ่าย
 * ใช้ Flex แทนข้อความธรรมดา เพราะ LINE ทำตัวเลขอย่าง 2,166.68 ในข้อความเป็นลิงก์เบอร์โทร
 */
export function tripSummaryMessage(l: TripLedger): messagingApi.FlexMessage {
  const title = `${tripLabel(l.trip.name)}${l.trip.status === 'SETTLED' ? ' (ปิดแล้ว)' : ''}`;
  const head: messagingApi.FlexComponent[] = [
    { type: 'text', text: 'สรุปทริป', size: 'xs', weight: 'bold', color: BLUE },
    { type: 'text', text: clip(title, 50), weight: 'bold', size: 'lg', wrap: true },
    { type: 'text', text: baht(l.totalSatang), size: 'xl', weight: 'bold' },
    {
      type: 'text',
      text: `${l.expenseCount} รายการ · สมาชิก ${l.members.length} คน`,
      size: 'xs',
      color: GREY,
    },
  ];

  if (l.expenseCount === 0) {
    head.push({ type: 'text', text: 'ยังไม่มีค่าใช้จ่าย คนที่จ่ายพิมพ์ เช่น "หมูกระทะ 1200" ได้เลย', size: 'sm', wrap: true });
    return { type: 'flex', altText: `${title}: ยังไม่มีค่าใช้จ่าย`, contents: { type: 'bubble', body: { type: 'box', layout: 'vertical', spacing: 'sm', contents: head } } };
  }

  const sorted = [...l.stats].sort((a, b) => b.balanceSatang - a.balanceSatang);
  const rows: messagingApi.FlexComponent[] = sorted.slice(0, MAX_ROWS).flatMap((s) => {
    const [label, color] =
      s.balanceSatang > 0
        ? [`ได้คืน ${baht(s.balanceSatang)}`, GREEN]
        : s.balanceSatang < 0
          ? [`ต้องจ่าย ${baht(-s.balanceSatang)}`, RED]
          : ['เคลียร์แล้ว', GREY];
    const row: messagingApi.FlexComponent = {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: clip(s.member.name, 20), weight: 'bold', size: 'sm', flex: 4, wrap: true },
            { type: 'text', text: label, size: 'sm', weight: 'bold', color, align: 'end', flex: 5, wrap: true },
          ],
        },
        {
          type: 'text',
          text: `จ่ายไป ${formatSatang(s.paidSatang)} · ส่วนของตัวเอง ${formatSatang(s.shareSatang)}`,
          size: 'xs',
          color: GREY,
          wrap: true,
        },
      ],
    };
    return [{ type: 'separator' as const, margin: 'md' as const }, row];
  });
  if (sorted.length > MAX_ROWS) {
    rows.push({ type: 'text', text: `…และอีก ${sorted.length - MAX_ROWS} คน`, size: 'xs', color: GREY });
  }
  rows.push({ type: 'separator', margin: 'md' });
  rows.push({
    type: 'text',
    text: l.outstanding.length ? 'พิมพ์ "เคลียร์บิล" เพื่อดูว่าใครต้องโอนให้ใคร' : 'ทุกคนเคลียร์กันครบแล้ว 🎉',
    size: 'xs',
    color: GREY,
    wrap: true,
  });

  const alt = sorted
    .filter((s) => s.balanceSatang !== 0)
    .map((s) => `${s.member.name} ${s.balanceSatang > 0 ? 'ได้คืน' : 'ต้องจ่าย'} ${formatSatang(Math.abs(s.balanceSatang))}`)
    .join(', ');
  return {
    type: 'flex',
    altText: clip(`${title} รวม ${baht(l.totalSatang)}${alt ? ` — ${alt}` : ''}`, 400),
    contents: { type: 'bubble', body: { type: 'box', layout: 'vertical', spacing: 'sm', contents: [...head, ...rows] } },
  };
}

/** ผลเคลียร์บิล (FR-12): 1 แถว = 1 การโอน มีปุ่ม "จ่ายแล้ว" */
export function settleCard(tripName: string, transfers: PlannedTransfer[]): messagingApi.Message {
  if (transfers.length === 0) {
    return { type: 'text', text: `${tripLabel(tripName)}: ทุกคนเคลียร์กันครบแล้ว ไม่ต้องโอนเพิ่ม 🎉` };
  }
  const shown = transfers.slice(0, MAX_ROWS);
  const rows: messagingApi.FlexComponent[] = shown.flatMap((t, i) => {
    const row: messagingApi.FlexComponent = {
      type: 'box',
      layout: 'horizontal',
      spacing: 'sm',
      alignItems: 'center',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          flex: 5,
          contents: [
            { type: 'text', text: `${clip(t.from.name, 18)} → ${clip(t.to.name, 18)}`, size: 'sm', wrap: true },
            { type: 'text', text: baht(t.amountSatang), size: 'md', weight: 'bold', color: GREEN },
          ],
        },
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          flex: 3,
          action: {
            type: 'postback',
            label: 'จ่ายแล้ว',
            data: encodePostback({ a: 'gpaid', id: t.id }),
            displayText: `${clip(t.from.name, 20)} โอนให้ ${clip(t.to.name, 20)} ${baht(t.amountSatang)} แล้ว`,
          },
        },
      ],
    };
    return i === 0 ? [row] : [{ type: 'separator' as const }, row];
  });
  if (transfers.length > MAX_ROWS) {
    rows.push({ type: 'text', text: `…และอีก ${transfers.length - MAX_ROWS} รายการ`, size: 'xs', color: GREY });
  }
  const alt = transfers.map((t) => `${t.from.name}→${t.to.name} ${formatSatang(t.amountSatang)}`).join(', ');
  return {
    type: 'flex',
    altText: clip(`เคลียร์บิล: ${alt}`, 400),
    contents: {
      type: 'bubble',
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',
        contents: [
          { type: 'text', text: 'เคลียร์บิล', size: 'xs', weight: 'bold', color: BLUE },
          { type: 'text', text: clip(tripLabel(tripName), 45), weight: 'bold', wrap: true },
          { type: 'text', text: `โอนแค่ ${transfers.length} ครั้งก็ครบทุกคน`, size: 'xs', color: GREY, wrap: true },
          ...rows,
          { type: 'text', text: 'คนโอนหรือคนรับกด "จ่ายแล้ว" ได้', size: 'xxs', color: GREY, wrap: true },
        ],
      },
    },
  };
}
