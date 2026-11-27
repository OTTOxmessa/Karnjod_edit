import { webhook } from '@line/bot-sdk';
import { GroupEventHandler } from './group-event.handler';
import type { LineService } from '../line/line.service';
import type { GroupService, Member } from './group.service';

const chat = { type: 'group' as const, id: 'G1' };
const trip = { id: 't1', name: 'ทริป ทะเล', lineGroupId: 'G1', status: 'OPEN' as const };
const A: Member = { userId: 'a', lineUserId: 'UA', name: 'เอ' };
const B: Member = { userId: 'b', lineUserId: 'UB', name: 'บี' };

function setup() {
  const line = {
    reply: jest.fn().mockResolvedValue({}),
    replyText: jest.fn().mockResolvedValue({}),
    memberName: jest.fn().mockResolvedValue('เอ'),
    chatName: jest.fn().mockResolvedValue('ทะเล'),
  };
  const groups = {
    openTrip: jest.fn().mockResolvedValue(trip),
    hasAnyTrip: jest.fn().mockResolvedValue(true),
    ensureTrip: jest.fn().mockResolvedValue({ trip, created: true }),
    isMember: jest.fn().mockResolvedValue(true),
    join: jest.fn().mockResolvedValue({ created: false, member: A, memberCount: 2 }),
    members: jest.fn().mockResolvedValue([A, B]),
    addExpense: jest.fn().mockImplementation(async (o) => ({
      ok: true,
      expense: { id: 'e1', note: o.note, amountSatang: o.amountSatang },
      payer: A,
      shares: [{ member: A, shareSatang: o.amountSatang / 2 }, { member: B, shareSatang: o.amountSatang / 2 }],
    })),
  };
  const h = new GroupEventHandler(line as unknown as LineService, groups as unknown as GroupService);
  return { h, line, groups };
}

const text = (t: string, mentionees: unknown[] = []) =>
  ({
    type: 'message',
    replyToken: 'rt',
    source: { type: 'group', groupId: 'G1', userId: 'UA' },
    message: { type: 'text', id: 'm', text: t, quoteToken: 'q', mention: { mentionees } },
  }) as unknown as webhook.Event;

describe('GroupEventHandler', () => {
  it('ข้อความคุยทั่วไปในกลุ่ม → ไม่ตอบ', async () => {
    const { h, line } = setup();
    await h.handle(text('พรุ่งนี้เจอกันกี่โมง'), chat, 'UA');
    expect(line.reply).not.toHaveBeenCalled();
    expect(line.replyText).not.toHaveBeenCalled();
  });

  it('หมูกระทะ 1200 → บันทึกโดยคนพิมพ์เป็นคนจ่าย แล้วตอบการ์ด', async () => {
    const { h, line, groups } = setup();
    await h.handle(text('หมูกระทะ 1200'), chat, 'UA');
    expect(groups.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ tripId: 't1', payer: A, note: 'หมูกระทะ', amountSatang: 120000, taggedUserIds: [] }),
    );
    expect(line.reply.mock.calls[0][1][0]).toMatchObject({ type: 'flex' });
  });

  it('แท็กคนที่ยังไม่เข้าร่วม (LINE ไม่ส่ง userId) → ถามให้กดเข้าร่วมก่อน ไม่บันทึก', async () => {
    const { h, line, groups } = setup();
    const t = 'ค่าแท็กซี่ 300 @ซี';
    await h.handle(text(t, [{ type: 'user', index: t.indexOf('@ซี'), length: 3 }]), chat, 'UA');
    expect(groups.addExpense).not.toHaveBeenCalled();
    expect(line.replyText.mock.calls[0][1]).toContain('ยังไม่รู้จัก @ซี');
  });

  it('แท็กด้วยชื่อที่ตรงกับสมาชิก → ใช้คนนั้น', async () => {
    const { h, groups } = setup();
    const t = 'ค่าแท็กซี่ 300 @บี';
    await h.handle(text(t, [{ type: 'user', index: t.indexOf('@บี'), length: 3 }]), chat, 'UA');
    expect(groups.addExpense).toHaveBeenCalledWith(expect.objectContaining({ taggedUserIds: ['b'] }));
  });

  it('ทริปเคยปิดไปแล้ว → บอกให้เริ่มทริปใหม่', async () => {
    const { h, line, groups } = setup();
    groups.openTrip.mockResolvedValue(null);
    await h.handle(text('หมูกระทะ 1200'), chat, 'UA');
    expect(groups.ensureTrip).not.toHaveBeenCalled();
    expect(line.replyText.mock.calls[0][1]).toContain('เริ่มทริปใหม่');
  });

  it('บอทถูกเชิญเข้ากลุ่ม → สร้างทริปชื่อตามกลุ่ม + วิธีใช้ + การ์ดเข้าร่วม', async () => {
    const { h, line, groups } = setup();
    await h.handle({ type: 'join', replyToken: 'rt', source: { type: 'group', groupId: 'G1' } } as unknown as webhook.Event, chat, undefined);
    expect(groups.ensureTrip).toHaveBeenCalledWith('G1', 'ทริป ทะเล');
    expect(line.reply.mock.calls[0][1]).toHaveLength(2);
  });
});
