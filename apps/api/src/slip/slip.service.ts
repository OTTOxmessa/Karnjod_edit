import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { SlipData } from '../ai/schemas';
import { SavedTx, TransactionService } from '../finance/transaction.service';
import { guessCategory } from '../finance/categorize';
import { decodeQr, prepareImage } from './image';
import { SlipDraft, slipDraftFrom } from './slip-draft';
import { SLIP_STORAGE, SlipStorage } from './storage';

export type PendingSlip = SlipDraft & { slipId: string; possibleDuplicate: boolean };

export type ReceiveResult =
  | { kind: 'pending'; slip: PendingSlip }
  | { kind: 'duplicate'; note: string; amountSatang: number; occurredAt: Date }
  | { kind: 'rejected'; reason: string };

const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

@Injectable()
export class SlipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tx: TransactionService,
    private readonly ai: AiService,
    @Inject(SLIP_STORAGE) private readonly storage: SlipStorage,
  ) {}

  /**
   * รับรูปจากแชท (FR-05, FR-06): อ่าน QR กันซ้ำ → AI อ่านรูป → เก็บรูป → สร้างสลิปสถานะ PENDING รอผู้ใช้กดยืนยัน
   */
  async receive(lineUserId: string, image: Buffer): Promise<ReceiveResult> {
    const user = await this.tx.upsertUser(lineUserId);
    const transRef = await decodeQr(image).catch(() => null);

    if (transRef) {
      const existing = await this.prisma.slip.findUnique({
        where: { userId_transRef: { userId: user.id, transRef } },
        include: { transaction: true },
      });
      if (existing?.status === 'CONFIRMED' && existing.transaction) {
        return {
          kind: 'duplicate',
          note: existing.transaction.note,
          amountSatang: existing.transaction.amountSatang,
          occurredAt: existing.transaction.occurredAt,
        };
      }
      if (existing?.status === 'PENDING' && existing.rawAiJson) {
        const again = slipDraftFrom(existing.rawAiJson as SlipData, existing.createdAt);
        if (again.ok) return { kind: 'pending', slip: { ...again.draft, slipId: existing.id, possibleDuplicate: false } };
      }
    }

    const jpeg = await prepareImage(image);
    const categories = await this.tx.categoryOptions(lineUserId);
    const data = await this.ai.readSlip(jpeg, 'image/jpeg', categories);
    const parsed = slipDraftFrom(data);
    if (!parsed.ok) return { kind: 'rejected', reason: parsed.reason };
    const draft = parsed.draft;

    // สลิปที่ไม่มี QR (เช่น ใบเสร็จ): เตือนถ้ามียอดเท่ากันในเวลาใกล้กันที่บันทึกจากสลิปแล้ว
    const near = await this.prisma.transaction.findFirst({
      where: {
        userId: user.id,
        source: 'SLIP',
        amountSatang: draft.amountSatang,
        occurredAt: {
          gte: new Date(draft.occurredAt.getTime() - DUPLICATE_WINDOW_MS),
          lte: new Date(draft.occurredAt.getTime() + DUPLICATE_WINDOW_MS),
        },
      },
    });

    const imageKey = await this.storage.save(user.id, jpeg, 'jpg');
    const raw = data as unknown as Prisma.InputJsonValue;
    const slip = transRef
      ? await this.prisma.slip.upsert({
          where: { userId_transRef: { userId: user.id, transRef } },
          create: { userId: user.id, imageKey, transRef, rawAiJson: raw, status: 'PENDING' },
          update: { imageKey, rawAiJson: raw, status: 'PENDING' }, // เคยกด "ไม่บันทึก" แล้วส่งใหม่
        })
      : await this.prisma.slip.create({ data: { userId: user.id, imageKey, rawAiJson: raw, status: 'PENDING' } });

    return { kind: 'pending', slip: { ...draft, slipId: slip.id, possibleDuplicate: !!near } };
  }

  /** ผู้ใช้กด "บันทึก" — คืน null ถ้าไม่ใช่ของผู้ใช้/ไม่อยู่ในสถานะรอ */
  async confirm(lineUserId: string, slipId: string): Promise<SavedTx | null> {
    const slip = await this.prisma.slip.findFirst({
      where: { id: slipId, user: { lineUserId }, status: 'PENDING' },
    });
    if (!slip?.rawAiJson) return null;
    const parsed = slipDraftFrom(slip.rawAiJson as SlipData, slip.createdAt);
    if (!parsed.ok) return null;
    const d = parsed.draft;

    const categories = await this.tx.categoriesFor(slip.userId);
    const category =
      categories.find((c) => c.name === d.categoryName && c.type === d.type) ??
      guessCategory(d.note, d.type, categories);

    const created = await this.prisma.$transaction(async (db: Prisma.TransactionClient) => {
      const t = await db.transaction.create({
        data: {
          userId: slip.userId,
          categoryId: category?.id ?? null,
          type: d.type,
          amountSatang: d.amountSatang,
          note: d.note,
          occurredAt: d.occurredAt,
          source: 'SLIP',
          slipId: slip.id,
        },
      });
      await db.slip.update({ where: { id: slip.id }, data: { status: 'CONFIRMED' } });
      return t;
    });
    return {
      id: created.id,
      type: d.type,
      note: d.note,
      amountSatang: d.amountSatang,
      categoryName: category?.name ?? 'ไม่มีหมวด',
    };
  }

  /** ผู้ใช้กด "ไม่บันทึก" */
  async reject(lineUserId: string, slipId: string): Promise<boolean> {
    const r = await this.prisma.slip.updateMany({
      where: { id: slipId, user: { lineUserId }, status: 'PENDING' },
      data: { status: 'REJECTED' },
    });
    return r.count > 0;
  }
}
