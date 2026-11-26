import { isQuotaError } from './ai.service';

describe('isQuotaError', () => {
  it('จับ error โควตาเต็มของ Gemini', () => {
    expect(isQuotaError(new Error('got status: 429 Too Many Requests'))).toBe(true);
    expect(isQuotaError({ message: 'RESOURCE_EXHAUSTED: quota' })).toBe(true);
    expect(isQuotaError(new Error('500 internal'))).toBe(false);
  });
});
