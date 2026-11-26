import { Injectable } from '@nestjs/common';
import { webhook } from '@line/bot-sdk';
import { LineService } from './line.service';
import { TransactionService } from '../finance/transaction.service';
import { quickParse } from '../finance/quick-parser';
import { formatSatang } from '../finance/money';
import { draftsFromAi, TxDraft } from '../finance/from-ai';
import { AiService, isQuotaError } from '../ai/ai.service';

const WELCOME =
  'สวัสดี! ค้านจดช่วยจดรายรับรายจ่ายให้\n' +
  'ลองพิมพ์: กาแฟ 65\n' +
  'หรือหลายรายการ: ข้าว 50 น้ำ 15 ค่ารถ 30\n' +
  'หรือพิมพ์เป็นประโยคก็ได้: เมื่อวานกินข้าวกับแม่ไป 300\n' +
  'พิมพ์ "สรุป" เพื่อดูยอดเดือนนี้';

@Injectable()
export class LineEventHandler {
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
      if (!items) {
        const fallback = await this.parseWithAi(userId, text);
        if (typeof fallback === 'string') {
          await this.line.replyText(replyToken, fallback);
          return;
        }
        items = fallback;
      }

      const saved = await this.tx.recordFromText(userId, items);
      const lines = saved.map(
        (i) =>
          `${i.type === 'INCOME' ? '+' : '-'} ${i.note} ${formatSatang(i.amountSatang)} บาท (${i.categoryName})`,
      );
      await this.line.replyText(replyToken, `บันทึกแล้ว\n${lines.join('\n')}`);
    }
  }

  /** คืนรายการที่ AI แปลงได้ หรือข้อความที่จะตอบผู้ใช้เมื่อแปลงไม่ได้ */
  private async parseWithAi(userId: string, text: string): Promise<TxDraft[] | string> {
    const hint = 'ลองพิมพ์แบบ "กาแฟ 65" นะ';
    if (!this.ai.enabled) return `ยังอ่านข้อความนี้ไม่ออก ${hint}`;

    await this.line.showLoading(userId).catch(() => undefined); // จุดกำลังพิมพ์ระหว่างรอ AI
    try {
      const categories = await this.tx.categoryOptions(userId);
      const result = await this.ai.parseTransactions(text, categories);
      const drafts = draftsFromAi(result);
      if (drafts.length === 0) {
        return result.needsClarification ?? `ไม่เจอรายการรายรับรายจ่ายในข้อความนี้ ${hint}`;
      }
      return drafts;
    } catch (err) {
      return isQuotaError(err)
        ? `วันนี้ AI ใช้ครบโควตาแล้ว ${hint}`
        : `ตอนนี้ AI ขัดข้อง ${hint}`;
    }
  }
}
