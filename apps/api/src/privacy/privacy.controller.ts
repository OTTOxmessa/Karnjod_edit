import { Body, Controller, Delete, Get, Post, Req, UseGuards } from '@nestjs/common';
import { LiffAuthGuard } from '../liff-api/liff-auth.guard';
import { PrivacyService } from './privacy.service';

type AuthedRequest = { user?: { id: string }; userId?: string };

@Controller('api/privacy')
@UseGuards(LiffAuthGuard)
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  private extractUserId(req: AuthedRequest): string {
    return req.user?.id ?? req.userId ?? '';
  }

  @Get('me')
  me(@Req() req: AuthedRequest) {
    return this.privacy.getStatus(this.extractUserId(req));
  }

  @Post('consent')
  consent(@Req() req: AuthedRequest) {
    return this.privacy.acceptConsent(this.extractUserId(req));
  }

  @Delete('account')
  remove(@Req() req: AuthedRequest, @Body() body: { confirmText?: string }) {
    return this.privacy.deleteAccount(this.extractUserId(req), body?.confirmText);
  }
}