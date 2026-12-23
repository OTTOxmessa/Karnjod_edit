import { ObjectStorage, PutObjectInput } from './storage.interface';

/**
 * Adapter สำหรับ Google Cloud Storage (ใช้เมื่อตั้ง STORAGE_DRIVER=gcs)
 * ตอนขึ้น Cloud ให้ติดตั้ง `@google-cloud/storage` แล้วเติมโค้ดเชื่อมต่อ bucket ที่นี่ที่เดียว
 */
export class GcsObjectStorage implements ObjectStorage {
  constructor(private readonly bucketName: string) {
    if (!bucketName) {
      throw new Error('GCS_BUCKET is required when STORAGE_DRIVER=gcs');
    }
  }

  async put(_input: PutObjectInput): Promise<string> {
    throw new Error(`GcsObjectStorage.put() not wired yet (bucket=${this.bucketName})`);
  }

  async get(_key: string): Promise<Buffer> {
    throw new Error(`GcsObjectStorage.get() not wired yet (bucket=${this.bucketName})`);
  }

  async delete(_key: string): Promise<void> {
    throw new Error(`GcsObjectStorage.delete() not wired yet (bucket=${this.bucketName})`);
  }

  async getDownloadUrl(_key: string, _expiresInSeconds = 900): Promise<string> {
    throw new Error(`GcsObjectStorage.getDownloadUrl() not wired yet (bucket=${this.bucketName})`);
  }
}