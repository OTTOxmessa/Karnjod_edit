import { Injectable, Logger } from '@nestjs/common';
import { webhook } from '@line/bot-sdk';
import { LineService } from './line.service';
import { TransactionService } from '../finance/transaction.service';
import { FINANCE_TOOLS, FinanceTools } from '../finance/finance-tools';
import { quickParse } from '../finance/quick-parser';
import { formatSatang } from '../finance/money';
import { draftsFromAi, TxDraft } from '../finance/from-ai';
import { validateCategoryName } from '../finance/category-name';
import { AiService, isQuotaError } from '../ai/ai.service';
import { isTransientError } from '../ai/retry';
import { bkkMonthRange } from '../common/bkk-time';
import { chooseCategoryMessage, savedItemsMessage, slipConfirmMessage } from './flex';
import { SlipService } from '../slip/slip.service';
import { parsePostback } from './postback';
import { summaryText, thaiMonthLabel } from './summary';
import { GroupEventHandler } from '../group/group-event.handler';

const WELCOME =
  'สวัสดี! ค้านจดช่วยจดรายรับรายจ่ายให้\n' +
  'ลองพิมพ์: กาแฟ 65\n' +
  'หรือหลายรายการ: ข้าว 50 น้ำ 15 ค่ารถ 30\n' +
  'หรือพิมพ์เป็นประโยคก็ได้: เมื่อวานกินข้าวกับแม่ไป 300\n' +
  'ส่งรูปสลิปโอนเงินหรือใบเสร็จมาก็ได้\n' +
  'ถามได้ด้วย เช่น เดือนนี้ค่ากินไปเท่าไหร่\n' +
  'พิมพ์ "สรุป" เพื่อดูยอดเดือนนี้';

const HINT = 'ลองพิมพ์แบบ "กาแฟ 65" นะ';

type AiOutcome = { items: TxDraft[] } | { question: true } | { reply: string };

@Injectable()
export class LineEventHandler {
  private readonly logger = new Logger(LineEventHandler.name);

  constructor(
    private readonly line: LineService,
    private readonly tx: TransactionService,
    private readonly ai: AiService,
    private readonly tools: FinanceTools,
    private readonly slips: SlipService,
    private readonly groups: GroupEventHandler,
  ) {}

  async handle(event: webhook.Event): Promise<void> {
    // กลุ่ม LINE / แชทหลายคน → โหมดกลุ่ม (หารค่าใช้จ่าย)
    const src = event.source;
    if (src?.type === 'group' || src?.type === 'room') {
      const chat = src.type === 'group' ? { type: 'group' as const, id: src.groupId } : { type: 'room' as const, id: src.roomId };
      await this.groups.handle(event, chat, src.userId);
      return;
    }

    const userId = event.source?.type === 'user' ? event.source.userId : undefined;
    if (!userId) return;

    if (event.type === 'follow') {
      await this.tx.upsertUser(userId);
      await this.line.replyText(event.replyToken, WELCOME);
      return;
    }

    if (event.type === 'postback' && event.replyToken) {
      await this.handlePostback(userId, event.replyToken, event.postback.data);
      return;
    }

    if (event.type === 'message' && event.message.type === 'text' && event.replyToken) {
      await this.handleText(userId, event.replyToken, event.message.text.trim());
      return;
    }

    if (event.type === 'message' && event.message.type === 'image' && event.replyToken) {
      await this.handleImage(userId, event.replyToken, event.message.id);
    }
  }

  // ---------- รูปสลิป (FR-05, FR-06) ----------

  private async handleImage(userId: string, replyToken: string, messageId: string) {
    if (!this.ai.enabled) {
      await this.line.replyText(replyToken, 'ตอนนี้ยังอ่านรูปไม่ได้ (ยังไม่ได้ตั้งค่า AI)');
      return;
    }
    await this.line.showLoading(userId, 20).catch(() => undefined);
    try {
      const image = await this.line.getContent(messageId);
      const r = await this.slips.receive(userId, image);
      if (r.kind === 'duplicate') {
        await this.line.replyText(
          replyToken,
          `สลิปนี้บันทึกไปแล้ว: "${r.note}" ${formatSatang(r.amountSatang)} บาท ไม่บันทึกซ้ำนะ`,
        );
        return;
      }
      if (r.kind === 'rejected') {
        await this.line.replyText(replyToken, r.reason);
        return;
      }
      await this.line.reply(replyToken, [slipConfirmMessage(r.slip)]);
    } catch (err) {
      if ((err as Error)?.message === 'image too large') {
        await this.line.replyText(replyToken, 'รูปใหญ่เกิน 10 MB ลองส่งใหม่อีกครั้งนะ');
        return;
      }
      await this.line.replyText(replyToken, this.aiErrorReply('slip', err));
    }
  }

