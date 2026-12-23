import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LiffAuthGuard, LiffRequest } from './liff-auth.guard';

function makeContext(req: LiffRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('LiffAuthGuard', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('rejects requests without Bearer token', async () => {
    const config = { get: jest.fn() } as unknown as ConfigService;
    const guard = new LiffAuthGuard(config);
    await expect(guard.canActivate(makeContext({ headers: {} }))).rejects.toThrow(UnauthorizedException);
  });

  it('verifies LINE ID token and caches subsequent calls', async () => {
    const config = {
      get: jest.fn((key: string) => (key === 'LINE_LOGIN_CHANNEL_ID' ? '200999' : undefined)),
    } as unknown as ConfigService;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        sub: 'U_USER_1',
        name: 'Otto',
        exp: Math.floor(Date.now() / 1000) + 300,
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const guard = new LiffAuthGuard(config);
    const req1: LiffRequest = { headers: { authorization: 'Bearer valid-token' } };
    const req2: LiffRequest = { headers: { authorization: 'Bearer valid-token' } };

    expect(await guard.canActivate(makeContext(req1))).toBe(true);
    expect(req1.liffUser?.lineUserId).toBe('U_USER_1');

    // เรียกซ้ำด้วย token เดิมควรได้จาก cache ไม่ยิง LINE API ซ้ำ
    expect(await guard.canActivate(makeContext(req2))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});