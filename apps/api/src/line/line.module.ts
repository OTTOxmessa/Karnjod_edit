import { Module } from '@nestjs/common';
import { LineController } from './line.controller';
import { LineService } from './line.service';
import { LineEventHandler } from './line-event.handler';
import { FinanceModule } from '../finance/finance.module';
import { AiModule } from '../ai/ai.module';
import { SlipModule } from '../slip/slip.module';

@Module({
  imports: [FinanceModule, AiModule, SlipModule],
  controllers: [LineController],
  providers: [LineService, LineEventHandler],
})
export class LineModule {}
