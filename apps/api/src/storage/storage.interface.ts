export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface PutObjectInput {
  /** คีย์แบบ relative เสมอ เช่น "slips/u123/abc.jpg" หรือ "reports/u123/2026-12.pdf" */
  key: string;
  body: Buffer;
  contentType: string;
}

export interface ObjectStorage {
  put(input: PutObjectInput): Promise<string>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  /** สร้างลิงก์ดาวน์โหลดแบบมีวันหมดอายุ (บน local จะคืนเป็น key หรือ API path สำหรับ Phase 4) */
  getDownloadUrl(key: string, expiresInSeconds?: number): Promise<string>;
}