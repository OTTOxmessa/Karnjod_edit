import { ParseResult, SlipData } from './schemas';

export const AI_PROVIDER = Symbol('AI_PROVIDER');

export type CategoryOption = { name: string; type: 'INCOME' | 'EXPENSE' };

/**
 * ชั้นคั่นระหว่างแอปกับผู้ให้บริการ AI (หลัก Dependency Inversion)
 * จะเปลี่ยนค่าย AI ก็แค่เขียนคลาสใหม่ที่ implement interface นี้
 */
export interface AiProvider {
  parseTransactions(text: string, categories: CategoryOption[]): Promise<ParseResult>;
  readSlip(image: Buffer, mimeType: string): Promise<SlipData>;
}
