import jsQR from 'jsqr';
import sharp from 'sharp';

const MAX_SIDE = 1600; // พอให้ AI อ่านตัวหนังสือบนสลิปได้ และไม่เปลือง token

/** หมุนตาม EXIF + ย่อ + แปลงเป็น JPEG ก่อนเก็บและส่งให้ AI */
export async function prepareImage(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
}

/**
 * อ่าน QR บนสลิป — สลิปโอนเงินของธนาคารไทยมี QR ที่ไม่ซ้ำกันต่อรายการ
 * ใช้ข้อความใน QR ทั้งก้อนเป็นตัวกันบันทึกซ้ำ (FR-06) ไม่ต้องรู้รูปแบบของแต่ละธนาคาร
 */
export async function decodeQr(input: Buffer): Promise<string | null> {
  // ลองทั้งรูปเต็ม และขยายครึ่งล่าง (QR สลิปมักอยู่มุมล่าง ตัวเล็ก)
  for (const variant of ['full', 'bottom'] as const) {
    let img = sharp(input).rotate();
    if (variant === 'bottom') {
      const meta = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
      const { width, height } = meta.info;
      img = sharp(meta.data)
        .extract({ left: 0, top: Math.floor(height / 2), width, height: Math.ceil(height / 2) })
        .resize({ width: Math.min(width * 2, 2400) });
    } else {
      img = img.resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true });
    }
    const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const code = jsQR(new Uint8ClampedArray(data), info.width, info.height, { inversionAttempts: 'attemptBoth' });
    if (code?.data) return code.data.trim();
  }
  return null;
}
