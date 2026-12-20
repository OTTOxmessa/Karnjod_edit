/** error ชั่วคราวที่ลองใหม่แล้วมีโอกาสผ่าน: 503 คนใช้เยอะ, 500, 429 โควตา/ถี่เกิน, timeout */
export function isTransientError(err: unknown): boolean {
  const s = String((err as { message?: string })?.message ?? err);
  return /\b(429|500|503)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|INTERNAL|ETIMEDOUT|TIMEOUT|AbortError/i.test(s);
}

export type RetryOptions = {
  retriesPerModel?: number;
  baseDelayMs?: number;
  /** timestamp (ms) ที่ห้ามเริ่มลองใหม่เกินเวลานี้ */
  deadlineAt?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (model: string, attempt: number, err: unknown) => void;
};

/**
 * เรียกรุ่นหลักก่อน ถ้าเจอ error ชั่วคราวให้รอแล้วลองใหม่ ครบแล้วค่อยสลับไปรุ่นสำรอง
 * รองรับ deadlineAt เพื่อไม่ให้วนรอเกินเวลาสูงสุดของงาน
 */
export async function callWithFallback<T>(
  models: string[],
  call: (model: string) => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const retries = opts.retriesPerModel ?? 1;
  const base = opts.baseDelayMs ?? 1000;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let lastErr: unknown;

  for (const model of models) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (opts.deadlineAt && Date.now() >= opts.deadlineAt) {
        throw lastErr ?? new Error('AI_DEADLINE_EXCEEDED');
      }
      try {
        return await call(model);
      } catch (err) {
        lastErr = err;
        if (!isTransientError(err)) throw err;
        opts.onRetry?.(model, attempt, err);
        if (attempt < retries) {
          const waitMs = base * (attempt + 1);
          if (opts.deadlineAt && Date.now() + waitMs >= opts.deadlineAt) {
            break; // เวลาไม่พอรอ retry รุ่นเดิม → ข้ามไปรุ่นสำรองหรือจบ
          }
          await sleep(waitMs);
        }
      }
    }
  }
  throw lastErr;
}