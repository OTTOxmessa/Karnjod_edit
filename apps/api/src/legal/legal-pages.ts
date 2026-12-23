export const PRIVACY_POLICY_VERSION = '2026-12';

const baseStyle = `
  body { font-family: system-ui, -apple-system, 'Noto Sans Thai', sans-serif; line-height: 1.7;
         max-width: 720px; margin: 0 auto; padding: 24px 18px 48px; color: #1e293b; background: #f8fafc; }
  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 22px; }
  h1 { color: #0f766e; font-size: 1.45rem; margin-top: 0; }
  h2 { font-size: 1.05rem; margin-top: 20px; color: #0f172a; }
  li { margin-bottom: 6px; }
  .meta { color: #64748b; font-size: 0.9rem; margin-bottom: 18px; }
`;

export function renderPrivacyHtml(): string {
  return `<!doctype html>
<html lang="th"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>นโยบายความเป็นส่วนตัว — Karnjod</title><style>${baseStyle}</style></head>
<body><div class="card">
  <h1>นโยบายความเป็นส่วนตัว (Privacy Policy)</h1>
  <div class="meta">แอปพลิเคชัน: Karnjod · เวอร์ชัน ${PRIVACY_POLICY_VERSION}</div>

  <h2>1. ข้อมูลที่เราจัดเก็บ</h2>
  <ul>
    <li>ข้อมูลบัญชี LINE: User ID และชื่อที่แสดง (Display Name)</li>
    <li>ข้อมูลการเงินที่ท่านบันทึก: รายรับ-รายจ่าย, หมวดหมู่, งบประมาณรายเดือน, รูปภาพสลิปโอนเงินที่ส่งให้บอท</li>
    <li>ข้อมูลการใช้งานเพิ่มเติม: เทมเพลตและประวัติไฟล์รายงาน (PDF/Excel/CSV), ข้อมูลการหารบิลในกลุ่ม</li>
  </ul>

  <h2>2. วัตถุประสงค์และการประมวลผล</h2>
  <ul>
    <li>เพื่อบันทึก จัดหมวดหมู่ สรุปผลรายรับ-รายจ่าย แจ้งเตือนงบประมาณ และออกไฟล์รายงานตามคำขอของท่าน</li>
    <li>ข้อความและรูปสลิปอาจถูกส่งต่อไปยังผู้ให้บริการภายนอก (เช่น Google Gemini API) เพื่อช่วยแยกแยะรายการและให้คำแนะนำด้านการเงิน และเชื่อมต่อผ่าน LINE Messaging API / LIFF</li>
  </ul>

  <h2>3. การเก็บรักษาและความปลอดภัย</h2>
  <ul>
    <li>ข้อมูลจัดเก็บบนฐานข้อมูล PostgreSQL (Neon) และพื้นที่จัดเก็บไฟล์ของเซิร์ฟเวอร์ที่มีการควบคุมสิทธิ์เข้าถึง</li>
    <li>ลิงก์ดาวน์โหลดไฟล์รายงานใช้โทเคนลงนามที่มีอายุจำกัด</li>
  </ul>

  <h2>4. สิทธิของเจ้าของข้อมูล (PDPA)</h2>
  <ul>
    <li><strong>สิทธิเข้าถึงและขอรับข้อมูล:</strong> ดูและส่งออกรายการทั้งหมดเป็น PDF, Excel หรือ CSV ได้ตลอดเวลาในหน้า LIFF แท็บ "รายงาน"</li>
    <li><strong>สิทธิแก้ไข:</strong> แก้ไขหรือลบรายรายการได้ทันทีในแท็บ "รายการ"</li>
    <li><strong>สิทธิขอลบข้อมูลทั้งหมด:</strong> กดปุ่มไอคอนตั้งค่า (⚙️) มุมขวาบนของหน้า LIFF แล้วเลือก "ลบข้อมูลบัญชีทั้งหมด" ระบบจะลบรายการ สลิป งบประมาณ เทมเพลต รายงาน และไฟล์ที่เกี่ยวข้องทันที (หากท่านมีประวัติหารบิลร่วมกับผู้อื่นในกลุ่ม ระบบจะปกปิดตัวตนแทนการลบแถวกลาง เพื่อไม่ให้ยอดบิลของสมาชิกคนอื่นคลาดเคลื่อน)</li>
  </ul>

  <h2>5. ติดต่อผู้ดูแลระบบ</h2>
  <p>หากมีข้อสงสัยหรือต้องการให้ช่วยดำเนินการเกี่ยวกับข้อมูลส่วนบุคคล กรุณาติดต่อผู้ดูแลระบบของ Karnjod (ระบุชื่อ/อีเมลผู้ดูแลได้ที่นี่)</p>
</div></body></html>`;
}

export function renderTermsHtml(): string {
  return `<!doctype html>
<html lang="th"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>ข้อกำหนดการใช้งาน — Karnjod</title><style>${baseStyle}</style></head>
<body><div class="card">
  <h1>ข้อกำหนดการใช้งาน (Terms of Use)</h1>
  <div class="meta">แอปพลิเคชัน: Karnjod · เวอร์ชัน ${PRIVACY_POLICY_VERSION}</div>

  <h2>1. ลักษณะบริการ</h2>
  <p>Karnjod เป็นผู้ช่วยบันทึกรายรับ-รายจ่ายส่วนบุคคลและหารบิลกลุ่มผ่าน LINE ไม่ใช่บริการธนาคาร หรือคำแนะนำทางการเงิน/ภาษีจากผู้เชี่ยวชาญ</p>

  <h2>2. ความถูกต้องของข้อมูล AI</h2>
  <p>การอ่านข้อความและการสแกนสลิปด้วย AI อาจมีความคลาดเคลื่อนได้ ผู้ใช้งานควรตรวจสอบยอดเงิน วันที่ และหมวดหมู่ก่อนยืนยันหรือใช้เอกสารรายงาน</p>

  <h2>3. การใช้งานที่เหมาะสม</h2>
  <p>กรุณาไม่ส่งข้อมูลที่มีความลับระดับสูงเกินความจำเป็น (เช่น รหัสผ่าน เลขบัตรประชาชน หรือข้อมูลบัตรเครดิตเต็ม) เข้ามาในแชท</p>

  <h2>4. การเปลี่ยนแปลงหรือยุติการให้บริการ</h2>
  <p>ผู้ดูแลขอสงวนสิทธิ์ในการปรับปรุงข้อกำหนดหรือระงับบริการชั่วคราวเพื่อการดูแลระบบ โดยผู้ใช้งานสามารถส่งออกข้อมูลเก็บไว้ได้ตลอดเวลา</p>
</div></body></html>`;
}