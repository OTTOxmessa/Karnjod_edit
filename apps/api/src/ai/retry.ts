/** error ชั่วคราวที่ลองใหม่แล้วมีโอกาสผ่าน: 503 คนใช้เยอะ, 500, 429 โควตา/ถี่เกิน */
export function isTransientError(err: unknown): boolean {
  const s = String((err as { message?: string })?.message ?? err);
  return /\b(429|500|503)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|INTERNAL/.test(s);
}

export type RetryOptions = {
  retriesPerModel?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (model: string, attempt: number, err: unknown) => void;
};

/**
 * เรียกรุ่นหลักก่อน ถ้าเจอ error ชั่วคราวให้รอแล้วลองใหม่ ครบแล้วค่อยสลับไปรุ่นสำรอง
 * ตั้งค่าเริ่มต้นให้จบไม่เกินราว 10 วินาที เพราะ reply token ของ LINE ใช้ได้ราว 1 นาที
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
      try {
        return await call(model);
      } catch (err) {
        lastErr = err;
        if (!isTransientError(err)) throw err; // เช่น key ผิด, schema ผิด — ลองใหม่ไม่ช่วย
        opts.onRetry?.(model, attempt, err);
        if (attempt < retries) await sleep(base * (attempt + 1));
      }
    }
  }
  throw lastErr;
}
