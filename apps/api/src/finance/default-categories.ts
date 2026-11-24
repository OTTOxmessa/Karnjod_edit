/** หมวดกลางที่ทุกคนใช้ร่วมกัน (userId = null) — แก้ keywords ได้ตามใจ แล้วรัน seed ใหม่ */
export const DEFAULT_CATEGORIES: {
  name: string;
  type: 'INCOME' | 'EXPENSE';
  keywords: string[];
}[] = [
  {
    name: 'อาหารและเครื่องดื่ม',
    type: 'EXPENSE',
    keywords: ['ข้าว', 'กาแฟ', 'ชา', 'น้ำ', 'ขนม', 'ก๋วยเตี๋ยว', 'หมูกระทะ', 'ชาบู', 'ส้มตำ', 'อาหาร', 'มื้อ', 'กับข้าว', 'ผลไม้', 'นม', 'เบเกอรี่', 'pizza', 'kfc', 'mk', 'starbucks', 'amazon', 'grabfood', 'lineman'],
  },
  {
    name: 'เดินทาง',
    type: 'EXPENSE',
    keywords: ['ค่ารถ', 'รถเมล์', 'แท็กซี่', 'taxi', 'วิน', 'grab', 'bolt', 'bts', 'mrt', 'น้ำมัน', 'ทางด่วน', 'ที่จอดรถ', 'ตั๋ว', 'สองแถว'],
  },
  {
    name: 'ที่พักและบิล',
    type: 'EXPENSE',
    keywords: ['ค่าหอ', 'ค่าเช่า', 'ค่าห้อง', 'ค่าไฟ', 'ค่าน้ำ', 'ค่าเน็ต', 'อินเทอร์เน็ต', 'ค่าโทรศัพท์', 'ค่าโทร', 'เติมเงิน'],
  },
  {
    name: 'ช้อปปิ้ง',
    type: 'EXPENSE',
    keywords: ['เสื้อ', 'กางเกง', 'รองเท้า', 'กระเป๋า', 'shopee', 'lazada', 'ของใช้', 'สบู่', 'แชมพู', '7-11', 'เซเว่น', 'lotus', 'big c', 'makro'],
  },
  {
    name: 'บันเทิง',
    type: 'EXPENSE',
    keywords: ['หนัง', 'เกม', 'netflix', 'spotify', 'youtube', 'คอนเสิร์ต', 'เที่ยว', 'steam', 'robux'],
  },
  {
    name: 'การศึกษา',
    type: 'EXPENSE',
    keywords: ['หนังสือ', 'ค่าเทอม', 'คอร์ส', 'ปริ้น', 'ถ่ายเอกสาร', 'เครื่องเขียน', 'ชีท'],
  },
  { name: 'อื่นๆ', type: 'EXPENSE', keywords: [] },
  {
    name: 'เงินเดือน',
    type: 'INCOME',
    keywords: ['เงินเดือน', 'ค่าจ้าง', 'ค่าแรง', 'ฟรีแลนซ์', 'freelance'],
  },
  { name: 'รายได้อื่น', type: 'INCOME', keywords: ['โบนัส', 'ขายของ', 'ได้เงิน', 'รายได้', 'ดอกเบี้ย', 'คืนเงิน'] },
];
