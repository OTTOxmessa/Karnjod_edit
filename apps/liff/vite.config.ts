import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envDir: '../../', // อ่าน VITE_* จาก .env ที่ root ของโปรเจกต์
  server: { port: 3001 },
});
