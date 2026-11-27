import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { splitEqually, Transfer } from '../finance/split';
import { chooseParticipants, memberStats, MemberStat, remainingTransfers, tripBalances } from './group-ledger';

export type Trip = { id: string; name: string; lineGroupId: string; status: 'OPEN' | 'SETTLED' };
export type Member = { userId: string; lineUserId: string; name: string };

export type ExpenseResult =
  | {
      ok: true;
      expense: { id: string; note: string; amountSatang: number };
      payer: Member;
      shares: { member: Member; shareSatang: number }[];
    }
  | { ok: false; reason: 'empty' | 'count_mismatch'; expected?: number; actual?: number };

export type TripLedger = {
  trip: Trip;
  members: Member[];
  expenseCount: number;
  totalSatang: number;
  stats: (MemberStat & { member: Member; balanceSatang: number })[];
  outstanding: Transfer[];
};

export type PlannedTransfer = { id: string; from: Member; to: Member; amountSatang: number };

const nameOf = (u: { displayName: string | null }) => u.displayName?.trim() || 'สมาชิก';

@Injectable()
export class GroupService {
  constructor(private readonly prisma: PrismaService) {}

  /** ทริปที่เปิดอยู่ของกลุ่ม LINE นี้ (มีได้ทีละทริป) */
  openTrip(lineGroupId: string): Promise<Trip | null> {
    return this.prisma.group.findFirst({
      where: { lineGroupId, status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
    });
  }

  async hasAnyTrip(lineGroupId: string): Promise<boolean> {
    return (await this.prisma.group.count({ where: { lineGroupId } })) > 0;
  }

  /** ทริปที่เปิดอยู่ หรือสร้างใหม่ถ้ายังไม่มี (ตอนบอทถูกเชิญเข้ากลุ่ม — FR-10) */
  async ensureTrip(lineGroupId: string, name: string): Promise<{ trip: Trip; created: boolean }> {
    const open = await this.openTrip(lineGroupId);
    if (open) return { trip: open, created: false };
    return { trip: await this.prisma.group.create({ data: { lineGroupId, name } }), created: true };
  }

  /** ปิดทริปเดิม (ถ้ามี) แล้วเปิดทริปใหม่ ย้ายสมาชิกเดิมมาให้เลย ไม่ต้องกดเข้าร่วมใหม่ */
  startNewTrip(lineGroupId: string, name: string): Promise<{ trip: Trip; memberCount: number }> {
    return this.prisma.$transaction(async (db: Prisma.TransactionClient) => {
      const prev = await db.group.findFirst({
        where: { lineGroupId },
        orderBy: { createdAt: 'desc' },
        include: { members: true },
      });
      await db.group.updateMany({
        where: { lineGroupId, status: 'OPEN' },
        data: { status: 'SETTLED', closedAt: new Date() },
      });
      const trip = await db.group.create({
        data: {
          lineGroupId,
          name,
          members: { create: (prev?.members ?? []).map((m) => ({ userId: m.userId })) },
        },
      });
      return { trip, memberCount: prev?.members.length ?? 0 };
    });
  }

  closeTrip(tripId: string) {
    return this.prisma.group.updateMany({
      where: { id: tripId, status: 'OPEN' },
      data: { status: 'SETTLED', closedAt: new Date() },
    });
  }

  /** ทริปตาม id ที่อยู่ในกลุ่ม LINE เดียวกันเท่านั้น (กันกดปุ่มข้ามกลุ่ม) */
  tripInChat(tripId: string, lineGroupId: string): Promise<Trip | null> {
    return this.prisma.group.findFirst({ where: { id: tripId, lineGroupId } });
  }

  /** เข้าร่วมทริป — คืน created=false ถ้าเป็นสมาชิกอยู่แล้ว */
  async join(tripId: string, lineUserId: string, displayName?: string) {
    const user = await this.upsertUser(lineUserId, displayName);
    const existing = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: tripId, userId: user.id } },
    });
    if (!existing) await this.prisma.groupMember.create({ data: { groupId: tripId, userId: user.id } });
    const memberCount = await this.prisma.groupMember.count({ where: { groupId: tripId } });
    return { created: !existing, member: { userId: user.id, lineUserId, name: nameOf(user) }, memberCount };
  }

  async isMember(tripId: string, lineUserId: string): Promise<boolean> {
    const n = await this.prisma.groupMember.count({ where: { groupId: tripId, user: { lineUserId } } });
    return n > 0;
  }

  async members(tripId: string): Promise<Member[]> {
    const rows = await this.prisma.groupMember.findMany({
      where: { groupId: tripId },
      include: { user: true },
      orderBy: { joinedAt: 'asc' },
    });
    return rows.map((r) => ({ userId: r.userId, lineUserId: r.user.lineUserId, name: nameOf(r.user) }));
  }

  /** บันทึกค่าใช้จ่ายร่วม (FR-11) — หารเท่ากัน เศษสตางค์ตกที่คนจ่าย */
  async addExpense(opts: {
    tripId: string;
    payer: Member;
    note: string;
    amountSatang: number;
    taggedUserIds: string[];
    excludePayer: boolean;
    splitCount: number | null;
  }): Promise<ExpenseResult> {
    const members = await this.members(opts.tripId);
    const pick = chooseParticipants({
      payerId: opts.payer.userId,
      memberIds: members.map((m) => m.userId),
      taggedIds: opts.taggedUserIds,
      excludePayer: opts.excludePayer,
      splitCount: opts.splitCount,
    });
    if (!pick.ok) return pick;

    const shares = splitEqually(opts.amountSatang, pick.userIds);
    const expense = await this.prisma.groupExpense.create({
      data: {
        groupId: opts.tripId,
        paidBy: opts.payer.userId,
        amountSatang: opts.amountSatang,
        description: opts.note,
        shares: { create: shares },
      },
    });
    const byId = new Map(members.map((m) => [m.userId, m]));
    return {
      ok: true,
      expense: { id: expense.id, note: expense.description, amountSatang: expense.amountSatang },
      payer: opts.payer,
      shares: shares.map((s) => ({ member: byId.get(s.userId) ?? opts.payer, shareSatang: s.shareSatang })),
    };
  }

  /** ยกเลิกค่าใช้จ่าย — ทำได้เฉพาะคนที่จ่าย และทริปต้องยังเปิดอยู่ */
  async deleteExpense(expenseId: string, lineGroupId: string, lineUserId: string) {
    const e = await this.prisma.groupExpense.findFirst({
      where: { id: expenseId, group: { lineGroupId } },
      include: { payer: true, group: true },
    });
    if (!e) return { ok: false as const, reason: 'not_found' as const };
    if (e.payer.lineUserId !== lineUserId) return { ok: false as const, reason: 'not_payer' as const, payerName: nameOf(e.payer) };
    if (e.group.status !== 'OPEN') return { ok: false as const, reason: 'closed' as const };
    await this.prisma.groupExpense.delete({ where: { id: e.id } }); // shares ลบตาม (onDelete: Cascade)
    return { ok: true as const, note: e.description, amountSatang: e.amountSatang };
  }

  /** ยอดของทริป: ใครจ่ายเท่าไหร่ ส่วนของใครเท่าไหร่ และที่ยังต้องโอน */
  async ledger(trip: Trip): Promise<TripLedger> {
    const [members, expenses, paid] = await Promise.all([
      this.members(trip.id),
      this.prisma.groupExpense.findMany({ where: { groupId: trip.id }, include: { shares: true } }),
      this.prisma.settlement.findMany({ where: { groupId: trip.id, paidAt: { not: null } } }),
    ]);
    const inputs = expenses.map((e) => ({
      paidBy: e.paidBy,
      shares: e.shares.map((s) => ({ userId: s.userId, shareSatang: s.shareSatang })),
    }));
    const paidTransfers = paid.map((p) => ({ from: p.fromUser, to: p.toUser, amountSatang: p.amountSatang }));
    const balances = tripBalances(inputs, paidTransfers);
    const byId = new Map(members.map((m) => [m.userId, m]));

    // คนที่เคยร่วมบิลแต่ไม่อยู่ในรายชื่อสมาชิกแล้ว (กรณีข้อมูลเก่า) ยังต้องแสดง
    const missing = [...balances.keys()].filter((id) => !byId.has(id));
    if (missing.length) {
      const users = await this.prisma.user.findMany({ where: { id: { in: missing } } });
      for (const u of users) byId.set(u.id, { userId: u.id, lineUserId: u.lineUserId, name: nameOf(u) });
    }

    const stats = memberStats(inputs, members.map((m) => m.userId)).map((s) => ({
      ...s,
      member: byId.get(s.userId)!,
      balanceSatang: balances.get(s.userId) ?? 0,
    }));
    return {
      trip,
      members,
      expenseCount: expenses.length,
      totalSatang: expenses.reduce((s, e) => s + e.amountSatang, 0),
      stats: stats.filter((s) => s.member),
      outstanding: remainingTransfers(inputs, paidTransfers),
    };
  }

  /**
   * เคลียร์บิล (FR-12): คำนวณแผนโอนใหม่ทุกครั้ง แทนแผนเดิมที่ยังไม่จ่าย
   * (รายการที่กด "จ่ายแล้ว" เก็บไว้ และนับเป็นเงินที่โอนกันแล้ว)
   */
  async settleUp(trip: Trip): Promise<{ ledger: TripLedger; transfers: PlannedTransfer[] }> {
    const ledger = await this.ledger(trip);
    const byId = new Map(ledger.stats.map((s) => [s.userId, s.member]));
    const rows = await this.prisma.$transaction(async (db: Prisma.TransactionClient) => {
      await db.settlement.deleteMany({ where: { groupId: trip.id, paidAt: null } });
      const created = [];
      for (const t of ledger.outstanding) {
        created.push(
          await db.settlement.create({
            data: { groupId: trip.id, fromUser: t.from, toUser: t.to, amountSatang: t.amountSatang },
          }),
        );
      }
      return created;
    });
    return {
      ledger,
      transfers: rows.map((r) => ({
        id: r.id,
        from: byId.get(r.fromUser)!,
        to: byId.get(r.toUser)!,
        amountSatang: r.amountSatang,
      })),
    };
  }

  /** กด "จ่ายแล้ว" — คนโอนหรือคนรับเท่านั้นที่กดได้ */
  async markPaid(settlementId: string, lineGroupId: string, lineUserId: string) {
    const s = await this.prisma.settlement.findFirst({
      where: { id: settlementId, group: { lineGroupId } },
      include: { from: true, to: true, group: true },
    });
    if (!s) return { ok: false as const, reason: 'stale' as const };
    if (s.from.lineUserId !== lineUserId && s.to.lineUserId !== lineUserId) {
      return { ok: false as const, reason: 'not_party' as const };
    }
    const info = { from: nameOf(s.from), to: nameOf(s.to), amountSatang: s.amountSatang, trip: s.group };
    if (s.paidAt) return { ok: false as const, reason: 'already' as const, ...info };

    // updateMany + paidAt: null กันกดซ้ำพร้อมกันสองคน
    const r = await this.prisma.settlement.updateMany({
      where: { id: s.id, paidAt: null },
      data: { paidAt: new Date() },
    });
    if (r.count === 0) return { ok: false as const, reason: 'already' as const, ...info };
    return { ok: true as const, ...info };
  }

  private upsertUser(lineUserId: string, displayName?: string) {
    return this.prisma.user.upsert({
      where: { lineUserId },
      update: displayName ? { displayName } : {},
      create: { lineUserId, displayName },
    });
  }
}
