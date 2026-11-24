import liff from '@line/liff';

/** เริ่ม LIFF แล้วคืน ID token สำหรับส่งให้ backend ตรวจ (NFR-02) */
export async function initLiff() {
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  if (!liffId) throw new Error('NEXT_PUBLIC_LIFF_ID is not set');
  await liff.init({ liffId });
  if (!liff.isLoggedIn()) {
    liff.login();
    return null;
  }
  const profile = await liff.getProfile();
  return { profile, idToken: liff.getIDToken() };
}
