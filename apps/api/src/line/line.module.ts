import { Module } from '@nestjs/common';
import { LineController } from './line.controller';
import { LineService } from './line.service';
import { LineEventHandler } from './line-event.handler';
import { FinanceModule } from '../finance/finance.module';
import { AiModule } from '../ai/ai.module';
import { SlipModule } from '../slip/slip.module';
import { GroupService } from '../group/group.service';
import { GroupEventHandler } from '../group/group-event.handler';

@Module({
  imports: [FinanceModule, AiModule, SlipModule],
  controllers: [LineController],
  providers: [LineService, LineEventHandler, GroupService, GroupEventHandler],
})
export class LineModule {}
