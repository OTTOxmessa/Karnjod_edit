import { Logger } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { ZodType } from 'zod';
import { AiProvider, CategoryOption } from './ai-provider.interface';
import { ParseResult, ParseResultSchema, SlipData, SlipSchema } from './schemas';
import { callWithFallback } from './retry';

const PARSE_SYSTEM = `คุณคือผู้ช่วยจดรายรับรายจ่ายชื่อ "ค้านจด"
แปลงข้อความของผู้ใช้ (ภาษาใดก็ได้) เป็นรายการรายรับ/รายจ่าย
กฎ:
- หนึ่งข้อความอาจมีหลายรายการ
- amountBaht เป็นจำนวนเงินบาท ถ้าผู้ใช้ใช้สกุลเงินอื่นหรือไม่มีตัวเลขชัดเจน ให้ items เป็น [] แล้วถามกลับใน needsClarification
- note สั้นๆ เป็นภาษาเดียวกับที่ผู้ใช้พิมพ์
- category ต้องเป็นชื่อจากรายการที่ให้เท่านั้น และต้องตรงกับ type
- ถ้าข้อความไม่ใช่เรื่องรายรับรายจ่าย ให้ items เป็น [] และ needsClarification อธิบายสั้นๆ ว่าพิมพ์อย่างไร
- ห้ามเดายอดเงินเอง`;

const SLIP_SYSTEM = `อ่านรูปสลิปโอนเงินหรือใบเสร็จ แล้วตอบเป็น JSON
- amountBaht: ยอดเงินรวมเป็นบาท
- datetime: วันเวลาแบบ ISO 8601 ถ้าอ่านได้ ไม่ได้ให้ null
- receiverName: ชื่อผู้รับเงินหรือร้านค้า ไม่ได้ให้ null
- bank: ชื่อธนาคารหรือแอปที่ออกสลิป ไม่ได้ให้ null`;

/** ใช้ Gemini ผ่าน @google/genai — ตอบเป็น JSON ตาม schema แล้วตรวจซ้ำด้วย Zod */
export class GeminiProvider implements AiProvider {
  private readonly client: GoogleGenAI;
  private readonly logger = new Logger(GeminiProvider.name);

  /** models = [รุ่นหลัก, รุ่นสำรอง...] — รุ่นหลักคนใช้เยอะ (503) จะสลับไปรุ่นถัดไป */
  constructor(
    apiKey: string,
    private readonly models: string[],
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async parseTransactions(text: string, categories: CategoryOption[]): Promise<ParseResult> {
    const names = [...new Set(categories.map((c) => c.name))];
    const catList = categories.map((c) => `- ${c.name} (${c.type})`).join('\n');
    const schema = {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
              note: { type: 'string' },
              amountBaht: { type: 'number' },
              category: { type: 'string', enum: names },
            },
            required: ['type', 'note', 'amountBaht', 'category'],
          },
        },
        needsClarification: { type: ['string', 'null'] },
      },
      required: ['items', 'needsClarification'],
    };
    return this.generateJson(
      `${PARSE_SYSTEM}\n\nหมวดที่ใช้ได้:\n${catList}`,
      [{ text }],
      schema,
      ParseResultSchema,
    );
  }

  async readSlip(image: Buffer, mimeType: string): Promise<SlipData> {
    const schema = {
      type: 'object',
      properties: {
        amountBaht: { type: 'number' },
        datetime: { type: ['string', 'null'] },
        receiverName: { type: ['string', 'null'] },
        bank: { type: ['string', 'null'] },
      },
      required: ['amountBaht', 'datetime', 'receiverName', 'bank'],
    };
    return this.generateJson(
      SLIP_SYSTEM,
      [{ inlineData: { mimeType, data: image.toString('base64') } }],
      schema,
      SlipSchema,
    );
  }

  private async generateJson<T>(
    system: string,
    parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[],
    jsonSchema: object,
    validator: ZodType<T>,
  ): Promise<T> {
    const res = await callWithFallback(
      this.models,
      (model) =>
        this.client.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction: system,
            temperature: 0,
            responseMimeType: 'application/json',
            responseJsonSchema: jsonSchema,
          },
        }),
      {
        onRetry: (model, attempt, err) =>
          this.logger.warn(`${model} attempt ${attempt + 1} failed, retrying: ${String((err as Error)?.message ?? err).slice(0, 120)}`),
      },
    );
    const raw = res.text;
    if (!raw) throw new Error('AI returned an empty response');
    return validator.parse(JSON.parse(raw)); // ไม่ผ่าน schema = throw ไม่เขียนลงฐานข้อมูล
  }
}
