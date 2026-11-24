import {
  Controller, Headers, HttpCode, Logger, Post, Req, UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { validateSignature, webhook } from '@line/bot-sdk';
import type { Request } from 'express';
import { LineEventHandler } from './line-event.handler';

@Controller('line')
export class LineController {
  private readonly logger = new Logger(LineController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly handler: LineEventHandler,
  ) {}

  @Post('webhook')
  @HttpCode(200)
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-line-signature') signature: string,
  ) {
    const secret = this.config.get<string>('LINE_CHANNEL_SECRET') ?? '';
    const raw = req.rawBody;
    if (!raw || !signature || !validateSignature(raw, secret, signature)) {
      throw new UnauthorizedException('invalid signature');
    }

    const body = JSON.parse(raw.toString('utf8')) as webhook.CallbackRequest;
    // ตอบ 200 ทันที แล้วค่อยประมวลผลเบื้องหลัง (NFR-04)
    for (const event of body.events) {
      this.handler.handle(event).catch((err) => this.logger.error(err));
    }
    return { ok: true };
  }
}
