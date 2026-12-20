import { ConfigService } from '@nestjs/config';
import { AiJobService } from './ai-job.service';
import { PrismaService } from '../prisma/prisma.service';

function makeService(overrides: Record<string, string> = {}) {
  const prisma = {
    user: {
      upsert: jest.fn().mockResolvedValue({ id: 'db_u1' }),
    },
    aiJob: {
      create: jest.fn().mockResolvedValue({ id: 'job_1' }),
      update: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn(),
    },
  } as unknown as PrismaService;

  const config = {
    get: (k: string) =>
      ({
        AI_REPLY_DEADLINE_MS: '30',
        AI_MAX_WAIT_MS: '200',
        AI_SLOW_REPLY_MODE: 'push',
        ...overrides,
      })[k],
  } as unknown as ConfigService;

  return { service: new AiJobService(prisma, config), prisma };
}

describe('AiJobService', () => {
  it('งานเสร็จทัน deadline → ส่งผ่าน Reply API และไม่เรียก Push', async () => {
    const { service, prisma } = makeService();
    const deliverReply = jest.fn().mockResolvedValue(undefined);
    const deliverPush = jest.fn().mockResolvedValue(undefined);
    const deliverHolding = jest.fn().mockResolvedValue(undefined);
    const deliverError = jest.fn().mockResolvedValue(undefined);

    await service.runWithHybridReply({
      lineUserId: 'U1',
      sourceType: 'TEXT',
      payload: { text: 'กินข้าว 50' },
      work: async () => ({ ok: true }),
      deliverReply,
      deliverPush,
      deliverHolding,
      deliverError,
    });

    expect(deliverReply).toHaveBeenCalledWith({ ok: true });
    expect(deliverHolding).not.toHaveBeenCalled();
    expect(deliverPush).not.toHaveBeenCalled();
    expect(prisma.aiJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED', replyMode: 'REPLY' }),
      }),
    );
  });

  it('งานช้ากว่า deadline (mode=push) → ส่งคั่นเวลาแล้วส่งผลตามด้วย Push API', async () => {
    const { service, prisma } = makeService({ AI_SLOW_REPLY_MODE: 'push' });
    const deliverReply = jest.fn();
    const deliverPush = jest.fn().mockResolvedValue(undefined);
    const deliverHolding = jest.fn().mockResolvedValue(undefined);
    const deliverError = jest.fn();

    await service.runWithHybridReply({
      lineUserId: 'U1',
      sourceType: 'TEXT',
      payload: { text: 'ถามยาวๆ' },
      work: () => new Promise((r) => setTimeout(() => r('คำตอบ'), 60)),
      deliverReply,
      deliverPush,
      deliverHolding,
      deliverError,
    });

    expect(deliverReply).not.toHaveBeenCalled();
    expect(deliverHolding).toHaveBeenCalledWith('job_1', 'push');
    expect(deliverPush).toHaveBeenCalledWith('คำตอบ');
    expect(prisma.aiJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED', replyMode: 'PUSH' }),
      }),
    );
  });

  it('งานช้ากว่า deadline (mode=poll) → ส่งคั่นเวลาแบบ poll และไม่เรียก Push API', async () => {
    const { service, prisma } = makeService({ AI_SLOW_REPLY_MODE: 'poll' });
    const deliverPush = jest.fn();
    const deliverHolding = jest.fn().mockResolvedValue(undefined);

    await service.runWithHybridReply({
      lineUserId: 'U1',
      sourceType: 'TEXT',
      payload: { text: 'ถามยาวๆ' },
      work: () => new Promise((r) => setTimeout(() => r('คำตอบ'), 60)),
      deliverReply: jest.fn(),
      deliverPush,
      deliverHolding,
      deliverError: jest.fn(),
    });

    expect(deliverHolding).toHaveBeenCalledWith('job_1', 'poll');
    expect(deliverPush).not.toHaveBeenCalled();
    expect(prisma.aiJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED', replyMode: 'POLL' }),
      }),
    );
  });

  it('งานล่มภายใน deadline → บันทึก FAILED และส่งปุ่มลองใหม่ผ่าน Reply', async () => {
    const { service, prisma } = makeService();
    const deliverError = jest.fn().mockResolvedValue(undefined);

    await service.runWithHybridReply({
      lineUserId: 'U1',
      sourceType: 'TEXT',
      payload: { text: 'พัง' },
      work: async () => {
        throw new Error('503 UNAVAILABLE');
      },
      deliverReply: jest.fn(),
      deliverPush: jest.fn(),
      deliverHolding: jest.fn(),
      deliverError,
    });

    expect(deliverError).toHaveBeenCalledWith('job_1', expect.any(Error), false);
    expect(prisma.aiJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED' }),
      }),
    );
  });
});