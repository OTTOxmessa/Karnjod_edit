import { ParseResult, SlipData } from './schemas';

export const AI_PROVIDER = Symbol('AI_PROVIDER');

export type CategoryOption = { name: string; type: 'INCOME' | 'EXPENSE' };

/** ฟังก์ชันที่ให้ AI เรียกได้ (tool calling) — โค้ดเราเป็นคนรันจริง AI แค่เลือกและส่ง args */
export type ToolDef = { name: string; description: string; parameters: object };
export type ToolExecutor = (name: string, args: Record<string, unknown>) => Promise<unknown>;

/**
 * ชั้นคั่นระหว่างแอปกับผู้ให้บริการ AI (หลัก Dependency Inversion)
 * จะเปลี่ยนค่าย AI ก็แค่เขียนคลาสใหม่ที่ implement interface นี้
 */
export interface AiProvider {
  parseTransactions(text: string, categories: CategoryOption[]): Promise<ParseResult>;
  readSlip(image: Buffer, mimeType: string, categories: CategoryOption[]): Promise<SlipData>;
  answerWithTools(system: string, question: string, tools: ToolDef[], execute: ToolExecutor): Promise<string>;
  writeText(system: string, prompt: string): Promise<string>;
}
