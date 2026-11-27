import { Injectable, Logger } from '@nestjs/common';
import { messagingApi, webhook } from '@line/bot-sdk';
import { Chat, LineService } from '../line/line.service';
import { parsePostback } from '../line/postback';
import { formatSatang } from '../finance/money';
import { GroupCommand, MentionInput, parseGroupMessage, Tagged } from './group-parser';
import { GroupService, Member, Trip } from './group.service';
import { expenseCard, GROUP_HELP, joinCard, settleCard, tripLabel, tripSummaryMessage } from './group-messages';

const NO_USER = 'ค้านจดมองไม่เห็นบัญชี LINE ของคุณ ลองอัปเดตแอป LINE แล้วส่งใหม่อีกครั้งนะ';
const NO_TRIP = 'ตอนนี้ไม่มีทริปที่เปิดอยู่ พิมพ์ "เริ่มทริปใหม่ <ชื่อทริป>" เพื่อเริ่ม';

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
const thaiDate = (d = new Date()) =>
  new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }).format(d);

/** โหมดกลุ่ม (FR-10, 11, 12) — ทำงานเมื่อข้อความมาจากกลุ่ม LINE หรือแชทหลายคน */
@Injectable()
export class GroupEventHandler {
  private readonly logger = new Logger(GroupEventHandler.name);

  constructor(
    private readonly line: LineService,
    private readonly groups: GroupService,
  ) {}

  async handle(event: webhook.Event, chat: Chat, userId: string | undefined): Promise<void> {
    if (event.type === 'join') {
      await this.onBotJoined(chat, event.replyToken);
      return;
    }
    if (event.type === 'leave') {
      // ถูกเชิญออก: ไม่มี reply token และไม่ลบข้อมูล ถ้าถูกเชิญกลับมาทริปเดิมยังอยู่
      this.logger.log(`removed from ${chat.type} ${chat.id}`);
      return;
    }
    if (event.type === 'memberJoined') {
      const trip = await this.groups.openTrip(chat.id);
      if (!trip) return;
      const members = await this.groups.members(trip.id);
      await this.line.reply(event.replyToken, [
        joinCard(trip.name, members.length, trip.id, 'ยินดีต้อนรับ! ถ้าร่วมหารค่าใช้จ่ายในทริปนี้ด้วย กดเข้าร่วมได้เลย'),
      ]);
      return;
    }
    if (event.type === 'postback' && event.replyToken) {
      await this.onPostback(chat, userId, event.replyToken, event.postback.data);
      return;
    }
    if (event.type === 'message' && event.message.type === 'text' && event.replyToken) {
      const m = event.message;
      const cmd = parseGroupMessage(m.text, (m.mention?.mentionees ?? []) as MentionInput[]);
      if (cmd) await this.onCommand(chat, userId, event.replyToken, cmd);
    }
    // รูปในกลุ่ม (สลิปคืนเงิน — FR-13) ยังไม่รองรับ จึงไม่ตอบ
  }

  // ---------- บอทถูกเชิญเข้ากลุ่ม ----------

  private async onBotJoined(chat: Chat, replyToken: string) {
    const groupName = await this.line.chatName(chat);
    const { trip, created } = await this.groups.ensureTrip(chat.id, this.defaultTripName(groupName));
    const members = await this.groups.members(trip.id);
    await this.line.reply(replyToken, [
      { type: 'text', text: GROUP_HELP },
      joinCard(
        trip.name,
        members.length,
        trip.id,
        created ? undefined : 'ยินดีที่ได้กลับมา! ทริปเดิมยังเปิดอยู่ ข้อมูลยังอยู่ครบ',
      ),
    ]);
  }

  // ---------- ข้อความ ----------

