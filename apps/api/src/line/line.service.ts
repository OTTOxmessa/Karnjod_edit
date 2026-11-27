import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { messagingApi } from '@line/bot-sdk';

@Injectable()
export class LineService {
  private readonly client: messagingApi.MessagingApiClient;

  constructor(config: ConfigService) {
    this.client = new messagingApi.MessagingApiClient({
      channelAccessToken: config.get<string>('LINE_CHANNEL_ACCESS_TOKEN') ?? '',
    });
  }

  /** ตอบกลับด้วย reply token (ไม่นับโควตา push) — ใช้ได้ครั้งเดียว สูงสุด 5 ข้อความ */
  reply(replyToken: string, messages: messagingApi.Message[]) {
    return this.client.replyMessage({ replyToken, messages: messages.slice(0, 5) });
  }

  replyText(replyToken: string, text: string) {
    return this.reply(replyToken, [{ type: 'text', text: text.slice(0, 5000) }]);
  }

  /** แสดงจุดกำลังพิมพ์ระหว่างรอ AI (ใช้ได้เฉพาะแชท 1:1) */
  showLoading(userId: string, seconds = 10) {
    return this.client.showLoadingAnimation({ chatId: userId, loadingSeconds: seconds });
  }
}
