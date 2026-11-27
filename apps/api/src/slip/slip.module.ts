import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import path from 'node:path';
import { AiModule } from '../ai/ai.module';
import { FinanceModule } from '../finance/finance.module';
import { SlipService } from './slip.service';
import { LocalSlipStorage, SLIP_STORAGE } from './storage';

@Module({
  imports: [AiModule, FinanceModule],
  providers: [
    {
      provide: SLIP_STORAGE,
      inject: [ConfigService],
      // ตอนนี้เก็บในเครื่อง (apps/api/storage/slips) — ตอน deploy เปลี่ยนเป็น Cloud Storage ตรงนี้ที่เดียว
      useFactory: (config: ConfigService) =>
        new LocalSlipStorage(path.resolve(config.get<string>('SLIP_STORAGE_DIR') || 'storage/slips')),
    },
    SlipService,
  ],
  exports: [SlipService],
})
export class SlipModule {}
