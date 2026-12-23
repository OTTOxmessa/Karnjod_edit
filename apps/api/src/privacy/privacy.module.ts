import { Module } from '@nestjs/common';
import { LiffApiModule } from '../liff-api/liff-api.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrivacyController } from './privacy.controller';
import { PrivacyService } from './privacy.service';

@Module({
  imports: [PrismaModule, LiffApiModule],
  controllers: [PrivacyController],
  providers: [PrivacyService],
})
export class PrivacyModule {}