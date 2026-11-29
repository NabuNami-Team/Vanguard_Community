// ===== ปุ่ม "ติดตั้งแอปลงหน้าจอ" (อยู่ในเมนูผู้เล่น ซ้ายบน) =====
// ต้องมี manifest.json, sw.js, ไอคอน 3 ไฟล์ และเว็บต้องเปิดด้วย HTTPS
let DEFER = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); DEFER = e; });   // Android Chrome
window.addEventListener('appinstalled', () => { DEFER = null; toast('ติดตั้งแอปแล้ว'); });

async function installApp() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return toast('คุณใช้งานแอปที่ติดตั้งไว้แล้ว');
  if (DEFER) { DEFER.prompt(); await DEFER.userChoice; DEFER = null; return; }
  alert(/iphone|ipad|ipod/i.test(navigator.userAgent)
    ? 'iPhone: เปิดเว็บใน Safari แล้วกดปุ่มแชร์ จากนั้นเลือก "เพิ่มลงหน้าจอโฮม"'
    : 'กดเมนู ⋮ ของเบราว์เซอร์ แล้วเลือก "ติดตั้งแอป" หรือ "เพิ่มลงหน้าจอหลัก"');
}

