import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiJobSource, AiReplyMode, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type SlowReplyMode = 'push' | 'poll';

export interface RunAiJobOptions<T> {
  lineUserId: string;
  sourceType: AiJobSource;
  payload: Record<string, unknown>;
  /** งาน AI จริงที่ต้องรัน (ถ้า error ให้ throw ออกมา เพื่อให้บันทึก FAILED และขึ้นปุ่มลองใหม่) */
  work: () => Promise<T>;
  /** ส่งผลลัพธ์ผ่าน Reply API (ทันใน deadline) */
  deliverReply: (result: T) => Promise<unknown>;
  /** ส่งผลลัพธ์ผ่าน Push API (ช้ากว่า deadline และ mode = push) */
  deliverPush: (result: T) => Promise<unknown>;
  /** ส่งข้อความคั่นเวลาตอนครบ deadline */
  deliverHolding: (jobId: string, mode: SlowReplyMode) => Promise<void>;
  /** ส่งข้อความ error + ปุ่มลองใหม่ */
  deliverError: (jobId: string, err: unknown, viaPush: boolean) => Promise<void>;
}

@Injectable()
export class AiJobService {
  private readonly logger = new Logger(AiJobService.name);
  readonly replyDeadlineMs: number;
  readonly maxWaitMs: number;
  readonly slowReplyMode: SlowReplyMode;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.replyDeadlineMs = Number(config.get('AI_REPLY_DEADLINE_MS')) || 45_000;
    this.maxWaitMs = Number(config.get('AI_MAX_WAIT_MS')) || 180_000;
    const rawMode = (config.get<string>('AI_SLOW_REPLY_MODE') || 'push').toLowerCase();
    this.slowReplyMode = rawMode === 'poll' ? 'poll' : 'push';
  }

  async runWithHybridReply<T>(opts: RunAiJobOptions<T>): Promise<void> {
    const user = await this.prisma.user.upsert({
      where: { lineUserId: opts.lineUserId },
      create: { lineUserId: opts.lineUserId },
      update: {},
      select: { id: true },
    });

    const job = await this.prisma.aiJob.create({
      data: {
        userId: user.id,
        sourceType: opts.sourceType,
        payloadJson: opts.payload as Prisma.InputJsonValue,
        status: 'PROCESSING',
        attempts: 1,
        startedAt: new Date(),
      },
    });

    const workPromise = this.withTimeout(opts.work(), this.maxWaitMs);

    const raceResult = await Promise.race([
      workPromise.then(
        (value) => ({ kind: 'done' as const, value }),
        (error) => ({ kind: 'error' as const, error }),
      ),
      this.delay(this.replyDeadlineMs).then(() => ({ kind: 'slow' as const })),
    ]);

    // 1) เสร็จทัน 45 วินาที → Reply API ฟรี
    if (raceResult.kind === 'done') {
      await this.markCompleted(job.id, 'REPLY', raceResult.value);
      try {
        await opts.deliverReply(raceResult.value);
      } catch (replyErr) {
        if (this.slowReplyMode === 'push') {
          this.logger.warn(`deliverReply failed for job ${job.id}, falling back to push: ${replyErr}`);
          await this.markCompleted(job.id, 'PUSH', raceResult.value);
          await opts.deliverPush(raceResult.value);
        } else {
          throw replyErr;
        }
      }
      return;
    }

    // 2) พังภายใน 45 วินาที → ส่ง error + ปุ่มลองใหม่ผ่าน Reply API
    if (raceResult.kind === 'error') {
      await this.markFailed(job.id, raceResult.error);
      await opts.deliverError(job.id, raceResult.error, false);
      return;
    }

    // 3) เกิน 45 วินาที → รีบใช้ replyToken ส่งข้อความคั่นเวลาก่อนหมดอายุ
    this.logger.warn(`AiJob ${job.id} exceeded ${this.replyDeadlineMs}ms — switching to ${this.slowReplyMode}`);
    await opts.deliverHolding(job.id, this.slowReplyMode).catch((e) => {
      this.logger.warn(`deliverHolding failed for job ${job.id}: ${e}`);
    });

    // รอผลลัพธ์เบื้องหลังต่อจนเสร็จหรือครบ maxWaitMs (สูงสุด 3 นาที)
    try {
      const value = await workPromise;
      const modeEnum: AiReplyMode = this.slowReplyMode === 'push' ? 'PUSH' : 'POLL';
      await this.markCompleted(job.id, modeEnum, value);
      if (this.slowReplyMode === 'push') {
        await opts.deliverPush(value);
      }
    } catch (err) {
      await this.markFailed(job.id, err);
      if (this.slowReplyMode === 'push') {
        await opts.deliverError(job.id, err, true).catch((e) => {
          this.logger.error(`deliverError(push) failed for job ${job.id}: ${e}`);
        });
      }
    }
  }

  async getJobForUser(lineUserId: string, jobId: string) {
    return this.prisma.aiJob.findFirst({
      where: { id: jobId, user: { lineUserId } },
    });
  }

  private async markCompleted(jobId: string, replyMode: AiReplyMode, result: unknown) {
    await this.prisma.aiJob
      .update({
        where: { id: jobId },
        data: {
          status: 'COMPLETED',
          replyMode,
          resultJson: (result ?? null) as Prisma.InputJsonValue,
          finishedAt: new Date(),
        },
      })
      .catch((e) => this.logger.warn(`markCompleted failed (${jobId}): ${e}`));
  }

  private async markFailed(jobId: string, err: unknown) {
    await this.prisma.aiJob
      .update({
        where: { id: jobId },
        data: {
          status: 'FAILED',
          errorMessage: String((err as Error)?.message ?? err).slice(0, 500),
          finishedAt: new Date(),
        },
      })
      .catch((e) => this.logger.warn(`markFailed failed (${jobId}): ${e}`));
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`AI_TIMEOUT_${ms}MS`)), ms);
      promise.then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          clearTimeout(timer);
          reject(e);
        },
      );
    });
  }
}