  // ---------- ข้อความ ----------

  private async handleText(userId: string, replyToken: string, text: string) {
    if (text === 'สรุป') {
      await this.replySummary(userId, replyToken);
      return;
    }

    // บอทกำลังรอชื่อหมวดใหม่อยู่ไหม
    if (await this.handlePendingCategory(userId, replyToken, text)) return;

    // ชั้นที่ 1: regex (เร็ว ฟรี) → ชั้นที่ 2: AI เมื่อ regex อ่านไม่ออกหรือไม่มั่นใจ
    let items: TxDraft[] | null = quickParse(text);
    const needAi = !items || (this.ai.enabled && !(await this.tx.regexIsConfident(userId, items)));
    if (needAi) {
      const ai = await this.parseWithAi(userId, text);
      if ('question' in ai) {
        await this.line.replyText(replyToken, await this.answerQuestion(userId, text));
        return;
      }
      if ('reply' in ai) {
        // AI ล่มหรืออ่านไม่ได้ → ตอบกลับ ไม่ใช้ผล regex ที่ไม่มั่นใจ (บันทึกผิดแย่กว่าให้ส่งใหม่)
        await this.line.replyText(replyToken, ai.reply);
        return;
      }
      items = ai.items;
    }
    if (!items) return;

    const saved = await this.tx.recordFromText(userId, items);
    await this.line.reply(replyToken, [savedItemsMessage(saved)]);
  }

  /**
   * ถ้าผู้ใช้เพิ่งกด "สร้างหมวดใหม่" ข้อความถัดไปคือชื่อหมวด — คืน true เมื่อจัดการแล้ว
   * ถ้าข้อความดูเป็นรายการเงิน (มีตัวเลข) ถือว่าเปลี่ยนใจ ล้างสถานะแล้วบันทึกตามปกติ
   */
  private async handlePendingCategory(userId: string, replyToken: string, text: string): Promise<boolean> {
    const pending = await this.tx.getPending(userId);
    if (!pending) return false;

    if (text === 'ยกเลิก') {
      await this.tx.clearPending(userId);
      await this.line.replyText(replyToken, 'ยกเลิกการสร้างหมวดใหม่แล้ว');
      return true;
    }
    if (quickParse(text)) {
      await this.tx.clearPending(userId);
      return false;
    }

    const v = validateCategoryName(text);
    if (!v.ok) {
      await this.line.replyText(replyToken, `${v.reason} ลองพิมพ์ชื่อใหม่ หรือพิมพ์ "ยกเลิก"`);
      return true;
    }
    const done = await this.tx.createCategoryAndMove(userId, pending.txId, v.name);
    await this.tx.clearPending(userId);
    await this.line.replyText(
      replyToken,
      done
        ? `${done.created ? 'สร้างหมวด' : 'ใช้หมวดที่มีอยู่แล้ว'} "${done.categoryName}" และย้าย "${done.note}" ไปแล้ว ครั้งหน้าจะจำไว้ให้`
        : 'ไม่เจอรายการนี้แล้ว อาจถูกยกเลิกไปก่อนหน้า',
    );
    return true;
  }

  /** รายการที่ AI แปลงได้, เป็นคำถาม, หรือข้อความตอบกลับผู้ใช้ */
  private async parseWithAi(userId: string, text: string): Promise<AiOutcome> {
    if (!this.ai.enabled) return { reply: `ยังอ่านข้อความนี้ไม่ออก ${HINT}` };

    await this.line.showLoading(userId).catch(() => undefined); // จุดกำลังพิมพ์ระหว่างรอ AI
    try {
      const categories = await this.tx.categoryOptions(userId);
      const result = await this.ai.parseTransactions(text, categories);
      if (result.intent === 'question') return { question: true };
      const drafts = draftsFromAi(result);
      if (drafts.length > 0) return { items: drafts };
      return { reply: result.needsClarification ?? `ไม่เจอรายการรายรับรายจ่ายในข้อความนี้ ${HINT}` };
    } catch (err) {
      return { reply: this.aiErrorReply('AI parse', err) };
    }
  }

