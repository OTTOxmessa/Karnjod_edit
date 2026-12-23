import liff from '@line/liff';

export type LiffSession = {
  displayName: string;
  pictureUrl?: string;
  idToken: string;
};

/** เริ่ม LIFF แล้วคืน ID token สำหรับส่งให้ backend ตรวจ (NFR-02) */
export async function initLiff(): Promise<LiffSession | null> {
  if (import.meta.env.VITE_DEV_BYPASS === 'true') {
    return { displayName: 'โหมดทดสอบ (Dev)', idToken: 'dev' };
  }

  const liffId = import.meta.env.VITE_LIFF_ID;
  if (!liffId) throw new Error('ยังไม่ได้ตั้งค่า VITE_LIFF_ID');

  await liff.init({ liffId });
  if (!liff.isLoggedIn()) {
    liff.login();
    return null;
  }

  const profile = await liff.getProfile();
  const idToken = liff.getIDToken();
  if (!idToken) {
    throw new Error('ไม่ได้รับ ID Token — ตรวจสอบว่าเปิด Scope "openid" ใน LINE Console แล้ว');
  }

  return {
    displayName: profile.displayName,
    pictureUrl: profile.pictureUrl,
    idToken,
  };
}


/** เปิดลิงก์ดาวน์โหลดไฟล์ให้ทำงานได้ทั้งในแอป LINE (external browser) และเบราว์เซอร์ปกติ */
export function openDownloadUrl(relativeOrAbsoluteUrl: string) {
  const fullUrl = relativeOrAbsoluteUrl.startsWith('http')
    ? relativeOrAbsoluteUrl
    : `${window.location.origin}${relativeOrAbsoluteUrl}`;

  if (import.meta.env.VITE_DEV_BYPASS !== 'true' && liff.isInClient()) {
    liff.openWindow({ url: fullUrl, external: true });
    return;
  }
  window.open(fullUrl, '_blank', 'noopener,noreferrer');
}