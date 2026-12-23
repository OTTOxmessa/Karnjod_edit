import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { TxType } from '@prisma/client';
import { LiffAuthGuard, LiffRequest } from './liff-auth.guard';
import { LiffApiService } from './liff-api.service';

function parseTxType(val?: string): TxType | undefined {
  if (!val) return undefined;
  if (val === 'INCOME' || val === 'EXPENSE') return val;
  throw new BadRequestException('type ต้องเป็น INCOME หรือ EXPENSE');
}

@Controller('api')
@UseGuards(LiffAuthGuard)
export class LiffApiController {
  constructor(private readonly service: LiffApiService) {}

  @Get('dashboard')
  getDashboard(@Req() req: LiffRequest, @Query('month') month?: string) {
    return this.service.getDashboard(req.liffUser!, month);
  }

  @Get('categories')
  listCategories(@Req() req: LiffRequest) {
    return this.service.listCategories(req.liffUser!);
  }

  @Post('categories')
  createCategory(@Req() req: LiffRequest, @Body() body: { name?: string; type?: string }) {
    const type = parseTxType(body.type);
    if (!type || !body.name) throw new BadRequestException('ต้องระบุ name และ type');
    return this.service.createCategory(req.liffUser!, { name: body.name, type });
  }

  @Get('transactions')
  listTransactions(
    @Req() req: LiffRequest,
    @Query('month') month?: string,
    @Query('type') type?: string,
    @Query('category') categoryName?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listTransactions(req.liffUser!, {
      month,
      type: parseTxType(type),
      categoryName,
      q,
    });
  }

  @Post('transactions')
  createTransaction(
    @Req() req: LiffRequest,
    @Body()
    body: {
      type?: string;
      note?: string;
      amountSatang?: number;
      categoryId?: string | null;
      occurredAt?: string;
    },
  ) {
    const type = parseTxType(body.type);
    if (!type) throw new BadRequestException('ต้องระบุประเภทรายการ');
    return this.service.createTransaction(req.liffUser!, {
      type,
      note: String(body.note ?? ''),
      amountSatang: Number(body.amountSatang),
      categoryId: body.categoryId,
      occurredAt: body.occurredAt,
    });
  }

  @Patch('transactions/:id')
  updateTransaction(
    @Req() req: LiffRequest,
    @Param('id') id: string,
    @Body()
    body: {
      type?: string;
      note?: string;
      amountSatang?: number;
      categoryId?: string | null;
      occurredAt?: string;
    },
  ) {
    return this.service.updateTransaction(req.liffUser!, id, {
      type: body.type !== undefined ? parseTxType(body.type) : undefined,
      note: body.note,
      amountSatang: body.amountSatang !== undefined ? Number(body.amountSatang) : undefined,
      categoryId: body.categoryId,
      occurredAt: body.occurredAt,
    });
  }

  @Delete('transactions/:id')
  deleteTransaction(@Req() req: LiffRequest, @Param('id') id: string) {
    return this.service.deleteTransaction(req.liffUser!, id);
  }

  @Put('budgets')
  upsertBudget(
    @Req() req: LiffRequest,
    @Body() body: { categoryId?: string; month?: string; limitSatang?: number },
  ) {
    if (!body.categoryId || !body.month) throw new BadRequestException('ต้องระบุ categoryId และ month');
    return this.service.upsertBudget(req.liffUser!, {
      categoryId: body.categoryId,
      month: body.month,
      limitSatang: Number(body.limitSatang),
    });
  }

  @Delete('budgets/:id')
  deleteBudget(@Req() req: LiffRequest, @Param('id') id: string) {
    return this.service.deleteBudget(req.liffUser!, id);
  }
}