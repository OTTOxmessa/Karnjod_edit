import { callWithFallback, isTransientError } from './retry';

const busy = () => new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}');
const noSleep = async () => undefined;

describe('callWithFallback', () => {
  it('ลองรุ่นหลักซ้ำเมื่อเจอ 503 แล้วสำเร็จ', async () => {
    const calls: string[] = [];
    let n = 0;
    const out = await callWithFallback(['main', 'backup'], async (m) => {
      calls.push(m);
      if (n++ === 0) throw busy();
      return 'ok';
    }, { sleep: noSleep });
    expect(out).toBe('ok');
    expect(calls).toEqual(['main', 'main']);
  });

  it('รุ่นหลักล่มต่อเนื่อง → สลับไปรุ่นสำรอง', async () => {
    const calls: string[] = [];
    const out = await callWithFallback(['main', 'backup'], async (m) => {
      calls.push(m);
      if (m === 'main') throw busy();
      return 'ok';
    }, { sleep: noSleep });
    expect(out).toBe('ok');
    expect(calls).toEqual(['main', 'main', 'backup']);
  });

  it('error ที่ไม่ใช่ชั่วคราว (เช่น 400) ไม่ลองซ้ำ', async () => {
    let n = 0;
    await expect(
      callWithFallback(['main', 'backup'], async () => {
        n++;
        throw new Error('400 INVALID_ARGUMENT');
      }, { sleep: noSleep }),
    ).rejects.toThrow('400');
    expect(n).toBe(1);
  });

  it('ล่มทุกรุ่น → โยน error สุดท้าย', async () => {
    await expect(
      callWithFallback(['main', 'backup'], async () => { throw busy(); }, { sleep: noSleep }),
    ).rejects.toThrow('503');
  });

  it('isTransientError', () => {
    expect(isTransientError(busy())).toBe(true);
    expect(isTransientError(new Error('403 PERMISSION_DENIED'))).toBe(false);
  });
});
