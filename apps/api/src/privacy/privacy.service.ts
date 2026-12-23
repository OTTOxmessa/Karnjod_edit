import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { PRIVACY_POLICY_VERSION } from '../legal/legal-pages';
import type { LiffUser } from '../liff-api/liff-auth.guard';

const DELETE_CONFIRM_TEXT = 'ลบข้อมูลทั้งหมด';

@Injectable()
export class PrivacyService {
  private readonly logger = new Logger(PrivacyService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getStatus(liffUser: LiffUser) {
    const user = await this.prisma.user.upsert({
      where: { lineUserId: liffUser.lineUserId },
      create: {
        lineUserId: liffUser.lineUserId,
        displayName: liffUser.displayName ?? null,
      },
      update: liffUser.displayName ? { displayName: liffUser.displayName } : {},
      select: {
        displayName: true,
        consentAcceptedAt: true,
        consentVersion: true,
        _count: {
          select: {
            transactions: true,
            slips: true,
            budgets: true,
            generatedReports: true,
            reportTemplates: true,
          },
        },
      },
    });

    return {
      displayName: user.displayName,
      consentAcceptedAt: user.consentAcceptedAt?.toISOString() ?? null,
      consentVersion: user.consentVersion,
      currentPolicyVersion: PRIVACY_POLICY_VERSION,
      needsConsent:
        !user.consentAcceptedAt || user.consentVersion !== PRIVACY_POLICY_VERSION,
      counts: {
        transactions: user._count.transactions,
        slips: user._count.slips,
        budgets: user._count.budgets,
        reports: user._count.generatedReports,
        templates: user._count.reportTemplates,
      },
    };
  }

  async acceptConsent(liffUser: LiffUser) {
    const now = new Date();
    const updated = await this.prisma.user.upsert({
      where: { lineUserId: liffUser.lineUserId },
      create: {
        lineUserId: liffUser.lineUserId,
        displayName: liffUser.displayName ?? null,
        consentAcceptedAt: now,
        consentVersion: PRIVACY_POLICY_VERSION,
      },
      update: {
        ...(liffUser.displayName ? { displayName: liffUser.displayName } : {}),
        consentAcceptedAt: now,
        consentVersion: PRIVACY_POLICY_VERSION,
      },
      select: { consentAcceptedAt: true, consentVersion: true },
    });

    return {
      ok: true,
      consentAcceptedAt: updated.consentAcceptedAt?.toISOString() ?? null,
      consentVersion: updated.consentVersion,
    };
  }

  async deleteAccount(lineUserId: string, confirmText?: string) {
    if (confirmText?.trim() !== DELETE_CONFIRM_TEXT) {
      throw new BadRequestException(`กรุณาพิมพ์ "${DELETE_CONFIRM_TEXT}" เพื่อยืนยัน`);
    }

    // 1. แปลง lineUserId -> User.id และลบข้อมูลส่วนตัวใน transaction เดียวกันตามลำดับ FK
    const { fileKeys, mode } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { lineUserId },
        select: { id: true },
      });
      if (!user) throw new NotFoundException('ไม่พบผู้ใช้งาน');
      const userId = user.id;

      const [slips, reports] = await Promise.all([
        tx.slip.findMany({ where: { userId }, select: { imageKey: true } }),
        tx.generatedReport.findMany({
          where: { userId, storageKey: { not: null } },
          select: { storageKey: true },
        }),
      ]);

      const keys = [
        ...slips.map((s) => s.imageKey),
        ...reports.map((r) => r.storageKey).filter((k): k is string => Boolean(k)),
      ];

      await tx.aiLog.deleteMany({ where: { job: { userId } } });
      await tx.aiJob.deleteMany({ where: { userId } });
      await tx.generatedReport.deleteMany({ where: { userId } });
      await tx.reportTemplate.deleteMany({ where: { userId } });
      await tx.transaction.deleteMany({ where: { userId } });
      await tx.slip.deleteMany({ where: { userId } });
      await tx.budget.deleteMany({ where: { userId } });
      await tx.category.deleteMany({ where: { userId } });

      // ตรวจประวัติหารบิลกลุ่ม (กัน FK พังและไม่ทำให้บิลของคนอื่นคลาดเคลื่อน)
      const [memberCount, expenseCount, shareCount, settlementCount] = await Promise.all([
        tx.groupMember.count({ where: { userId } }),
        tx.groupExpense.count({ where: { paidBy: userId } }),
        tx.expenseShare.count({ where: { userId } }),
        tx.settlement.count({
          where: { OR: [{ fromUser: userId }, { toUser: userId }] },
        }),
      ]);

      const hasGroupHistory =
        memberCount + expenseCount + shareCount + settlementCount > 0;

      if (hasGroupHistory) {
        await tx.user.update({
          where: { id: userId },
          data: {
            lineUserId: `deleted_${userId}`,
            displayName: 'ผู้ใช้ที่ลบบัญชีแล้ว',
            pendingAction: null,
            pendingTxId: null,
            pendingUntil: null,
            consentAcceptedAt: null,
            consentVersion: null,
          },
        });
        return { fileKeys: keys, mode: 'anonymized' as const };
      }

      await tx.user.delete({ where: { id: userId } });
      return { fileKeys: keys, mode: 'deleted' as const };
    });

    // 2. ลบไฟล์จริงในโฟลเดอร์ STORAGE_LOCAL_DIR หลัง commit สำเร็จ
    const deletedFiles = await this.deleteLocalFilesBestEffort(fileKeys);

    return { ok: true, mode, deletedFiles };
  }

  private async deleteLocalFilesBestEffort(keys: string[]): Promise<number> {
    if ((process.env.STORAGE_DRIVER ?? 'local') !== 'local' || keys.length === 0) {
      return 0;
    }
    const root = resolve(process.env.STORAGE_LOCAL_DIR ?? './storage');
    let removed = 0;

    for (const key of keys) {
      const target = resolve(root, key);
      if (!target.startsWith(root + sep)) continue; // กัน path traversal
      try {
        await unlink(target);
        removed += 1;
      } catch (e) {
        this.logger.warn(`Could not remove file ${key}: ${(e as Error).message}`);
      }
    }
    return removed;
  }
}