import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AI_PROVIDER, AiProvider, CategoryOption } from './ai-provider.interface';
import { ParseResult } from './schemas';
import { StubAiProvider } from './stub.provider';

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

  private async logged<T>(task: string, input: string, fn: () => Promise<T>): Promise<T> {
    const started = Date.now();
    try {
      const out = await fn();
      await this.log(task, input, JSON.stringify(out), Date.now() - started, true);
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
