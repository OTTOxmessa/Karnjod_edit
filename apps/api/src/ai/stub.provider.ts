import { Injectable, NotImplementedException } from '@nestjs/common';
import { AiProvider } from './ai-provider.interface';

/** ใช้เมื่อยังไม่ได้ตั้ง AI_API_KEY — ระบบยังทำงานได้ด้วย regex อย่างเดียว */
@Injectable()
export class StubAiProvider implements AiProvider {
  private fail(): never {
    throw new NotImplementedException('AI is not configured (AI_API_KEY is empty)');
  }
  async parseTransactions(): Promise<never> {
    this.fail();
  }
  async readSlip(): Promise<never> {
    this.fail();
  }
  async answerWithTools(): Promise<never> {
    this.fail();
  }
  async writeText(): Promise<never> {
    this.fail();
  }
}
