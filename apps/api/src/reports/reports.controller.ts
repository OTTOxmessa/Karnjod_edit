import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ReportFormat, TxType } from '@prisma/client';
import type { Response } from 'express';
import { LiffAuthGuard, LiffRequest } from '../liff-api/liff-auth.guard';
import { ReportsService } from './reports.service';

function parseFormat(val?: string): ReportFormat {
  if (val === 'PDF' || val === 'XLSX' || val === 'CSV') return val;
  throw new BadRequestException('format ต้องเป็น PDF, XLSX หรือ CSV');
}

function parseTxType(val?: string): TxType | undefined {
  if (!val) return undefined;
  if (val === 'INCOME' || val === 'EXPENSE') return val;
  throw new BadRequestException('type ต้องเป็น INCOME หรือ EXPENSE');
}

@Controller('api/reports')
@UseGuards(LiffAuthGuard)
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get('templates')
  listTemplates(@Req() req: LiffRequest) {
    return this.service.listTemplates(req.liffUser!);
  }

  @Post('templates')
  createTemplate(
    @Req() req: LiffRequest,
    @Body() body: { name?: string; theme?: string; primaryColor?: string; config?: unknown },
  ) {
    if (!body.name) throw new BadRequestException('กรุณาระบุชื่อเทมเพลต');
    return this.service.createTemplate(req.liffUser!, {
      name: body.name,
      theme: body.theme,
      primaryColor: body.primaryColor,
      config: body.config,
    });
  }

  @Patch('templates/:id')
  updateTemplate(
    @Req() req: LiffRequest,
    @Param('id') id: string,
    @Body() body: { name?: string; theme?: string; primaryColor?: string; config?: unknown },
  ) {
    return this.service.updateTemplate(req.liffUser!, id, body);
  }

  @Delete('templates/:id')
  deleteTemplate(@Req() req: LiffRequest, @Param('id') id: string) {
    return this.service.deleteTemplate(req.liffUser!, id);
  }

  @Post('preview')
  previewReport(
    @Req() req: LiffRequest,
    @Body()
    body: {
      dateFrom?: string;
      dateTo?: string;
      type?: string;
      categoryName?: string;
      includeAiTip?: boolean;
    },
  ) {
    if (!body.dateFrom || !body.dateTo) throw new BadRequestException('ต้องระบุ dateFrom และ dateTo');
    return this.service.previewReport(req.liffUser!, {
      dateFrom: body.dateFrom,
      dateTo: body.dateTo,
      type: parseTxType(body.type),
      categoryName: body.categoryName || undefined,
      includeAiTip: Boolean(body.includeAiTip),
    });
  }

  @Post('generate')
  generateReport(
    @Req() req: LiffRequest,
    @Body()
    body: {
      format?: string;
      dateFrom?: string;
      dateTo?: string;
      type?: string;
      categoryName?: string;
      templateId?: string;
      title?: string;
      theme?: string;
      primaryColor?: string;
      config?: unknown;
    },
  ) {
    if (!body.dateFrom || !body.dateTo) throw new BadRequestException('ต้องระบุ dateFrom และ dateTo');
    return this.service.generateReport(req.liffUser!, {
      format: parseFormat(body.format),
      dateFrom: body.dateFrom,
      dateTo: body.dateTo,
      type: parseTxType(body.type),
      categoryName: body.categoryName || undefined,
      templateId: body.templateId || undefined,
      title: body.title,
      theme: body.theme,
      primaryColor: body.primaryColor,
      config: body.config,
    });
  }

  @Get()
  listReports(@Req() req: LiffRequest) {
    return this.service.listReports(req.liffUser!);
  }

  @Delete(':id')
  deleteReport(@Req() req: LiffRequest, @Param('id') id: string) {
    return this.service.deleteReport(req.liffUser!, id);
  }
}

/** Endpoint ดาวน์โหลดไฟล์ด้วย Signed Token (เพื่อให้เปิดโหลดผ่าน external browser จาก LIFF ได้) */
@Controller('api/reports')
export class ReportsDownloadController {
  constructor(private readonly service: ReportsService) {}

  @Get(':id/download')
  async download(
    @Param('id') id: string,
    @Query('token') token: string,
    @Res() res: Response,
  ) {
    const file = await this.service.getDownloadFile(id, token);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(file.buffer);
  }
}