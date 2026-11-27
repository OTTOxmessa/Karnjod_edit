import { Module } from '@nestjs/common';
import { FinanceTools } from './finance-tools';
import { TransactionService } from './transaction.service';

@Module({ providers: [TransactionService, FinanceTools], exports: [TransactionService, FinanceTools] })
export class FinanceModule {}
