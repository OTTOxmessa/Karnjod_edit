import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AI_PROVIDER, AiProvider, CategoryOption, ToolDef, ToolExecutor } from './ai-provider.interface';
import { ParseResult, SlipData } from './schemas';
import { StubAiProvider } from './stub.provider';

const TIP_SYSTEM = `คุณคือ "ค้านจด" ผู้ช่วยการเงินที่เป็นกันเอง
อ่านสรุปรายรับรายจ่ายของเดือนนี้ แล้วเขียนคำแนะนำสั้นๆ 2–3 ประโยคเป็นภาษาไทย
- อ้างอิงเฉพาะตัวเลขที่ให้มา ห้ามคำนวณหรือแต่งตัวเลขใหม่
- ชมเมื่อทำได้ดี เตือนเบาๆ เมื่อหมวดไหนสูง ไม่ใช้ markdown`;

/** ทางเข้าเดียวของ AI ในแอป: เรียก provider + บันทึก AiLog ทุกครั้ง (ใช้ดูว่า AI พลาดตรงไหน) */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    private readonly prisma: PrismaService,
  ) {}

  get enabled(): boolean {
    return !(this.provider instanceof StubAiProvider);
  }

  parseTransactions(text: string, categories: CategoryOption[]): Promise<ParseResult> {
    return this.logged('parse', text, () => this.provider.parseTransactions(text, categories));
  }

  readSlip(image: Buffer, mimeType: string, categories: CategoryOption[]): Promise<SlipData> {
    return this.logged('slip', `image ${image.length} bytes`, () =>
      this.provider.readSlip(image, mimeType, categories),
    );
  }

  answer(system: string, question: string, tools: ToolDef[], execute: ToolExecutor): Promise<string> {
    const calls: string[] = [];
    const tracked: ToolExecutor = async (name, args) => {
      calls.push(`${name}(${JSON.stringify(args)})`);
      return execute(name, args);
    };
    return this.logged('answer', question, async () => {
      const text = await this.provider.answerWithTools(system, question, tools, tracked);
      this.logger.log(`answer used tools: ${calls.join(', ') || 'none'}`);
      return text;
    });
  }

  summaryTip(summaryText: string): Promise<string> {
    return this.logged('summary', summaryText, () => this.provider.writeText(TIP_SYSTEM, summaryText));
  }

  private async logged<T>(task: string, input: string, fn: () => Promise<T>): Promise<T> {
    const started = Date.now();
    try {
      const out = await fn();
      await this.log(task, input, typeof out === 'string' ? out : JSON.stringify(out), Date.now() - started, true);
      return out;
    } catch (err) {
      await this.log(task, input, String(err), Date.now() - started, false);
      throw err;
    }
  }

  private async log(task: string, input: string, output: string, latencyMs: number, ok: boolean) {
    try {
      await this.prisma.aiLog.create({ data: { task, input, output, latencyMs, ok } });
    } catch (e) {
      this.logger.warn(`could not write AiLog: ${e}`); // log พังต้องไม่ทำให้บอทพัง
    }
  }
}

/** error จากโควตาเต็ม (free tier) — ให้บอทตอบอีกแบบ */
export function isQuotaError(err: unknown): boolean {
  const s = String((err as { message?: string })?.message ?? err);
  return s.includes('429') || s.includes('RESOURCE_EXHAUSTED');
}
