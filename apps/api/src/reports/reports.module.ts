import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { AiModule } from '../ai/ai.module';
import { LiffApiModule } from '../liff-api/liff-api.module';
import { ReportsController, ReportsDownloadController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [PrismaModule, StorageModule, AiModule, LiffApiModule],
  controllers: [ReportsController, ReportsDownloadController],
  providers: [ReportsService],
})
export class ReportsModule {}