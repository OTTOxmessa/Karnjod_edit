import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { messagingApi } from '@line/bot-sdk';

/** แชทกลุ่ม (group) หรือแชทหลายคน (room) */
export type Chat = { type: 'group' | 'room'; id: string };

@Injectable()
export class LineService {
  private readonly client: messagingApi.MessagingApiClient;
  private readonly blob: messagingApi.MessagingApiBlobClient;

  constructor(config: ConfigService) {
    const channelAccessToken = config.get<string>('LINE_CHANNEL_ACCESS_TOKEN') ?? '';
    this.client = new messagingApi.MessagingApiClient({ channelAccessToken });
    this.blob = new messagingApi.MessagingApiBlobClient({ channelAccessToken });
  }

  /** ดาวน์โหลดรูปที่ผู้ใช้ส่งมา (จำกัด 10 MB) */
  async getContent(messageId: string, maxBytes = 10 * 1024 * 1024): Promise<Buffer> {
    const stream = await this.blob.getMessageContent(messageId);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of stream) {
      const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += b.length;
      if (size > maxBytes) throw new Error('image too large');
      chunks.push(b);
    }
    return Buffer.concat(chunks);
  }

  /** ตอบกลับด้วย reply token (ไม่นับโควตา push) — ใช้ได้ครั้งเดียว สูงสุด 5 ข้อความ */
  reply(replyToken: string, messages: messagingApi.Message[]) {
    return this.client.replyMessage({ replyToken, messages: messages.slice(0, 5) });
  }

  replyText(replyToken: string, text: string) {
    return this.reply(replyToken, [{ type: 'text', text: text.slice(0, 5000) }]);
  }

  /** ชื่อที่แสดงของสมาชิกในกลุ่ม/ห้อง (ได้แม้ยังไม่ได้แอดบอทเป็นเพื่อน) — ดึงไม่ได้คืน undefined */
  async memberName(chat: Chat, userId: string): Promise<string | undefined> {
    try {
      const p =
        chat.type === 'group'
          ? await this.client.getGroupMemberProfile(chat.id, userId)
          : await this.client.getRoomMemberProfile(chat.id, userId);
      return p.displayName;
    } catch {
      return undefined;
    }
  }

  /** ชื่อกลุ่ม LINE (ห้องแชทหลายคนไม่มีชื่อ) */
  async chatName(chat: Chat): Promise<string | undefined> {
    if (chat.type !== 'group') return undefined;
    try {
      return (await this.client.getGroupSummary(chat.id)).groupName;
    } catch {
      return undefined;
    }
  }

  /** แสดงจุดกำลังพิมพ์ระหว่างรอ AI (ใช้ได้เฉพาะแชท 1:1) */
  showLoading(userId: string, seconds = 10) {
    return this.client.showLoadingAnimation({ chatId: userId, loadingSeconds: seconds });
  }

  async push(to: string, messages: messagingApi.Message[]): Promise<void> {
     await this.client.pushMessage({ to, messages });
  }

  async pushText(to: string, text: string): Promise<void> {
     await this.push(to, [{ type: 'text', text }]);
  }
  
}

