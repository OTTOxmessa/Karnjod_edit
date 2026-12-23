import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { LiffApiController } from './liff-api.controller';
import { LiffApiService } from './liff-api.service';
import { LiffAuthGuard } from './liff-auth.guard';

@Module({
  imports: [PrismaModule],
  controllers: [LiffApiController],
  providers: [LiffApiService, LiffAuthGuard],
  exports: [LiffAuthGuard],
})
export class LiffApiModule {}