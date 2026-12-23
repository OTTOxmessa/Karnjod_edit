import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import sharp from 'sharp';

/** โหลดตัวแปรจาก .env ที่ root (รองรับทั้งรันจาก root หรือจาก apps/api) */
function loadRootEnv() {
  const candidates = [
    join(process.cwd(), '.env'),
    join(process.cwd(), '..', '..', '.env'),
  ];
  const envPath = candidates.find((p) => existsSync(p));
  if (!envPath) return;

  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function buildRichMenuSvg(): string {
  const W = 2500;
  const H = 1686;
  const cellW = 833;
  const cellH = 843;

  type Tile = {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    sub: string;
    accent: string;
    icon: string;
  };

  const tiles: Tile[] = [
    {
      x: 0,
      y: 0,
      w: cellW,
      h: cellH,
      title: 'แดชบอร์ด',
      sub: 'กราฟภาพรวมรายเดือน',
      accent: '#0F766E',
      icon: `
        <rect x="-78" y="-10" width="38" height="80" rx="8" fill="#0F766E"/>
        <rect x="-19" y="-58" width="38" height="128" rx="8" fill="#14B8A6"/>
        <rect x="40" y="-32" width="38" height="102" rx="8" fill="#0F766E"/>
      `,
    },
    {
      x: 833,
      y: 0,
      w: 834,
      h: cellH,
      title: 'รายการทั้งหมด',
      sub: 'ค้นหา · แก้ไข · เพิ่มรายการ',
      accent: '#0284C7',
      icon: `
        <rect x="-72" y="-66" width="144" height="140" rx="18" fill="none" stroke="#0284C7" stroke-width="14"/>
        <line x1="-38" y1="-22" x2="38" y2="-22" stroke="#0284C7" stroke-width="14" stroke-linecap="round"/>
        <line x1="-38" y1="12" x2="38" y2="12" stroke="#0284C7" stroke-width="14" stroke-linecap="round"/>
        <line x1="-38" y1="44" x2="12" y2="44" stroke="#0284C7" stroke-width="14" stroke-linecap="round"/>
      `,
    },
    {
      x: 1667,
      y: 0,
      w: cellW,
      h: cellH,
      title: 'ตั้งงบประมาณ',
      sub: 'คุมวงเงินรายหมวด',
      accent: '#D97706',
      icon: `
        <circle cx="0" cy="4" r="70" fill="none" stroke="#D97706" stroke-width="14"/>
        <circle cx="0" cy="4" r="38" fill="none" stroke="#F59E0B" stroke-width="14"/>
        <circle cx="0" cy="4" r="14" fill="#D97706"/>
      `,
    },
    {
      x: 0,
      y: 843,
      w: cellW,
      h: cellH,
      title: 'สรุปเดือนนี้',
      sub: 'ยอดรวม + คำแนะนำ AI',
      accent: '#16A34A',
      icon: `
        <polyline points="-76,56 -24,6 16,34 74,-44" fill="none" stroke="#16A34A" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="34,-44 74,-44 74,-4" fill="none" stroke="#16A34A" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
      `,
    },
    {
      x: 833,
      y: 843,
      w: 834,
      h: cellH,
      title: 'ถามผู้ช่วย AI',
      sub: 'เช็กยอดค่าใช้จ่ายทันใจ',
      accent: '#7C3AED',
      icon: `
        <rect x="-78" y="-56" width="156" height="108" rx="28" fill="none" stroke="#7C3AED" stroke-width="14"/>
        <polygon points="-24,52 -52,82 -4,52" fill="#7C3AED"/>
        <circle cx="-30" cy="-2" r="10" fill="#7C3AED"/>
        <circle cx="0" cy="-2" r="10" fill="#7C3AED"/>
        <circle cx="30" cy="-2" r="10" fill="#7C3AED"/>
      `,
    },
    {
      x: 1667,
      y: 843,
      w: cellW,
      h: cellH,
      title: 'วิธีใช้งาน',
      sub: 'พิมพ์จด · ส่งสลิป · คู่มือ',
      accent: '#475569',
      icon: `
        <circle cx="0" cy="4" r="70" fill="none" stroke="#475569" stroke-width="14"/>
        <text x="0" y="34" text-anchor="middle" font-size="92" font-weight="700" fill="#475569" font-family="Tahoma, sans-serif">?</text>
      `,
    },
  ];

  const blocks = tiles
    .map((t) => {
      const cx = t.x + t.w / 2;
      const cy = t.y + t.h / 2;
      return `
        <g>
          <rect x="${t.x + 28}" y="${t.y + 28}" width="${t.w - 56}" height="${t.h - 56}" rx="40" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="6"/>
          <circle cx="${cx}" cy="${cy - 110}" r="130" fill="${t.accent}" fill-opacity="0.10"/>
          <g transform="translate(${cx}, ${cy - 110})">${t.icon}</g>
          <text x="${cx}" y="${cy + 125}" text-anchor="middle" font-size="68" font-weight="700" fill="#0F172A" font-family="Tahoma, Leelawadee UI, sans-serif">${t.title}</text>
          <text x="${cx}" y="${cy + 205}" text-anchor="middle" font-size="40" fill="#64748B" font-family="Tahoma, Leelawadee UI, sans-serif">${t.sub}</text>
        </g>
      `;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#F1F5F9"/>
    ${blocks}
  </svg>`;
}

async function main() {
  loadRootEnv();
  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const liffId = process.env.VITE_LIFF_ID;

  if (!accessToken) throw new Error('Missing LINE_CHANNEL_ACCESS_TOKEN in .env');
  if (!liffId) throw new Error('Missing VITE_LIFF_ID in .env');

  const liffBase = `https://liff.line.me/${liffId}`;

  const menuBody = {
    size: { width: 2500, height: 1686 },
    selected: true,
    name: 'Karnjod Main Menu v1',
    chatBarText: 'เมนู Karnjod',
    areas: [
      {
        bounds: { x: 0, y: 0, width: 833, height: 843 },
        action: { type: 'uri', label: 'แดชบอร์ด', uri: liffBase },
      },
      {
        bounds: { x: 833, y: 0, width: 834, height: 843 },
        action: { type: 'uri', label: 'รายการทั้งหมด', uri: `${liffBase}?tab=transactions` },
      },
      {
        bounds: { x: 1667, y: 0, width: 833, height: 843 },
        action: { type: 'uri', label: 'ตั้งงบประมาณ', uri: `${liffBase}?tab=budgets` },
      },
      {
        bounds: { x: 0, y: 843, width: 833, height: 843 },
        action: { type: 'message', label: 'สรุปเดือนนี้', text: 'สรุป' },
      },
      {
        bounds: { x: 833, y: 843, width: 834, height: 843 },
        action: { type: 'message', label: 'ถามผู้ช่วย AI', text: 'เดือนนี้ใช้จ่ายไปเท่าไหร่แล้ว' },
      },
      {
        bounds: { x: 1667, y: 843, width: 833, height: 843 },
        action: { type: 'message', label: 'วิธีใช้งาน', text: 'วิธีใช้' },
      },
    ],
  };

  // 1. สร้างโครง Rich Menu
  const createRes = await fetch('https://api.line.me/v2/bot/richmenu', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(menuBody),
  });
  if (!createRes.ok) {
    throw new Error(`Create Rich Menu failed (${createRes.status}): ${await createRes.text()}`);
  }
  const { richMenuId } = (await createRes.json()) as { richMenuId: string };
  console.log('1) Created Rich Menu:', richMenuId);

  // 2. แปลง SVG เป็น PNG แล้วอัปโหลด
  const pngBuffer = await sharp(Buffer.from(buildRichMenuSvg())).png({ compressionLevel: 9 }).toBuffer();
  const uploadRes = await fetch(`https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'image/png',
    },
    body: new Uint8Array(pngBuffer),
  });
  if (!uploadRes.ok) {
    throw new Error(`Upload Rich Menu image failed (${uploadRes.status}): ${await uploadRes.text()}`);
  }
  console.log('2) Uploaded PNG image:', pngBuffer.byteLength, 'bytes');

  // 3. ตั้งเป็น Default Rich Menu สำหรับผู้ใช้ทุกคน
  const defaultRes = await fetch(`https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!defaultRes.ok) {
    throw new Error(`Set default Rich Menu failed (${defaultRes.status}): ${await defaultRes.text()}`);
  }
  console.log('3) Set as default Rich Menu successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});