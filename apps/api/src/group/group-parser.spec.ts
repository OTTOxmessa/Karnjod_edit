import { MentionInput, parseGroupMessage, stripMentions } from './group-parser';

/** สร้าง mention จากข้อความจริง เหมือนที่ LINE ส่งมา */
function mention(text: string, at: string, extra: Partial<MentionInput> = {}): MentionInput {
  const index = text.indexOf(at);
  return { index, length: at.length, type: 'user', ...extra };
}

describe('parseGroupMessage — คำสั่ง', () => {
  it.each([
    ['เข้าร่วม', 'join'],
    ['สรุป', 'summary'],
    ['เคลียร์บิล', 'settle'],
    ['เคลียร์ บิล', 'settle'],
    ['วิธีใช้', 'help'],
  ])('%s → %s', (text, kind) => {
    expect(parseGroupMessage(text)?.kind).toBe(kind);
  });

  it('ปิดทริป ต้องยืนยันแยก', () => {
    expect(parseGroupMessage('ปิดทริป')).toEqual({ kind: 'close', confirmed: false });
    expect(parseGroupMessage('ปิดทริป ยืนยัน')).toEqual({ kind: 'close', confirmed: true });
  });

  it('เริ่มทริปใหม่พร้อมชื่อ', () => {
    expect(parseGroupMessage('เริ่มทริปใหม่ เชียงใหม่ 2569')).toEqual({
      kind: 'newtrip', name: 'เชียงใหม่ 2569', confirmed: false,
    });
    expect(parseGroupMessage('เริ่มทริปใหม่ ยืนยัน')).toEqual({ kind: 'newtrip', name: null, confirmed: true });
  });
});

describe('parseGroupMessage — ค่าใช้จ่าย', () => {
  it('หมูกระทะ 1200 → หารทุกคน คนพิมพ์จ่าย', () => {
    expect(parseGroupMessage('หมูกระทะ 1200')).toEqual({
      kind: 'expense', note: 'หมูกระทะ', amountSatang: 120000, splitCount: null, excludePayer: false, tagged: [],
    });
  });

  it('หมูกระทะ 1200 หาร 4 คน เราจ่าย (ตัวอย่างใน requirement)', () => {
    const c = parseGroupMessage('หมูกระทะ 1200 หาร 4 คน เราจ่าย');
    expect(c).toMatchObject({ kind: 'expense', amountSatang: 120000, splitCount: 4, excludePayer: false });
  });

  it('มีทศนิยม คอมมา และคำว่าบาท', () => {
    expect(parseGroupMessage('ค่าที่พัก 2,450.50 บาท')).toMatchObject({ note: 'ค่าที่พัก', amountSatang: 245050 });
  });

  it('แท็กเพื่อน + ไม่รวมเรา', () => {
    const text = 'ค่าเหล้า 500 @เอ @บี ไม่รวมเรา';
    const c = parseGroupMessage(text, [
      mention(text, '@เอ', { userId: 'U_A' }),
      mention(text, '@บี'), // LINE ไม่ส่ง userId มา
    ]);
    expect(c).toEqual({
      kind: 'expense', note: 'ค่าเหล้า', amountSatang: 50000, splitCount: null, excludePayer: true,
      tagged: [{ userId: 'U_A', name: 'เอ' }, { userId: undefined, name: 'บี' }],
    });
  });

  it('แท็กไว้หน้าข้อความก็ได้ และ "หารกับ"', () => {
    const text = '@เอ ค่าแท็กซี่ 300 หารกับ';
    const c = parseGroupMessage(text, [mention(text, '@เอ', { userId: 'U_A' })]);
    expect(c).toMatchObject({ note: 'ค่าแท็กซี่', amountSatang: 30000, tagged: [{ userId: 'U_A' }] });
  });

  it('ยอดขึ้นก่อนก็ได้: 300 กับข้าว ไม่รวมเรา', () => {
    expect(parseGroupMessage('300 กับข้าว ไม่รวมเรา')).toEqual({
      kind: 'expense', note: 'กับข้าว', amountSatang: 30000, splitCount: null, excludePayer: true, tagged: [],
    });
    expect(parseGroupMessage('1200 บาท หมูกระทะ หาร 4')).toMatchObject({ note: 'หมูกระทะ', amountSatang: 120000, splitCount: 4 });
    expect(parseGroupMessage('150 ค่าน้ำมัน')).toMatchObject({ note: 'ค่าน้ำมัน', amountSatang: 15000 });
  });

  it.each(['7 โมงเจอกัน', '5 คนพอไหม', '2 ทุ่มนะ', '300 ข้าว 50'])('ตัวเลขที่ไม่ใช่เงิน "%s" → ไม่ตอบ', (text) => {
    expect(parseGroupMessage(text)).toBeNull();
  });

  it.each(['นัด 7 โมงนะ', 'ห้อง 302 ชั้นสอง', 'ไปกันกี่คน', '555', 'ข้าว 0'])(
    'ข้อความคุยทั่วไป "%s" → ไม่ตอบ',
    (text) => {
      expect(parseGroupMessage(text)).toBeNull();
    },
  );

  it('ยอดเกิน 1 ล้านบาท → ไม่ถือเป็นค่าใช้จ่าย (กันพิมพ์ผิด)', () => {
    expect(parseGroupMessage('ค่าบ้าน 2000000')).toBeNull();
  });

  it('แท็กบอทแต่อ่านไม่ออก → วิธีใช้', () => {
    const text = '@Karnjod ทำอะไรได้บ้าง';
    expect(parseGroupMessage(text, [mention(text, '@Karnjod', { isSelf: true })])).toEqual({ kind: 'help' });
  });

  it('แท็กบอท + สรุป ยังเป็นคำสั่งสรุป', () => {
    const text = '@Karnjod สรุป';
    expect(parseGroupMessage(text, [mention(text, '@Karnjod', { isSelf: true })])?.kind).toBe('summary');
  });
});

describe('stripMentions', () => {
  it('@All ไม่ถูกนับเป็นคนที่แท็ก', () => {
    const text = 'ข้าว 400 @All';
    const r = stripMentions(text, [{ index: text.indexOf('@All'), length: 4, type: 'all' }]);
    expect(r).toMatchObject({ clean: 'ข้าว 400', tagged: [], mentionAll: true });
  });
});
