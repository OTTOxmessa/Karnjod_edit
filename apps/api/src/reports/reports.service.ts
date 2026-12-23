import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Prisma, ReportFormat, TxType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OBJECT_STORAGE, ObjectStorage } from '../storage/storage.interface';
import { AiService } from '../ai/ai.service';
import { LiffUser } from '../liff-api/liff-auth.guard';
import {
  formatBahtNumber,
  formatBkkDate,
  formatIsoDateBkk,
  parseReportConfig,
  ReportConfig,
  ReportDataset,
  ReportDesign,
  sanitizeHexColor,
  sanitizeTheme,
} from './report-config';
import { buildCsvBuffer } from './report-csv';
import { buildExcelBuffer } from './report-excel';
import { buildPdfBuffer } from './report-pdf';

const BKK_OFFSET_MS = 7 * 3600_000;
const DOWNLOAD_TTL_MS = 15 * 60_000;
const REPORT_RETENTION_DAYS = 7;

export type ReportFilterInput = {
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD
  type?: TxType;
  categoryName?: string;
};

export type GenerateReportInput = ReportFilterInput & {
  format: ReportFormat;
  templateId?: string;
  title?: string;
  theme?: string;
  primaryColor?: string;
  config?: unknown;
};

function parseDateRangeBkk(dateFromStr: string, dateToStr: string): { from: Date; to: Date; months: string[] } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFromStr) || !/^\d{4}-\d{2}-\d{2}$/.test(dateToStr)) {
    throw new BadRequestException('รูปแบบวันที่ต้องเป็น YYYY-MM-DD');
  }
  const [y1, m1, d1] = dateFromStr.split('-').map(Number);
  const [y2, m2, d2] = dateToStr.split('-').map(Number);
  const from = new Date(Date.UTC(y1, m1 - 1, d1, -7, 0, 0, 0));
  const to = new Date(Date.UTC(y2, m2 - 1, d2 + 1, -7, 0, 0, 0));
  if (from >= to) {
    throw new BadRequestException('วันเริ่มต้นต้องไม่มากกว่าวันสิ้นสุด');
  }

  const months: string[] = [];
  const cur = new Date(Date.UTC(y1, m1 - 1, 1));
  const end = new Date(Date.UTC(y2, m2 - 1, 1));
  while (cur <= end && months.length < 24) {
    months.push(`${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, '0')}`);
    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return { from, to, months };
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Optional() private readonly ai?: AiService,
  ) {}

  private signingSecret(): string {
    return (
      this.configService.get<string>('REPORT_SIGNING_SECRET') ||
      this.configService.get<string>('LINE_CHANNEL_SECRET') ||
      'karnjod-dev-report-secret'
    );
  }

  createDownloadToken(reportId: string, nowMs = Date.now()): string {
    const exp = nowMs + DOWNLOAD_TTL_MS;
    const sig = createHmac('sha256', this.signingSecret())
      .update(`${reportId}.${exp}`)
      .digest('hex');
    return `${exp}.${sig}`;
  }

  verifyDownloadToken(reportId: string, token: string, nowMs = Date.now()): boolean {
    const [expStr, sig] = (token || '').split('.');
    if (!expStr || !sig) return false;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < nowMs) return false;
    const expected = createHmac('sha256', this.signingSecret())
      .update(`${reportId}.${exp}`)
      .digest('hex');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private async ensureUser(liffUser: LiffUser) {
    return this.prisma.user.upsert({
      where: { lineUserId: liffUser.lineUserId },
      update: liffUser.displayName ? { displayName: liffUser.displayName } : {},
      create: { lineUserId: liffUser.lineUserId, displayName: liffUser.displayName },
    });
  }

  // ---------- Template CRUD (FR-18) ----------

  async listTemplates(liffUser: LiffUser) {
    const user = await this.ensureUser(liffUser);
    const rows = await this.prisma.reportTemplate.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      theme: sanitizeTheme(r.theme),
      primaryColor: sanitizeHexColor(r.primaryColor),
      config: parseReportConfig(r.configJson),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async createTemplate(
    liffUser: LiffUser,
    input: { name: string; theme?: string; primaryColor?: string; config?: unknown },
  ) {
    const user = await this.ensureUser(liffUser);
    const name = input.name.trim();
    if (!name || name.length > 60) throw new BadRequestException('ชื่อเทมเพลตต้องยาว 1-60 ตัวอักษร');
    const config = parseReportConfig(input.config);
    const created = await this.prisma.reportTemplate.create({
      data: {
        userId: user.id,
        name,
        theme: sanitizeTheme(input.theme),
        primaryColor: sanitizeHexColor(input.primaryColor),
        configJson: config as Prisma.InputJsonValue,
      },
    });
    return {
      id: created.id,
      name: created.name,
      theme: sanitizeTheme(created.theme),
      primaryColor: sanitizeHexColor(created.primaryColor),
      config,
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateTemplate(
    liffUser: LiffUser,
    id: string,
    input: { name?: string; theme?: string; primaryColor?: string; config?: unknown },
  ) {
    const user = await this.ensureUser(liffUser);
    const existing = await this.prisma.reportTemplate.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new NotFoundException('ไม่พบเทมเพลตนี้');

    const data: Prisma.ReportTemplateUpdateInput = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name || name.length > 60) throw new BadRequestException('ชื่อเทมเพลตต้องยาว 1-60 ตัวอักษร');
      data.name = name;
    }
    if (input.theme !== undefined) data.theme = sanitizeTheme(input.theme);
    if (input.primaryColor !== undefined) data.primaryColor = sanitizeHexColor(input.primaryColor);
    if (input.config !== undefined) data.configJson = parseReportConfig(input.config) as Prisma.InputJsonValue;

    const updated = await this.prisma.reportTemplate.update({ where: { id: existing.id }, data });
    return {
      id: updated.id,
      name: updated.name,
      theme: sanitizeTheme(updated.theme),
      primaryColor: sanitizeHexColor(updated.primaryColor),
      config: parseReportConfig(updated.configJson),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteTemplate(liffUser: LiffUser, id: string) {
    const user = await this.ensureUser(liffUser);
    const existing = await this.prisma.reportTemplate.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new NotFoundException('ไม่พบเทมเพลตนี้');
    await this.prisma.reportTemplate.delete({ where: { id: existing.id } });
    return { ok: true };
  }

  // ---------- รวบรวมข้อมูลสำหรับ Preview & Export ----------

  async buildDataset(
    liffUser: LiffUser,
    filter: ReportFilterInput,
    includeAiTip: boolean,
  ): Promise<{ userId: string; dataset: ReportDataset }> {
    const user = await this.ensureUser(liffUser);
    const { from, to, months } = parseDateRangeBkk(filter.dateFrom, filter.dateTo);

    const [txRows, budgetRows] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          userId: user.id,
          occurredAt: { gte: from, lt: to },
          ...(filter.type ? { type: filter.type } : {}),
          ...(filter.categoryName ? { category: { name: filter.categoryName } } : {}),
        },
        include: { category: { select: { name: true } } },
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
        take: 1000,
      }),
      this.prisma.budget.findMany({
        where: { userId: user.id, month: { in: months } },
        include: { category: { select: { name: true } } },
      }),
    ]);

    let incomeSatang = 0;
    let expenseSatang = 0;
    const catMap = new Map<string, { category: string; totalSatang: number; count: number }>();
    const dailyMap = new Map<string, { label: string; incomeSatang: number; expenseSatang: number }>();

    // สร้าง bucket รายวัน (สูงสุด 31 วัน ถ้าเกินให้จัดกลุ่มตามวันที่มีรายการจริง)
    const daySpan = Math.round((to.getTime() - from.getTime()) / 86_400_000);
    if (daySpan <= 31) {
      for (let i = 0; i < daySpan; i++) {
        const d = new Date(from.getTime() + i * 86_400_000);
        const key = formatIsoDateBkk(d);
        dailyMap.set(key, { label: key.slice(8, 10), incomeSatang: 0, expenseSatang: 0 });
      }
    }

    const transactions = txRows.map((r) => {
      const catName = r.category?.name ?? 'ไม่มีหมวด';
      const dayKey = formatIsoDateBkk(r.occurredAt);
      const dayBucket =
        dailyMap.get(dayKey) ??
        { label: dayKey.slice(5), incomeSatang: 0, expenseSatang: 0 };

      if (r.type === 'INCOME') {
        incomeSatang += r.amountSatang;
        dayBucket.incomeSatang += r.amountSatang;
      } else {
        expenseSatang += r.amountSatang;
        dayBucket.expenseSatang += r.amountSatang;
        const c = catMap.get(catName) ?? { category: catName, totalSatang: 0, count: 0 };
        c.totalSatang += r.amountSatang;
        c.count += 1;
        catMap.set(catName, c);
      }
      dailyMap.set(dayKey, dayBucket);

      return {
        id: r.id,
        occurredAt: r.occurredAt,
        note: r.note,
        categoryName: catName,
        type: r.type,
        amountSatang: r.amountSatang,
        source: r.source,
      };
    });

    const breakdown = [...catMap.values()]
      .sort((a, b) => b.totalSatang - a.totalSatang)
      .map((c) => ({
        ...c,
        percent: expenseSatang > 0 ? Math.round((c.totalSatang / expenseSatang) * 1000) / 10 : 0,
      }));

    // คำนวณยอดใช้จริงแยกตาม (month, category) สำหรับงบประมาณ
    const spentByMonthCat = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'EXPENSE') continue;
      const m = formatIsoDateBkk(tx.occurredAt).slice(0, 7);
      const k = `${m}:${tx.categoryName}`;
      spentByMonthCat.set(k, (spentByMonthCat.get(k) ?? 0) + tx.amountSatang);
    }

    const budgets = budgetRows.map((b) => {
      const spentSatang = spentByMonthCat.get(`${b.month}:${b.category.name}`) ?? 0;
      const percent = b.limitSatang > 0 ? Math.round((spentSatang / b.limitSatang) * 100) : 0;
      return {
        categoryName: b.category.name,
        month: b.month,
        limitSatang: b.limitSatang,
        spentSatang,
        percent,
        status: (percent >= 100 ? 'OVER' : percent >= 80 ? 'WARNING' : 'OK') as 'OK' | 'WARNING' | 'OVER',
      };
    });

    const lastDay = new Date(to.getTime() - 1000);
    const dateLabel = `${formatBkkDate(from)} – ${formatBkkDate(lastDay)}`;

    let aiTip: string | null = null;
    if (includeAiTip && this.ai?.enabled && transactions.length > 0) {
      const topLine = breakdown
        .slice(0, 3)
        .map((b) => `${b.category} ${formatBahtNumber(b.totalSatang)} บาท (${b.percent}%)`)
        .join(', ');
      const prompt = `ช่วง ${dateLabel}: รายรับ ${formatBahtNumber(incomeSatang)} บาท, รายจ่าย ${formatBahtNumber(expenseSatang)} บาท, คงเหลือ ${formatBahtNumber(incomeSatang - expenseSatang)} บาท, หมวดหลัก: ${topLine || 'ไม่มี'}`;
      try {
        aiTip = await Promise.race([
          this.ai.summaryTip(prompt),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
        ]);
      } catch {
        aiTip = null;
      }
    }

    const daily = [...dailyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    return {
      userId: user.id,
      dataset: {
        userName: user.displayName || liffUser.displayName || 'ผู้ใช้ Karnjod',
        dateFrom: from,
        dateTo: to,
        dateLabel,
        totals: {
          incomeSatang,
          expenseSatang,
          netSatang: incomeSatang - expenseSatang,
          txCount: transactions.length,
        },
        breakdown,
        daily,
        budgets: budgets.sort((a, b) => b.percent - a.percent),
        transactions,
        aiTip,
      },
    };
  }

  async previewReport(liffUser: LiffUser, input: ReportFilterInput & { includeAiTip?: boolean }) {
    const { dataset } = await this.buildDataset(liffUser, input, Boolean(input.includeAiTip));
    return {
      userName: dataset.userName,
      dateLabel: dataset.dateLabel,
      totals: dataset.totals,
      breakdown: dataset.breakdown,
      daily: dataset.daily,
      budgets: dataset.budgets,
      aiTip: dataset.aiTip,
      sampleTransactions: dataset.transactions.slice(0, 10).map((t) => ({
        ...t,
        occurredAt: t.occurredAt.toISOString(),
      })),
    };
  }

  // ---------- สร้างไฟล์และบันทึกประวัติ (FR-19, FR-20) ----------

  async generateReport(liffUser: LiffUser, input: GenerateReportInput) {
    let design: ReportDesign = {
      title: input.title?.trim() || 'รายงานรายรับ-รายจ่าย Karnjod',
      theme: sanitizeTheme(input.theme),
      primaryColor: sanitizeHexColor(input.primaryColor),
      config: parseReportConfig(input.config),
    };

    const user = await this.ensureUser(liffUser);
    let templateId: string | null = null;

    if (input.templateId) {
      const tpl = await this.prisma.reportTemplate.findFirst({
        where: { id: input.templateId, userId: user.id },
      });
      if (tpl) {
        templateId = tpl.id;
        design = {
          title: input.title?.trim() || tpl.name,
          theme: sanitizeTheme(input.theme ?? tpl.theme),
          primaryColor: sanitizeHexColor(input.primaryColor ?? tpl.primaryColor),
          config: input.config ? parseReportConfig(input.config) : parseReportConfig(tpl.configJson),
        };
      }
    }

    const { dataset } = await this.buildDataset(
      liffUser,
      input,
      design.config.sections.aiTip && input.format !== 'CSV',
    );

    const record = await this.prisma.generatedReport.create({
      data: {
        userId: user.id,
        templateId,
        format: input.format,
        dateFrom: dataset.dateFrom,
        dateTo: dataset.dateTo,
        filterJson: {
          dateFrom: input.dateFrom,
          dateTo: input.dateTo,
          type: input.type ?? null,
          categoryName: input.categoryName ?? null,
          title: design.title,
        } as Prisma.InputJsonValue,
        status: 'PENDING',
      },
    });

    try {
      let body: Buffer;
      let ext: string;
      let contentType: string;

      if (input.format === 'CSV') {
        body = buildCsvBuffer(dataset, design.config);
        ext = 'csv';
        contentType = 'text/csv; charset=utf-8';
      } else if (input.format === 'XLSX') {
        body = await buildExcelBuffer(dataset, design);
        ext = 'xlsx';
        contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      } else {
        body = await buildPdfBuffer(dataset, design);
        ext = 'pdf';
        contentType = 'application/pdf';
      }

      const storageKey = `reports/${user.id}/${record.id}.${ext}`;
      await this.storage.put({ key: storageKey, body, contentType });

      const expiresAt = new Date(Date.now() + REPORT_RETENTION_DAYS * 86_400_000);
      const ready = await this.prisma.generatedReport.update({
        where: { id: record.id },
        data: { status: 'READY', storageKey, expiresAt },
      });

      const token = this.createDownloadToken(ready.id);
      return {
        id: ready.id,
        format: ready.format,
        status: ready.status,
        dateLabel: dataset.dateLabel,
        createdAt: ready.createdAt.toISOString(),
        downloadUrl: `/api/reports/${ready.id}/download?token=${encodeURIComponent(token)}`,
      };
    } catch (err) {
      await this.prisma.generatedReport.update({
        where: { id: record.id },
        data: {
          status: 'FAILED',
          errorMessage: err instanceof Error ? err.message : String(err),
        },
      });
      throw err;
    }
  }

  async listReports(liffUser: LiffUser) {
    const user = await this.ensureUser(liffUser);
    const rows = await this.prisma.generatedReport.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });
    return rows.map((r) => {
      const filter = (r.filterJson ?? {}) as Record<string, string | null>;
      const token = r.status === 'READY' ? this.createDownloadToken(r.id) : null;
      return {
        id: r.id,
        format: r.format,
        status: r.status,
        title: filter.title || `รายงาน ${r.format}`,
        dateFrom: filter.dateFrom || formatIsoDateBkk(r.dateFrom),
        dateTo: filter.dateTo || formatIsoDateBkk(new Date(r.dateTo.getTime() - 1000)),
        createdAt: r.createdAt.toISOString(),
        downloadUrl: token ? `/api/reports/${r.id}/download?token=${encodeURIComponent(token)}` : null,
      };
    });
  }

  async deleteReport(liffUser: LiffUser, id: string) {
    const user = await this.ensureUser(liffUser);
    const existing = await this.prisma.generatedReport.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new NotFoundException('ไม่พบไฟล์รายงานนี้');
    if (existing.storageKey) {
      await this.storage.delete(existing.storageKey).catch(() => undefined);
    }
    await this.prisma.generatedReport.delete({ where: { id: existing.id } });
    return { ok: true };
  }

  async getDownloadFile(reportId: string, token: string) {
    if (!this.verifyDownloadToken(reportId, token)) {
      throw new UnauthorizedException('ลิงก์ดาวน์โหลดไม่ถูกต้องหรือหมดอายุแล้ว กรุณารีเฟรชแล้วกดโหลดใหม่');
    }

    const report = await this.prisma.generatedReport.findUnique({ where: { id: reportId } });
    if (!report || report.status !== 'READY' || !report.storageKey) {
      throw new NotFoundException('ไม่พบไฟล์รายงาน');
    }

    const buffer = await this.storage.get(report.storageKey);
    const ext = report.format.toLowerCase();
    const contentType =
      report.format === 'PDF'
        ? 'application/pdf'
        : report.format === 'XLSX'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv; charset=utf-8';

    const dateTag = formatIsoDateBkk(report.dateFrom);
    return {
      buffer,
      contentType,
      filename: `karnjod-report-${dateTag}.${ext}`,
    };
  }
}