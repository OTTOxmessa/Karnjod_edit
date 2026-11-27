import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LocalSlipStorage } from './storage';

describe('LocalSlipStorage', () => {
  it('บันทึกแล้วอ่านกลับได้ และกัน path แปลกๆ', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'slips-'));
    const s = new LocalSlipStorage(dir);
    const key = await s.save('user/../x', Buffer.from('hello'), 'jpg');
    expect(key).toMatch(/^userx\/[0-9a-f-]+\.jpg$/);
    expect((await s.read(key)).toString()).toBe('hello');
    await expect(s.read('../../etc/passwd')).rejects.toThrow('invalid key');
  });
});
