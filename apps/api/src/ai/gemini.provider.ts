import { Logger } from '@nestjs/common';
import { Content, GoogleGenAI, Part } from '@google/genai';
import { ZodType } from 'zod';
import { AiProvider, CategoryOption, ToolDef, ToolExecutor } from './ai-provider.interface';
import { ParseResult, ParseResultSchema, SlipData, SlipSchema } from './schemas';
import { callWithFallback } from './retry';

const PARSE_SYSTEM = `คุณคือผู้ช่วยจดรายรับรายจ่ายชื่อ "ค้านจด"
แปลงข้อความของผู้ใช้ (ภาษาใดก็ได้) เป็นรายการรายรับ/รายจ่าย
intent:
- record = ผู้ใช้บอกรายการที่จ่ายหรือได้รับ
- question = ผู้ใช้ถามเรื่องเงินของตัวเอง เช่น "เดือนนี้ค่ากินเท่าไหร่" (items ต้องเป็น [] และ needsClarification เป็น null)
- other = อย่างอื่น
กฎ:
- หนึ่งข้อความอาจมีหลายรายการ
- amountBaht เป็นจำนวนเงินบาท ถ้าผู้ใช้ใช้สกุลเงินอื่นหรือไม่มีตัวเลขชัดเจน ให้ items เป็น [] แล้วถามกลับใน needsClarification
- note สั้นๆ เป็นภาษาเดียวกับที่ผู้ใช้พิมพ์
- category ต้องเป็นชื่อจากรายการที่ให้เท่านั้น และต้องตรงกับ type
- ถ้าข้อความไม่ใช่เรื่องรายรับรายจ่าย ให้ items เป็น [] และ needsClarification อธิบายสั้นๆ ว่าพิมพ์อย่างไร
- ห้ามเดายอดเงินเอง`;

const SLIP_SYSTEM = `อ่านรูปที่ผู้ใช้ส่งมา แล้วตอบเป็น JSON
- kind: transfer_slip = สลิปโอนเงิน/จ่ายเงินจากแอปธนาคาร, receipt = ใบเสร็จร้านค้า, other = รูปอื่น
- type: EXPENSE เมื่อผู้ใช้จ่ายหรือโอนออก (ปกติของสลิปและใบเสร็จ), INCOME เมื่อรูปบอกชัดว่าเป็นเงินเข้า
- amountBaht: ยอดเงินรวมเป็นบาท ถ้าไม่ใช่สลิป/ใบเสร็จหรืออ่านไม่ได้ให้ null
- datetime: วันเวลาตามที่พิมพ์บนสลิป แปลงเป็น ISO 8601 ปี ค.ศ. พร้อม +07:00 (สลิปไทยมักเป็นปี พ.ศ. เช่น 69 = 2026) อ่านไม่ได้ให้ null
- receiverName: ชื่อผู้รับเงินหรือชื่อร้าน ไม่มีให้ null
- bank: ธนาคารหรือแอปที่ออกสลิป ไม่มีให้ null
- note: คำอธิบายสั้นภาษาไทย เช่น "โอนให้ ร้านป้าแดง" หรือ "ใบเสร็จ 7-Eleven"
- category: เลือกจากรายการหมวดที่ให้เท่านั้น และต้องตรงกับ type
- ห้ามเดาตัวเลขที่ไม่เห็นในรูป`;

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
        intent: { type: 'string', enum: ['record', 'question', 'other'] },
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
      required: ['intent', 'items', 'needsClarification'],
    };
    return this.generateJson(
      `${PARSE_SYSTEM}\n\nหมวดที่ใช้ได้:\n${catList}`,
      [{ text }],
      schema,
      ParseResultSchema,
    );
  }

  async readSlip(image: Buffer, mimeType: string, categories: CategoryOption[]): Promise<SlipData> {
    const names = [...new Set(categories.map((c) => c.name))];
    const catList = categories.map((c) => `- ${c.name} (${c.type})`).join('\n');
    const nullable = (type: string) => ({ type: [type, 'null'] });
    const schema = {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['transfer_slip', 'receipt', 'other'] },
        type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
        amountBaht: nullable('number'),
        datetime: nullable('string'),
        receiverName: nullable('string'),
        bank: nullable('string'),
        note: { type: 'string' },
        category: { type: 'string', enum: names },
      },
      required: ['kind', 'type', 'amountBaht', 'datetime', 'receiverName', 'bank', 'note', 'category'],
    };
    return this.generateJson(
      `${SLIP_SYSTEM}\n\nหมวดที่ใช้ได้:\n${catList}`,
      [{ inlineData: { mimeType, data: image.toString('base64') } }],
      schema,
      SlipSchema,
    );
  }

  /** ถามตอบด้วย tool calling: AI เลือกฟังก์ชัน → โค้ดเรารันจริง → ส่งผลกลับ → AI เรียบเรียงคำตอบ */
  async answerWithTools(
    system: string,
    question: string,
    tools: ToolDef[],
    execute: ToolExecutor,
  ): Promise<string> {
    const contents: Content[] = [{ role: 'user', parts: [{ text: question }] }];
    const functionDeclarations = tools.map((t) => ({
      name: t.name,
      description: t.description,
      parametersJsonSchema: t.parameters,
    }));
    for (let turn = 0; turn < 4; turn++) {
      const res = await this.generate((model) =>
        this.client.models.generateContent({
          model,
          contents,
          config: { systemInstruction: system, temperature: 0, tools: [{ functionDeclarations }] },
        }),
      );
      const calls = res.functionCalls ?? [];
      if (calls.length === 0) return (res.text ?? '').trim();

      const modelTurn = res.candidates?.[0]?.content;
      if (modelTurn) contents.push(modelTurn); // ต้องส่งกลับทั้งก้อน (มี thought signature)
      const responses: Part[] = [];
      for (const call of calls) {
        let result: unknown;
        try {
          result = await execute(call.name ?? '', call.args ?? {});
        } catch (e) {
          result = { error: String((e as Error)?.message ?? e) };
        }
        responses.push({ functionResponse: { id: call.id, name: call.name, response: { result } } });
      }
      contents.push({ role: 'user', parts: responses });
    }
    throw new Error('AI used too many tool calls');
  }

  /** ข้อความธรรมดา (เช่น คำแนะนำท้ายสรุปเดือน) */
  async writeText(system: string, prompt: string): Promise<string> {
    const res = await this.generate((model) =>
      this.client.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: { systemInstruction: system, temperature: 0.4 },
      }),
    );
    return (res.text ?? '').trim();
  }

  /** เรียก Gemini พร้อมลองใหม่/สลับรุ่นเมื่อเจอ error ชั่วคราว */
  private generate<R>(call: (model: string) => Promise<R>): Promise<R> {
    return callWithFallback(this.models, call, {
      onRetry: (model, attempt, err) =>
        this.logger.warn(
          `${model} attempt ${attempt + 1} failed, retrying: ${String((err as Error)?.message ?? err).slice(0, 120)}`,
        ),
    });
  }

  private async generateJson<T>(
    system: string,
    parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[],
    jsonSchema: object,
    validator: ZodType<T>,
  ): Promise<T> {
    const res = await this.generate((model) =>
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
    );
    const raw = res.text;
    if (!raw) throw new Error('AI returned an empty response');
    return validator.parse(JSON.parse(raw)); // ไม่ผ่าน schema = throw ไม่เขียนลงฐานข้อมูล
  }
}
