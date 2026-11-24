import { Injectable, NotImplementedException } from '@nestjs/common';
import { AiProvider } from './ai-provider.interface';

/** ตัวสำรองระหว่างยังไม่ต่อ AI จริง (สัปดาห์ 2 จะแทนด้วย provider จริง) */
@Injectable()
export class StubAiProvider implements AiProvider {
  async parseTransactions(): Promise<never> {
    throw new NotImplementedException('AI parsing is not connected yet');
  }
  async readSlip(): Promise<never> {
    throw new NotImplementedException('Slip reading is not connected yet');
  }
}
