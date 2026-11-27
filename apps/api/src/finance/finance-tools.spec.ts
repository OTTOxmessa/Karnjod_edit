import { FinanceTools, FINANCE_TOOLS } from './finance-tools';
import { TransactionService } from './transaction.service';

function fakeTx() {
  const calls: { fn: string; args: unknown[] }[] = [];
  const tx = {
    totalsBetween: async (...args: unknown[]) => {
      calls.push({ fn: 'totals', args });
      return { incomeSatang: 1500000, expenseSatang: 6550 };
    },
    breakdownBetween: async (...args: unknown[]) => {
      calls.push({ fn: 'breakdown', args });
      return [{ category: 'อาหารและเครื่องดื่ม', totalSatang: 6550, count: 2 }];
    },
    listBetween: async (...args: unknown[]) => {
      calls.push({ fn: 'list', args });
      return [];
    },
  } as unknown as TransactionService;
  return { tx, calls };
}

describe('FinanceTools', () => {
  it('get_totals แปลงสตางค์เป็นบาท และใช้ userId จากโค้ด', async () => {
    const { tx, calls } = fakeTx();
    const run = new FinanceTools(tx).executorFor('U123');
    expect(await run('get_totals', { from: '2026-11-01', to: '2026-11-27' })).toEqual({
      incomeBaht: 15000,
      expenseBaht: 65.5,
    });
    expect(calls[0].args[0]).toBe('U123');
    expect((calls[0].args[1] as Date).toISOString()).toBe('2026-10-31T17:00:00.000Z');
  });

  it('args ไม่ถูกต้องหรือชื่อฟังก์ชันแปลก → throw (AI จะได้ error กลับไป)', async () => {
    const run = new FinanceTools(fakeTx().tx).executorFor('U1');
    await expect(run('get_totals', { from: 'เมื่อวาน', to: '2026-11-27' })).rejects.toThrow();
    await expect(run('get_category_breakdown', { from: '2026-11-01', to: '2026-11-27', type: 'X' })).rejects.toThrow();
    await expect(run('drop_table', {})).rejects.toThrow('unknown tool');
  });

  it('มี tool ครบ 3 ตัว และไม่มีตัวไหนให้ AI ส่ง userId เอง', () => {
    expect(FINANCE_TOOLS.map((t) => t.name)).toEqual(['get_totals', 'get_category_breakdown', 'list_transactions']);
    expect(JSON.stringify(FINANCE_TOOLS)).not.toMatch(/user/i);
  });
});