  private async onCommand(chat: Chat, userId: string | undefined, replyToken: string, cmd: GroupCommand) {
    const reply = (messages: messagingApi.Message[]) => this.line.reply(replyToken, messages);
    const replyText = (text: string) => this.line.replyText(replyToken, text);

    if (cmd.kind === 'help') return void (await replyText(GROUP_HELP));
    if (cmd.kind === 'newtrip') return void (await this.onNewTrip(chat, replyToken, cmd.name, cmd.confirmed));

    // คำสั่งอื่นต้องมีทริปที่เปิดอยู่ (ถ้ากลุ่มนี้ยังไม่เคยมีทริปเลย สร้างให้เอง)
    const trip = await this.tripFor(chat);
    if (!trip) return void (await replyText(NO_TRIP));

    if (cmd.kind === 'summary') return void (await reply([tripSummaryMessage(await this.groups.ledger(trip))]));

    if (cmd.kind === 'settle') {
      const { transfers } = await this.groups.settleUp(trip);
      return void (await reply([settleCard(trip.name, transfers)]));
    }

    if (cmd.kind === 'close') {
      const ledger = await this.groups.ledger(trip);
      if (ledger.outstanding.length > 0 && !cmd.confirmed) {
        return void (await replyText(
          `${tripLabel(trip.name)} ยังมียอดค้างโอน ${ledger.outstanding.length} รายการ\n` +
            'พิมพ์ "เคลียร์บิล" เพื่อดูยอด หรือถ้าเคลียร์กันเองแล้ว พิมพ์ "ปิดทริป ยืนยัน"',
        ));
      }
      await this.groups.closeTrip(trip.id);
      return void (await replyText(
        `ปิด${tripLabel(trip.name)} แล้ว (รวม ${formatSatang(ledger.totalSatang)} บาท)\nไปที่ไหนต่อ พิมพ์ "เริ่มทริปใหม่ <ชื่อ>" ได้เลย`,
      ));
    }

    if (!userId) return void (await replyText(NO_USER));

    if (cmd.kind === 'join') {
      const r = await this.joinWithName(trip, chat, userId);
      return void (await replyText(
        r.created
          ? `${r.member.name} เข้าร่วม${tripLabel(trip.name)} แล้ว (สมาชิก ${r.memberCount} คน)`
          : `${r.member.name} อยู่ในทริปนี้แล้ว`,
      ));
    }

    // ---------- ค่าใช้จ่าย (FR-11) ----------
    const payer = (await this.joinWithName(trip, chat, userId)).member; // คนจ่ายเข้าร่วมทริปให้อัตโนมัติ
    const tagged = await this.resolveTagged(trip, chat, cmd.tagged);
    if (tagged.unknown.length) {
      return void (await replyText(
        `ยังไม่รู้จัก ${tagged.unknown.map((n) => `@${n}`).join(' ')} ในทริปนี้\n` +
          'ให้เพื่อนกด "เข้าร่วม" (หรือพิมพ์ เข้าร่วม) ก่อน แล้วส่งรายการนี้ใหม่อีกครั้ง',
      ));
    }

    const r = await this.groups.addExpense({
      tripId: trip.id,
      payer,
      note: cmd.note,
      amountSatang: cmd.amountSatang,
      taggedUserIds: tagged.ids,
      excludePayer: cmd.excludePayer,
      splitCount: cmd.splitCount,
    });
    if (!r.ok) {
      return void (await replyText(
        r.reason === 'count_mismatch'
          ? `พิมพ์ว่าหาร ${r.expected} คน แต่ในรายการนี้มี ${r.actual} คน — ยังไม่บันทึก\n` +
              'ถ้าหารเฉพาะบางคน แท็กชื่อคนที่ร่วมได้เลย เช่น ค่าแท็กซี่ 300 @เพื่อน1 @เพื่อน2\n' +
              'หรือให้เพื่อนที่ยังไม่อยู่ในทริปกด "เข้าร่วม" ก่อน'
          : 'ไม่มีใครร่วมหารรายการนี้ — ถ้าไม่รวมคนจ่าย ต้องแท็กคนที่ร่วมด้วย',
      ));
    }
    await reply([expenseCard(r)]);
  }

  private async onNewTrip(chat: Chat, replyToken: string, name: string | null, confirmed: boolean) {
    const open = await this.groups.openTrip(chat.id);
    if (open && !confirmed) {
      const ledger = await this.groups.ledger(open);
      if (ledger.outstanding.length > 0) {
        await this.line.replyText(
          replyToken,
          `${tripLabel(open.name)} ยังมียอดค้างโอน ${ledger.outstanding.length} รายการ\n` +
            `พิมพ์ "เคลียร์บิล" ก่อน หรือถ้าเคลียร์กันเองแล้ว พิมพ์ "เริ่มทริปใหม่ ${name ? `${name} ` : ''}ยืนยัน"`,
        );
        return;
      }
    }
    const tripName = name ?? this.defaultTripName(await this.line.chatName(chat));
    const { trip, memberCount } = await this.groups.startNewTrip(chat.id, tripName);
    await this.line.reply(replyToken, [
      joinCard(
        trip.name,
        memberCount,
        trip.id,
        memberCount > 0
          ? `เริ่มทริปใหม่แล้ว${open ? ` (ปิด${tripLabel(open.name)} ให้แล้ว)` : ''} ย้ายสมาชิกเดิม ${memberCount} คนมาให้ คนใหม่กดเข้าร่วมได้เลย`
          : 'เริ่มทริปใหม่แล้ว กดเข้าร่วมเพื่อหารค่าใช้จ่ายในทริปนี้',
      ),
    ]);
  }

  // ---------- ปุ่ม ----------

