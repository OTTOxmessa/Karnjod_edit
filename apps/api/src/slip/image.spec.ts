import QRCode from 'qrcode';
import sharp from 'sharp';
import { decodeQr, prepareImage } from './image';

/** สร้างรูปจำลองสลิป: พื้นขาว + QR เล็กๆ มุมขวาล่าง */
async function fakeSlip(payload: string): Promise<Buffer> {
  const qr = await QRCode.toBuffer(payload, { width: 180, margin: 2 });
  return sharp({ create: { width: 800, height: 1400, channels: 3, background: '#ffffff' } })
    .composite([{ input: qr, left: 580, top: 1180 }])
    .png()
    .toBuffer();
}

describe('slip image', () => {
  it('อ่าน QR จากรูปสลิปได้', async () => {
    const payload = '0046000600000101030140225202611270931AB12CD34EF5102TH91049C3A';
    expect(await decodeQr(await fakeSlip(payload))).toBe(payload);
  });

  it('รูปที่ไม่มี QR คืน null', async () => {
    const blank = await sharp({ create: { width: 400, height: 600, channels: 3, background: '#eeeeee' } }).png().toBuffer();
    expect(await decodeQr(blank)).toBeNull();
  });

  it('ย่อรูปใหญ่ให้ด้านยาวไม่เกิน 1600 และเป็น JPEG', async () => {
    const big = await sharp({ create: { width: 3000, height: 4000, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const out = await prepareImage(big);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('jpeg');
    expect(Math.max(meta.width!, meta.height!)).toBe(1600);
  });
});