  /** ถามตอบ (FR-07): AI เลือกฟังก์ชัน → โค้ดดึงตัวเลขจริงของผู้ใช้คนนี้ → AI เรียบเรียงคำตอบ */
  private async answerQuestion(userId: string, question: string): Promise<string> {
    await this.line.showLoading(userId, 20).catch(() => undefined);
    try {
      const answer = await this.ai.answer(
        this.tools.systemPrompt(),
        question,
        FINANCE_TOOLS,
        this.tools.executorFor(userId),
      );
      return answer || 'ยังตอบคำถามนี้ไม่ได้ ลองถามใหม่อีกแบบนะ';
    } catch (err) {
      return this.aiErrorReply('AI answer', err);
    }
  }

  /** สรุปเดือน (FR-08): ตัวเลขจากโค้ด + คำแนะนำจาก AI (ถ้า AI ล่มก็ยังได้ตัวเลข) */
  private async replySummary(userId: string, replyToken: string) {
    const { from, to } = bkkMonthRange();
    const [totals, byCategory] = await Promise.all([
      this.tx.totalsBetween(userId, from, to),
      this.tx.breakdownBetween(userId, from, to, 'EXPENSE'),
    ]);
    let text = summaryText(thaiMonthLabel(), totals, byCategory);

    const hasData = totals.incomeSatang > 0 || totals.expenseSatang > 0;
    if (this.ai.enabled && hasData) {
      await this.line.showLoading(userId).catch(() => undefined);
      try {
        const tip = await this.ai.summaryTip(text);
        if (tip) text += `\n\n💡 ${tip}`;
      } catch (err) {
        this.logger.warn(`summary tip skipped: ${(err as Error)?.message ?? err}`);
      }
    }
    await this.line.replyText(replyToken, text);
  }

  // ---------- ปุ่ม ----------

  private async handlePostback(userId: string, replyToken: string, data: string) {
    const p = parsePostback(data);
    if (!p) return;

    if (p.a === 'undo') {
      const done = await this.tx.undo(userId, p.id);
      await this.line.replyText(
        replyToken,
        done
          ? `ยกเลิก "${done.note}" ${formatSatang(done.amountSatang)} บาท แล้ว`
          : 'รายการนี้ถูกยกเลิกไปแล้ว',
      );
      return;
    }

    if (p.a === 'cat') {
      const choices = await this.tx.categoryChoices(userId, p.id);
      if (!choices) {
        await this.line.replyText(replyToken, 'ไม่เจอรายการนี้แล้ว อาจถูกยกเลิกไปก่อนหน้า');
        return;
      }
      await this.line.reply(replyToken, [chooseCategoryMessage(p.id, choices.note, choices.categories)]);
      return;
    }

    if (p.a === 'slipok') {
      const saved = await this.slips.confirm(userId, p.id);
      if (!saved) {
        await this.line.replyText(replyToken, 'สลิปนี้ถูกจัดการไปแล้ว');
        return;
      }
      await this.line.reply(replyToken, [savedItemsMessage([saved])]);
      return;
    }

    if (p.a === 'slipno') {
      const done = await this.slips.reject(userId, p.id);
      await this.line.replyText(replyToken, done ? 'โอเค ไม่บันทึกสลิปนี้' : 'สลิปนี้ถูกจัดการไปแล้ว');
      return;
    }

    if (p.a === 'newcat') {
      const choices = await this.tx.categoryChoices(userId, p.id);
      if (!choices) {
        await this.line.replyText(replyToken, 'ไม่เจอรายการนี้แล้ว อาจถูกยกเลิกไปก่อนหน้า');
        return;
      }
      await this.tx.setPending(userId, 'newcat', p.id);
      await this.line.replyText(
        replyToken,
        `พิมพ์ชื่อหมวดใหม่สำหรับ "${choices.note}" ได้เลย (ไม่เกิน 20 ตัวอักษร)\nหรือพิมพ์ "ยกเลิก"`,
      );
      return;
    }

    if (p.a === 'setcat') {
      const done = await this.tx.changeCategory(userId, p.id, p.c);
      await this.line.replyText(
        replyToken,
        done
          ? `เปลี่ยน "${done.note}" เป็นหมวด ${done.categoryName} แล้ว ครั้งหน้าจะจำไว้ให้`
          : 'เปลี่ยนหมวดไม่ได้ รายการนี้อาจถูกยกเลิกไปแล้ว',
      );
    }
  }

  private aiErrorReply(what: string, err: unknown): string {
    this.logger.error(`${what} failed: ${(err as Error)?.message ?? err}`);
    if (isQuotaError(err)) return `วันนี้ AI ใช้ครบโควตาแล้ว ${HINT}`;
    if (isTransientError(err)) return 'ตอนนี้ AI มีคนใช้เยอะ ลองส่งใหม่อีกครั้งในอีกสักครู่นะ';
    return `ตอนนี้ AI ขัดข้อง ${HINT}`;
  }
}