  private async onPostback(chat: Chat, userId: string | undefined, replyToken: string, data: string) {
    const p = parsePostback(data);
    if (!p || (p.a !== 'gjoin' && p.a !== 'gundo' && p.a !== 'gpaid')) return;
    if (!userId) return void (await this.line.replyText(replyToken, NO_USER));

    if (p.a === 'gjoin') {
      const trip = await this.groups.tripInChat(p.id, chat.id);
      if (!trip) return;
      if (trip.status !== 'OPEN') return void (await this.line.replyText(replyToken, `${tripLabel(trip.name)} ปิดไปแล้ว`));
      const r = await this.joinWithName(trip, chat, userId);
      await this.line.replyText(
        replyToken,
        r.created
          ? `${r.member.name} เข้าร่วม${tripLabel(trip.name)} แล้ว (สมาชิก ${r.memberCount} คน)`
          : `${r.member.name} อยู่ในทริปนี้แล้ว`,
      );
      return;
    }

    if (p.a === 'gundo') {
      const r = await this.groups.deleteExpense(p.id, chat.id, userId);
      const text = r.ok
        ? `ยกเลิก "${r.note}" ${formatSatang(r.amountSatang)} บาท แล้ว`
        : r.reason === 'not_payer'
          ? `ยกเลิกได้เฉพาะคนที่จ่าย (${r.payerName})`
          : r.reason === 'closed'
            ? 'ทริปนี้ปิดไปแล้ว แก้ไม่ได้'
            : 'รายการนี้ถูกยกเลิกไปแล้ว';
      await this.line.replyText(replyToken, text);
      return;
    }

    // gpaid
    const r = await this.groups.markPaid(p.id, chat.id, userId);
    if (!r.ok) {
      const text =
        r.reason === 'already'
          ? `${r.from} โอนให้ ${r.to} ${formatSatang(r.amountSatang)} บาท ถูกติ๊กไปแล้ว`
          : r.reason === 'not_party'
            ? 'ปุ่มนี้กดได้เฉพาะคนโอนหรือคนรับเงิน'
            : 'การ์ดนี้เก่าแล้ว (มีการคำนวณใหม่) พิมพ์ "เคลียร์บิล" เพื่อดูยอดล่าสุด';
      return void (await this.line.replyText(replyToken, text));
    }
    const ledger = await this.groups.ledger(r.trip);
    const left = ledger.outstanding.length;
    await this.line.replyText(
      replyToken,
      `✅ ${r.from} โอนให้ ${r.to} ${formatSatang(r.amountSatang)} บาท แล้ว\n` +
        (left === 0
          ? 'ทุกคนเคลียร์ครบแล้ว 🎉 พิมพ์ "ปิดทริป" เพื่อปิดทริปนี้'
          : `เหลืออีก ${left} รายการ`),
    );
  }

  // ---------- ตัวช่วย ----------

  /** ทริปที่เปิดอยู่ — ถ้ากลุ่มนี้ยังไม่เคยมีทริป (เช่น เชิญบอทก่อนมีโหมดกลุ่ม) สร้างให้ */
  private async tripFor(chat: Chat): Promise<Trip | null> {
    const open = await this.groups.openTrip(chat.id);
    if (open) return open;
    if (await this.groups.hasAnyTrip(chat.id)) return null; // เคยปิดทริปไปแล้ว ให้เริ่มใหม่เอง
    const { trip } = await this.groups.ensureTrip(chat.id, this.defaultTripName(await this.line.chatName(chat)));
    return trip;
  }

  /** เข้าร่วมทริป — ดึงชื่อจาก LINE เฉพาะตอนที่ยังไม่เป็นสมาชิก (ประหยัดการเรียก API) */
  private async joinWithName(trip: Trip, chat: Chat, lineUserId: string, fallbackName?: string) {
    const isMember = await this.groups.isMember(trip.id, lineUserId);
    const name = isMember ? undefined : ((await this.line.memberName(chat, lineUserId)) ?? fallbackName);
    return this.groups.join(trip.id, lineUserId, name);
  }

  /**
   * แปลงคนที่ถูกแท็กเป็นสมาชิกทริป
   * - LINE ส่ง userId มา → เพิ่มเข้าทริปให้เลย
   * - ไม่มี userId → จับคู่จากชื่อที่แสดงของสมาชิกที่กดเข้าร่วมแล้ว
   */
  private async resolveTagged(trip: Trip, chat: Chat, tagged: Tagged[]) {
    const members = await this.groups.members(trip.id);
    const ids: string[] = [];
    const unknown: string[] = [];
    for (const t of tagged) {
      let m: Member | undefined;
      if (t.userId) {
        m = members.find((x) => x.lineUserId === t.userId) ?? (await this.joinWithName(trip, chat, t.userId, t.name)).member;
      } else {
        m = members.find((x) => norm(x.name) === norm(t.name));
      }
      if (m) ids.push(m.userId);
      else unknown.push(t.name);
    }
    return { ids: [...new Set(ids)], unknown };
  }

  private defaultTripName(groupName?: string) {
    // เก็บแค่ชื่อ — ตอนแสดงผลค่อยเติมคำว่า "ทริป" (tripLabel)
    return (groupName?.trim() || thaiDate()).slice(0, 40);
  }
}
