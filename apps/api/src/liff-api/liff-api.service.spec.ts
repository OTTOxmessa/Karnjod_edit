import { BadRequestException, NotFoundException } from '@nestjs/common';
import { LiffApiService, parseMonthRangeBkk } from './liff-api.service';

describe('parseMonthRangeBkk', () => {
  it('computes Bangkok UTC+7 boundaries and daysInMonth accurately', () => {
    const r = parseMonthRangeBkk('2026-02');
    expect(r.month).toBe('2026-02');
    expect(r.daysInMonth).toBe(28);
    expect(r.from.toISOString()).toBe('2026-01-31T17:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-02-28T17:00:00.000Z');
  });
});

describe('LiffApiService', () => {
  const user = { id: 'u1', lineUserId: 'U123', displayName: 'Otto' };

  function makePrisma() {
    const db = {
      user: { upsert: jest.fn().mockResolvedValue(user) },
      category: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
      transaction: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      budget: { findMany: jest.fn(), findFirst: jest.fn(), upsert: jest.fn(), delete: jest.fn() },
      slip: { update: jest.fn() },
      $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(db));
    return db;
  }

  let prisma: ReturnType<typeof makePrisma>;
  let service: LiffApiService;

  beforeEach(() => {
    prisma = makePrisma();
    service = new LiffApiService(prisma as never);
  });

  it('aggregates dashboard KPIs, category breakdown, daily totals, and budget statuses', async () => {
    prisma.transaction.findMany.mockResolvedValue([
      {
        id: 't1',
        type: 'INCOME',
        amountSatang: 500000,
        occurredAt: new Date('2026-12-01T03:00:00.000Z'), // 1 ธ.ค. 10:00 BKK
        category: { id: 'c-inc', name: 'เงินเดือน' },
      },
      {
        id: 't2',
        type: 'EXPENSE',
        amountSatang: 90000,
        occurredAt: new Date('2026-12-01T18:00:00.000Z'), // 2 ธ.ค. 01:00 BKK
        category: { id: 'c-food', name: 'อาหาร' },
      },
      {
        id: 't3',
        type: 'EXPENSE',
        amountSatang: 120000,
        occurredAt: new Date('2026-12-05T05:00:00.000Z'), // 5 ธ.ค. 12:00 BKK
        category: { id: 'c-shop', name: 'ช้อปปิ้ง' },
      },
    ]);
    prisma.budget.findMany.mockResolvedValue([
      { id: 'b1', categoryId: 'c-food', month: '2026-12', limitSatang: 100000, category: { id: 'c-food', name: 'อาหาร' } },
      { id: 'b2', categoryId: 'c-shop', month: '2026-12', limitSatang: 100000, category: { id: 'c-shop', name: 'ช้อปปิ้ง' } },
    ]);

    const res = await service.getDashboard({ lineUserId: 'U123' }, '2026-12');

    expect(res.totals).toEqual({
      incomeSatang: 500000,
      expenseSatang: 210000,
      netSatang: 290000,
      txCount: 3,
    });
    expect(res.breakdown[0]).toEqual({ category: 'ช้อปปิ้ง', totalSatang: 120000, count: 1 });
    expect(res.daily.find((d) => d.day === 2)?.expenseSatang).toBe(90000);
    expect(res.budgets.map((b) => ({ name: b.categoryName, status: b.status, percent: b.percent }))).toEqual([
      { name: 'ช้อปปิ้ง', status: 'OVER', percent: 120 },
      { name: 'อาหาร', status: 'WARNING', percent: 90 },
    ]);
  });

  it('rejects non-positive amount when creating a transaction', async () => {
    await expect(
      service.createTransaction({ lineUserId: 'U123' }, { type: 'EXPENSE', note: 'กาแฟ', amountSatang: 0 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('unlocks linked slip status to REJECTED when deleting a slip transaction', async () => {
    prisma.transaction.findFirst.mockResolvedValue({ id: 't9', userId: 'u1', slipId: 's9' });
    prisma.transaction.delete.mockResolvedValue({});
    prisma.slip.update.mockResolvedValue({});

    const res = await service.deleteTransaction({ lineUserId: 'U123' }, 't9');

    expect(res).toEqual({ ok: true });
    expect(prisma.slip.update).toHaveBeenCalledWith({
      where: { id: 's9' },
      data: { status: 'REJECTED' },
    });
  });

  it('throws NotFoundException when deleting another user transaction', async () => {
    prisma.transaction.findFirst.mockResolvedValue(null);
    await expect(service.deleteTransaction({ lineUserId: 'U123' }, 'missing')).rejects.toThrow(NotFoundException);
  });
});