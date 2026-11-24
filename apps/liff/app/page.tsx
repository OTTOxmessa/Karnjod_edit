'use client';

import { useEffect, useState } from 'react';
import { initLiff } from '../lib/liff';

export default function Home() {
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initLiff()
      .then((r) => r && setName(r.profile.displayName))
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p>เปิด LIFF ไม่สำเร็จ: {error}</p>;
  if (!name) return <p>กำลังโหลด…</p>;

  return (
    <main>
      <h1>สวัสดี {name}</h1>
      {/* TODO สัปดาห์ 5: ดึง /api/transactions แล้ววาดกราฟด้วย Recharts (FR-14, FR-15) */}
      <p>Dashboard รายรับรายจ่ายจะอยู่ตรงนี้</p>
    </main>
  );
}
