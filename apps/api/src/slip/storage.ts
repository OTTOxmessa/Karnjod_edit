import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const SLIP_STORAGE = Symbol('SLIP_STORAGE');

/** ที่เก็บรูปสลิป — สลับเป็น Google Cloud Storage ได้ตอน deploy โดยไม่ต้องแก้ส่วนอื่น */
export interface SlipStorage {
  save(userId: string, data: Buffer, ext: string): Promise<string>;
  read(key: string): Promise<Buffer>;
}

/** เก็บในโฟลเดอร์บนเครื่อง (ใช้ระหว่างพัฒนา) — โฟลเดอร์นี้อยู่ใน .gitignore */
export class LocalSlipStorage implements SlipStorage {
  constructor(private readonly root: string) {}

  async save(userId: string, data: Buffer, ext: string): Promise<string> {
    const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    const key = `${safeUser}/${randomUUID()}.${ext}`;
    const file = path.join(this.root, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
    return key;
  }

  async read(key: string): Promise<Buffer> {
    const file = path.resolve(this.root, key);
    if (!file.startsWith(path.resolve(this.root) + path.sep)) throw new Error('invalid key'); // กัน ../
    return readFile(file);
  }
}
