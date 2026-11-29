// ===== ตั้งค่าเว็บ: แก้ที่ไฟล์นี้ที่เดียว =====
// ไฟล์นี้ทุกคนเปิดอ่านได้ ห้ามใส่รหัสผ่านหรือ service_role key เด็ดขาด
// (กติกาเกมอย่างเกรด โควตา % ที่เสียตอนแพ้ อยู่ที่ตาราง grades ใน Supabase ไม่ใช่ไฟล์นี้)

// 1) ค่าเชื่อมต่อ (3 ค่าที่ต้องใส่)
const CFG = {
  url: 'YOUR_SUPABASE_URL',        // Supabase > Project Settings > API > Project URL
  key: 'YOUR_SUPABASE_ANON_KEY',   // หน้าเดียวกัน > anon public (เปิดเผยได้ ต่างจาก service_role)
  ts:  'YOUR_TURNSTILE_SITE_KEY'   // Cloudflare > Turnstile > Site key (ตัวที่เปิดเผยได้ ไม่ใช่ Secret key)
};

// 2) ชื่อเว็บ และที่เก็บภาพ
const SITE = {
  name: 'Vanguard Community',      // ชื่อบนแท็บเบราว์เซอร์
  imgDir: 'images/',               // โฟลเดอร์ภาพไอคอน/ตรา (ต้องลงท้ายด้วย /)
  imgExt: 'png'                    // นามสกุลภาพไอคอน/ตรา
};

// 3) สีหลัก (ใส่เป็นโค้ดสี #rrggbb)
const THEME = {
  blue: '#00a8ff',                 // แท็บที่เลือก ปุ่มหลัก แถบความคืบหน้า
  ink: '#000000',                  // สีตัวอักษรและขอบ
  bg: '#ffffff'                    // สีพื้นหลัง (ถ้าไม่มีภาพ images/bg.jpg)
};

// 4) Battle
const BATTLE = {
  pollMs: 3000,                    // เช็กสถานะ Battle ทุกกี่มิลลิวินาที (3000 = 3 วินาที)
  qrPrefix: 'VGB:'                 // ข้อความนำหน้าในรหัส QR (เปลี่ยนแล้วต้องใช้ค่าเดียวกันทุกเครื่อง)
};

// 5) แชท Community
const CHAT = {
  pollMs: 4000,                    // เช็กข้อความใหม่ทุกกี่มิลลิวินาที
  maxLen: 200                      // ความยาวข้อความสูงสุด (ฝั่งเซิร์ฟเวอร์จำกัด 200 ตัวเช่นกัน แก้ใน chat.sql)
};

document.title = SITE.name;
for (const [k, v] of Object.entries(THEME)) document.documentElement.style.setProperty('--' + k, v);

