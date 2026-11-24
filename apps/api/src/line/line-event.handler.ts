import { Injectable } from '@nestjs/common';
import { webhook } from '@line/bot-sdk';
import { LineService } from './line.service';
import { TransactionService } from '../finance/transaction.service';
import { quickParse } from '../finance/quick-parser';
import { formatSatang } from '../finance/money';

const WELCOME =
  'สวัสดี! ค้านจดช่วยจดรายรับรายจ่ายให้\n' +
  'ลองพิมพ์: กาแฟ 65\n' +
  'หรือหลายรายการ: ข้าว 50 น้ำ 15 ค่ารถ 30\n' +
  'พิมพ์ "สรุป" เพื่อดูยอดเดือนนี้';

@Injectable()
export class LineEventHandler {
  constructor(
    private readonly line: LineService,
    private readonly tx: TransactionService,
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

      const items = quickParse(text);
      if (!items) {
        // TODO สัปดาห์ 2: ส่งให้ AI_PROVIDER.parseTransactions แทน
        await this.line.replyText(replyToken, 'ยังอ่านข้อความนี้ไม่ออก ลองพิมพ์แบบ "กาแฟ 65" นะ');
        return;
      }

      const saved = await this.tx.recordFromText(userId, items);
      const lines = saved.map(
        (i) =>
          `${i.type === 'INCOME' ? '+' : '-'} ${i.note} ${formatSatang(i.amountSatang)} บาท (${i.categoryName})`,
      );
      await this.line.replyText(replyToken, `บันทึกแล้ว\n${lines.join('\n')}`);
    }
  }
}
