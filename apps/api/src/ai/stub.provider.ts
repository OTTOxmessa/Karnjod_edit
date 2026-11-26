import { Injectable, NotImplementedException } from '@nestjs/common';
import { AiProvider } from './ai-provider.interface';

/** ใช้เมื่อยังไม่ได้ตั้ง AI_API_KEY — ระบบยังทำงานได้ด้วย regex อย่างเดียว */
@Injectable()
export class StubAiProvider implements AiProvider {
  async parseTransactions(): Promise<never> {
    throw new NotImplementedException('AI is not configured (AI_API_KEY is empty)');
  }
  async readSlip(): Promise<never> {
    throw new NotImplementedException('AI is not configured (AI_API_KEY is empty)');
  }
}
