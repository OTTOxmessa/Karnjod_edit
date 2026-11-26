import { Injectable, Logger } from '@nestjs/common';
import { webhook } from '@line/bot-sdk';
import { LineService } from './line.service';
import { TransactionService } from '../finance/transaction.service';
import { quickParse } from '../finance/quick-parser';
import { formatSatang } from '../finance/money';
import { draftsFromAi, TxDraft } from '../finance/from-ai';
import { AiService, isQuotaError } from '../ai/ai.service';
import { isTransientError } from '../ai/retry';

const WELCOME =
  'สวัสดี! ค้านจดช่วยจดรายรับรายจ่ายให้\n' +
  'ลองพิมพ์: กาแฟ 65\n' +
  'หรือหลายรายการ: ข้าว 50 น้ำ 15 ค่ารถ 30\n' +
  'หรือพิมพ์เป็นประโยคก็ได้: เมื่อวานกินข้าวกับแม่ไป 300\n' +
  'พิมพ์ "สรุป" เพื่อดูยอดเดือนนี้';

@Injectable()
export class LineEventHandler {
  private readonly logger = new Logger(LineEventHandler.name);

  constructor(
    private readonly line: LineService,
    private readonly tx: TransactionService,
    private readonly ai: AiService,
  ) {}

  async handle(event: webhook.Event): Promise<void> {
    const userId = event.source?.type === 'user' ? event.source.userId : undefined;

    if (event.type === 'follow' && userId) {
      await this.tx.upsertUser(userId);
      await this.line.replyText(event.replyToken, WELCOME);
      return;
    }

    if (event.type === 'message' && event.message.type === 'text' && userId) {
      const text = event.message.text.trim();
      const replyToken = event.replyToken!;

      if (text === 'สรุป') {
        const t = await this.tx.monthTotals(userId);
        await this.line.replyText(
          replyToken,
          `เดือนนี้\nรายรับ ${formatSatang(t.incomeSatang)} บาท\nรายจ่าย ${formatSatang(t.expenseSatang)} บาท`,
        );
        return;
      }

      // ชั้นที่ 1: regex (เร็ว ฟรี) → ชั้นที่ 2: AI เมื่อ regex อ่านไม่ออก
      let items: TxDraft[] | null = quickParse(text);
      const needAi =
        !items || (this.ai.enabled && !(await this.tx.regexIsConfident(userId, items)));
      if (needAi) {
        const ai = await this.parseWithAi(userId, text);
        if ('items' in ai) {
          items = ai.items;
        } else if (!(ai.failed && items)) {
          // AI ล่มแต่ regex อ่านได้ → ใช้ผล regex ไปก่อน ไม่อย่างนั้นตอบข้อความกลับ
          await this.line.replyText(replyToken, ai.reply);
          return;
        }
      }
      if (!items) return;

      const saved = await this.tx.recordFromText(userId, items);
      const lines = saved.map(
        (i) =>
          `${i.type === 'INCOME' ? '+' : '-'} ${i.note} ${formatSatang(i.amountSatang)} บาท (${i.categoryName})`,
      );
      await this.line.replyText(replyToken, `บันทึกแล้ว\n${lines.join('\n')}`);
    }
  }

  /** รายการที่ AI แปลงได้ หรือข้อความตอบกลับ (failed = AI ล่ม/โควตาเต็ม) */
  private async parseWithAi(
    userId: string,
    text: string,
  ): Promise<{ items: TxDraft[] } | { reply: string; failed: boolean }> {
    const hint = 'ลองพิมพ์แบบ "กาแฟ 65" นะ';
    if (!this.ai.enabled) return { reply: `ยังอ่านข้อความนี้ไม่ออก ${hint}`, failed: true };

    await this.line.showLoading(userId).catch(() => undefined); // จุดกำลังพิมพ์ระหว่างรอ AI
    try {
      const categories = await this.tx.categoryOptions(userId);
      const result = await this.ai.parseTransactions(text, categories);
      const drafts = draftsFromAi(result);
      if (drafts.length > 0) return { items: drafts };
      return {
        reply: result.needsClarification ?? `ไม่เจอรายการรายรับรายจ่ายในข้อความนี้ ${hint}`,
        failed: false,
      };
    } catch (err) {
      this.logger.error(`AI parse failed: ${(err as Error)?.message ?? err}`);
      const reply = isQuotaError(err)
        ? `วันนี้ AI ใช้ครบโควตาแล้ว ${hint}`
        : isTransientError(err)
          ? 'ตอนนี้ AI มีคนใช้เยอะ ลองส่งใหม่อีกครั้งในอีกสักครู่นะ'
          : `ตอนนี้ AI ขัดข้อง ${hint}`;
      return { reply, failed: true };
    }
  }
}
