import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { LineModule } from './line/line.module';
import { FinanceModule } from './finance/finance.module';
import { AiModule } from './ai/ai.module';
import { LiffApiModule } from './liff-api/liff-api.module';
import { StorageModule } from './storage/storage.module';
import { ReportsModule } from './reports/reports.module';
import { PrivacyModule } from './privacy/privacy.module';

@Controller()
class HealthController {
  @Get('health')
  health() {
    return { ok: true };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'] }),
    PrismaModule,
    AiModule,
    FinanceModule,
    LineModule,
    LiffApiModule,
    StorageModule,
    ReportsModule,
    PrivacyModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}