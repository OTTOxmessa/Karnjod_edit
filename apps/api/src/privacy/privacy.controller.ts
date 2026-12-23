import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  LiffAuthGuard,
  LiffRequest,
  LiffUser,
} from '../liff-api/liff-auth.guard';
import { PrivacyService } from './privacy.service';

@Controller('api/privacy')
@UseGuards(LiffAuthGuard)
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  private extractLiffUser(req: LiffRequest): LiffUser {
    if (!req.liffUser?.lineUserId) {
      throw new UnauthorizedException('Missing LINE user context');
    }
    return req.liffUser;
  }

  @Get('me')
  me(@Req() req: LiffRequest) {
    return this.privacy.getStatus(this.extractLiffUser(req));
  }

  @Post('consent')
  consent(@Req() req: LiffRequest) {
    return this.privacy.acceptConsent(this.extractLiffUser(req));
  }

  @Delete('account')
  remove(@Req() req: LiffRequest, @Body() body: { confirmText?: string }) {
    return this.privacy.deleteAccount(
      this.extractLiffUser(req).lineUserId,
      body?.confirmText,
    );
  }
}