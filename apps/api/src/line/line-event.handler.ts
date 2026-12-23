import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { messagingApi, webhook } from '@line/bot-sdk';
import { LineService } from './line.service';
import { TransactionService } from '../finance/transaction.service';
import { FINANCE_TOOLS, FinanceTools } from '../finance/finance-tools';
import { quickParse } from '../finance/quick-parser';
import { formatSatang } from '../finance/money';
import { draftsFromAi, TxDraft } from '../finance/from-ai';
import { validateCategoryName } from '../finance/category-name';
import { AiService, isQuotaError } from '../ai/ai.service';
import { AiJobService, SlowReplyMode } from '../ai/ai-job.service';
import { isTransientError } from '../ai/retry';
import { bkkMonthRange } from '../common/bkk-time';
import {
  chooseCategoryMessage,
  mainQuickReply,
  onboardingCarouselMessage,
  savedItemsMessage,
  slipConfirmMessage,
} from './flex';
import { SlipService } from '../slip/slip.service';
import { encodePostback, parsePostback } from './postback';
import { summaryText, thaiMonthLabel } from './summary';
import { GroupEventHandler } from '../group/group-event.handler';
import { OBJECT_STORAGE, ObjectStorage } from '../storage/storage.interface';

const HINT = 'ลองพิมพ์แบบ "กาแฟ 65" นะ';
const SUMMARY_TIP_TIMEOUT_MS = 25_000;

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
    @Optional() private readonly aiJobs?: AiJobService,
    @Optional() @Inject(OBJECT_STORAGE) private readonly storage?: ObjectStorage,
  ) {}

  private liffUrl(): string | undefined {
    const id = process.env.VITE_LIFF_ID?.trim();
    return id ? `https://liff.line.me/${id}` : undefined;
  }

  async handle(event: webhook.Event): Promise<void> {
    // กลุ่ม LINE / แชทหลายคน → โหมดกลุ่ม (Feature Freeze — เฉพาะแชท)
    const src = event.source;
    if (src?.type === 'group' || src?.type === 'room') {
      const chat =
        src.type === 'group'
          ? { type: 'group' as const, id: src.groupId }
          : { type: 'room' as const, id: src.roomId };
      await this.groups.handle(event, chat, src.userId);
      return;
    }

    const userId = event.source?.type === 'user' ? event.source.userId : undefined;
    if (!userId) return;

    if (event.type === 'follow') {
      await this.tx.upsertUser(userId);
      await this.line.reply(event.replyToken, [onboardingCarouselMessage(this.liffUrl())]);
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

  // ---------- รูปสลิป (FR-05, FR-06 + Phase 2 Hybrid AI Wait) ----------

  private async handleImage(userId: string, replyToken: string, messageId: string) {
    if (!this.ai.enabled) {
      await this.line.replyText(replyToken, 'ตอนนี้ยังอ่านรูปไม่ได้ (ยังไม่ได้ตั้งค่า AI)');
      return;
    }

    await this.line.showLoading(userId, 60).catch(() => undefined);

    let image: Buffer;
    try {
      image = await this.line.getContent(messageId);
    } catch (err) {
      if ((err as Error)?.message === 'image too large') {
        await this.line.replyText(replyToken, 'รูปใหญ่เกิน 10 MB ลองส่งใหม่อีกครั้งนะ');
        return;
      }
      await this.line.replyText(replyToken, this.aiErrorReply('slip download', err));
      return;
    }

    // เก็บรูปชั่วคราวลง ObjectStorage เผื่อ AI ล่มแล้วผู้ใช้กดปุ่ม "ลองใหม่อีกครั้ง"
    let storageKey: string | undefined;
    if (this.storage) {
      storageKey = `jobs/${userId}/${Date.now()}-${messageId}.img`;
      await this.storage
        .put({ key: storageKey, body: image, contentType: 'application/octet-stream' })
        .catch((e) => {
          this.logger.warn(`could not cache slip image for retry: ${e}`);
          storageKey = undefined;
        });
    }

    await this.runSlipAiJob(userId, replyToken, image, { messageId, storageKey });
  }

  private async runSlipAiJob(
    userId: string,
    replyToken: string,
    image: Buffer,
    payload: { messageId?: string; storageKey?: string },
  ) {
    const work = async (): Promise<messagingApi.Message[]> => {
      const r = await this.slips.receive(userId, image);
      if (r.kind === 'duplicate') {
        return [
          {
            type: 'text',
            text: `สลิปนี้บันทึกไปแล้ว: "${r.note}" ${formatSatang(r.amountSatang)} บาท ไม่บันทึกซ้ำนะ`,
          },
        ];
      }
      if (r.kind === 'rejected') {
        return [{ type: 'text', text: r.reason }];
      }
      return [slipConfirmMessage(r.slip)];
    };

    if (!this.aiJobs) {
      try {
        await this.line.reply(replyToken, await work());
      } catch (err) {
        await this.line.replyText(replyToken, this.aiErrorReply('slip', err));
      }
      return;
    }

    await this.aiJobs.runWithHybridReply<messagingApi.Message[]>({
      lineUserId: userId,
      sourceType: 'SLIP',
      payload,
      work,
      deliverReply: (messages) => this.line.reply(replyToken, messages),
      deliverPush: (messages) => this.line.push(userId, messages),
      deliverHolding: (jobId, mode) => this.sendHolding(replyToken, jobId, mode),
      deliverError: (jobId, err, viaPush) =>
        this.sendJobError(userId, replyToken, jobId, 'slip', err, viaPush),
    });
  }

  // ---------- ข้อความ ----------

  private async handleText(userId: string, replyToken: string, text: string) {
    if (text === 'สรุป') {
      await this.replySummary(userId, replyToken);
      return;
    }

    if (
      text === 'วิธีใช้' ||
      text === 'วิธีใช้งาน' ||
      text === 'ช่วยเหลือ' ||
      text.toLowerCase() === 'help'
    ) {
      await this.line.reply(replyToken, [onboardingCarouselMessage(this.liffUrl())]);
      return;
    }

    // บอทกำลังรอชื่อหมวดใหม่อยู่ไหม
    if (await this.handlePendingCategory(userId, replyToken, text)) return;

    // ชั้นที่ 1: regex (เร็ว ฟรี) → ชั้นที่ 2: AI เมื่อ regex อ่านไม่ออกหรือไม่มั่นใจ
    const items: TxDraft[] | null = quickParse(text);
    const needAi = !items || (this.ai.enabled && !(await this.tx.regexIsConfident(userId, items)));

    if (needAi) {
      if (!this.ai.enabled) {
        await this.line.replyText(replyToken, `ยังอ่านข้อความนี้ไม่ออก ${HINT}`);
        return;
      }
      await this.runTextAiJob(userId, replyToken, text);
      return;
    }

    if (!items) return;
    const saved = await this.tx.recordFromText(userId, items);
    await this.line.reply(replyToken, [savedItemsMessage(saved)]);
  }

  private async runTextAiJob(userId: string, replyToken: string, text: string) {
    await this.line.showLoading(userId, 60).catch(() => undefined);

    const work = async (): Promise<messagingApi.Message[]> => {
      const categories = await this.tx.categoryOptions(userId);
      const result = await this.ai.parseTransactions(text, categories);

      if (result.intent === 'question') {
        const answer = await this.ai.answer(
          this.tools.systemPrompt(),
          text,
          FINANCE_TOOLS,
          this.tools.executorFor(userId),
        );
        return [
          {
            type: 'text',
            text: answer || 'ยังตอบคำถามนี้ไม่ได้ ลองถามใหม่อีกแบบนะ',
            quickReply: mainQuickReply(),
          },
        ];
      }

      const drafts = draftsFromAi(result);
      if (drafts.length > 0) {
        const saved = await this.tx.recordFromText(userId, drafts);
        return [savedItemsMessage(saved)];
      }

      return [
        {
          type: 'text',
          text: result.needsClarification ?? `ไม่เจอรายการรายรับรายจ่ายในข้อความนี้ ${HINT}`,
          quickReply: mainQuickReply(),
        },
      ];
    };

    if (!this.aiJobs) {
      try {
        await this.line.reply(replyToken, await work());
      } catch (err) {
        await this.line.replyText(replyToken, this.aiErrorReply('AI text', err));
      }
      return;
    }

    await this.aiJobs.runWithHybridReply<messagingApi.Message[]>({
      lineUserId: userId,
      sourceType: 'TEXT',
      payload: { text },
      work,
      deliverReply: (messages) => this.line.reply(replyToken, messages),
      deliverPush: (messages) => this.line.push(userId, messages),
      deliverHolding: (jobId, mode) => this.sendHolding(replyToken, jobId, mode),
      deliverError: (jobId, err, viaPush) =>
        this.sendJobError(userId, replyToken, jobId, 'AI text', err, viaPush),
    });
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

  /** สรุปเดือน (FR-08): ตัวเลขจากโค้ด + คำแนะนำจาก AI (จำกัดเวลารอ tip ไม่ให้ replyToken หมดอายุ) */
  private async replySummary(userId: string, replyToken: string) {
    const { from, to } = bkkMonthRange();
    const [totals, byCategory] = await Promise.all([
      this.tx.totalsBetween(userId, from, to),
      this.tx.breakdownBetween(userId, from, to, 'EXPENSE'),
    ]);
    let text = summaryText(thaiMonthLabel(), totals, byCategory);

    const hasData = totals.incomeSatang > 0 || totals.expenseSatang > 0;
    if (this.ai.enabled && hasData) {
      await this.line.showLoading(userId, 30).catch(() => undefined);
      let timer: NodeJS.Timeout | undefined;
      try {
        const tip = await Promise.race([
          this.ai.summaryTip(text),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), SUMMARY_TIP_TIMEOUT_MS);
          }),
        ]);
        if (tip) text += `\n\n💡 ${tip}`;
      } catch (err) {
        this.logger.warn(`summary tip skipped: ${(err as Error)?.message ?? err}`);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    await this.line.reply(replyToken, [{ type: 'text', text, quickReply: mainQuickReply() }]);
  }

  // ---------- ปุ่ม Postback ----------

  private async handlePostback(userId: string, replyToken: string, data: string) {
    const p = parsePostback(data);
    if (!p) return;

    if (p.a === 'jobpoll') {
      await this.handleJobPoll(userId, replyToken, p.id);
      return;
    }

    if (p.a === 'jobretry') {
      await this.handleJobRetry(userId, replyToken, p.id);
      return;
    }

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

  private async handleJobPoll(userId: string, replyToken: string, jobId: string) {
    if (!this.aiJobs) return;
    const job = await this.aiJobs.getJobForUser(userId, jobId);
    if (!job) {
      await this.line.replyText(replyToken, 'ไม่เจอรายการนี้แล้วครับ');
      return;
    }
    if (job.status === 'PENDING' || job.status === 'PROCESSING') {
      await this.line.reply(replyToken, [
        jobPollMessage(job.id, 'AI ยังวิเคราะห์อยู่นะครับ\nรออีกสักครู่แล้วกดเช็กใหม่อีกทีนะ'),
      ]);
      return;
    }
    if (job.status === 'FAILED') {
      await this.line.reply(replyToken, [
        jobRetryMessage(job.id, 'รอบที่แล้ว AI ขัดข้อง กดลองใหม่อีกครั้งได้เลยครับ'),
      ]);
      return;
    }
    const messages = job.resultJson as messagingApi.Message[] | null;
    if (Array.isArray(messages) && messages.length > 0) {
      await this.line.reply(replyToken, messages);
    } else {
      await this.line.replyText(replyToken, 'ดำเนินการเสร็จแล้วครับ');
    }
  }

  private async handleJobRetry(userId: string, replyToken: string, jobId: string) {
    if (!this.aiJobs) return;
    const job = await this.aiJobs.getJobForUser(userId, jobId);
    if (!job) {
      await this.line.replyText(replyToken, 'ไม่เจอรายการนี้แล้วครับ');
      return;
    }
    if (job.status === 'PROCESSING') {
      await this.line.replyText(replyToken, 'กำลังประมวลผลให้อยู่นะครับ รอสักครู่');
      return;
    }
    if (job.status === 'COMPLETED') {
      const messages = job.resultJson as messagingApi.Message[] | null;
      if (Array.isArray(messages) && messages.length > 0) {
        await this.line.reply(replyToken, messages);
      } else {
        await this.line.replyText(replyToken, 'รายการนี้ประมวลผลสำเร็จไปแล้วครับ');
      }
      return;
    }

    const payload = (job.payloadJson ?? {}) as Record<string, unknown>;
    if (job.sourceType === 'TEXT' && typeof payload.text === 'string') {
      await this.runTextAiJob(userId, replyToken, payload.text);
      return;
    }

    if (job.sourceType === 'SLIP') {
      try {
        let image: Buffer | null = null;
        if (typeof payload.storageKey === 'string' && this.storage) {
          image = await this.storage.get(payload.storageKey);
        } else if (typeof payload.messageId === 'string') {
          image = await this.line.getContent(payload.messageId);
        }
        if (!image) {
          await this.line.replyText(replyToken, 'รูปสลิปเดิมหมดอายุแล้ว รบกวนส่งรูปสลิปใหม่อีกครั้งนะ');
          return;
        }
        await this.line.showLoading(userId, 60).catch(() => undefined);
        await this.runSlipAiJob(userId, replyToken, image, {
          messageId: typeof payload.messageId === 'string' ? payload.messageId : undefined,
          storageKey: typeof payload.storageKey === 'string' ? payload.storageKey : undefined,
        });
        return;
      } catch (err) {
        this.logger.warn(`retry slip load failed: ${err}`);
        await this.line.replyText(replyToken, 'ไม่สามารถดึงรูปสลิปเดิมได้ รบกวนส่งรูปสลิปใหม่อีกครั้งนะ');
        return;
      }
    }

    await this.line.replyText(replyToken, 'ไม่สามารถลองซ้ำรายการนี้ได้ รบกวนส่งใหม่อีกครั้งนะ');
  }

  private async sendHolding(replyToken: string, jobId: string, mode: SlowReplyMode) {
    if (mode === 'push') {
      await this.line.replyText(
        replyToken,
        '⏳ กำลังวิเคราะห์ให้อยู่นะครับ ใช้เวลานิดนึง เสร็จแล้วจะส่งคำตอบให้ทันที',
      );
      return;
    }
    await this.line.reply(replyToken, [
      jobPollMessage(
        jobId,
        '⏳ กำลังวิเคราะห์ให้นะครับ\nใช้เวลาสักครู่ แล้วกดปุ่มด้านล่าง\nเพื่อเช็กผลลัพธ์ได้เลย',
      ),
    ]);
  }

  private async sendJobError(
    userId: string,
    replyToken: string,
    jobId: string,
    what: string,
    err: unknown,
    viaPush: boolean,
  ) {
    const reason = this.aiErrorReply(what, err);
    const messages: messagingApi.Message[] = [jobRetryMessage(jobId, reason)];
    if (viaPush) {
      await this.line.push(userId, messages);
    } else {
      await this.line.reply(replyToken, messages);
    }
  }

  private aiErrorReply(what: string, err: unknown): string {
    this.logger.error(`${what} failed: ${(err as Error)?.message ?? err}`);
    if (isQuotaError(err)) return `วันนี้ AI ใช้ครบโควตาแล้ว ${HINT}`;
    if (isTransientError(err)) return 'ตอนนี้ AI มีคนใช้เยอะ ลองกดลองใหม่อีกครั้งในอีกสักครู่นะ';
    return `ตอนนี้ AI ขัดข้อง ${HINT}`;
  }
}

// ---------- การ์ด Flex สำหรับงาน AI ที่รอนาน / ลองใหม่ ----------

function jobPollMessage(jobId: string, bodyText: string): messagingApi.FlexMessage {
  return {
    type: 'flex',
    altText: bodyText.replace(/\n+/g, ' '),
    contents: {
      type: 'bubble',
      size: 'kilo',
      body: {
        type: 'box',
        layout: 'vertical',
        contents: [{ type: 'text', text: bodyText, wrap: true, size: 'sm', color: '#333333' }],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'primary',
            height: 'sm',
            color: '#0F766E',
            action: {
              type: 'postback',
              label: '🔄 เช็กผลลัพธ์',
              data: encodePostback({ a: 'jobpoll', id: jobId }),
            },
          },
        ],
      },
    },
  };
}

function jobRetryMessage(jobId: string, reason: string): messagingApi.FlexMessage {
  return {
    type: 'flex',
    altText: reason,
    contents: {
      type: 'bubble',
      size: 'kilo',
      body: {
        type: 'box',
        layout: 'vertical',
        contents: [{ type: 'text', text: reason, wrap: true, size: 'sm', color: '#B91C1C' }],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: {
              type: 'postback',
              label: '🔁 ลองใหม่อีกครั้ง',
              data: encodePostback({ a: 'jobretry', id: jobId }),
            },
          },
        ],
      },
    },
  };
}