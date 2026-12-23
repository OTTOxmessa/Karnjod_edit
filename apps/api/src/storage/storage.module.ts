import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import path from 'node:path';
import { GcsObjectStorage } from './gcs-object.storage';
import { LocalObjectStorage } from './local-object.storage';
import { OBJECT_STORAGE } from './storage.interface';

@Global()
@Module({
  providers: [
    {
      provide: OBJECT_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const driver = (config.get<string>('STORAGE_DRIVER') || 'local').toLowerCase();
        if (driver === 'gcs') {
          return new GcsObjectStorage(config.get<string>('GCS_BUCKET') || '');
        }
        const localDir = config.get<string>('STORAGE_LOCAL_DIR') || 'storage';
        return new LocalObjectStorage(path.resolve(localDir));
      },
    },
  ],
  exports: [OBJECT_STORAGE],
})
export class StorageModule {}