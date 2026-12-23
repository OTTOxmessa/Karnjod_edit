import fs from 'node:fs/promises';
import path from 'node:path';
import { ObjectStorage, PutObjectInput } from './storage.interface';

export class LocalObjectStorage implements ObjectStorage {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolveSafePath(key: string): string {
    const normalizedKey = key.replace(/\\/g, '/').replace(/^\/+/, '');
    const fullPath = path.resolve(this.rootDir, normalizedKey);
    const relative = path.relative(this.rootDir, fullPath);

    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error(`Invalid storage key: ${key}`);
    }
    return fullPath;
  }

  async put({ key, body }: PutObjectInput): Promise<string> {
    const targetPath = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, body);
    return key;
  }

  async get(key: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(key);
    return fs.readFile(targetPath);
  }

  async delete(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.unlink(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }

  async getDownloadUrl(key: string): Promise<string> {
    // ใน Phase 4 จะ map เป็น signed API route เช่น /files/download?token=...
    return `/storage/local/${encodeURIComponent(key)}`;
  }
}