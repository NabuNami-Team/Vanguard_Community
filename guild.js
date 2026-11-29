// ===== กิลด์: สร้าง / เข้าร่วม (รหัส QR หรือขอเข้าร่วม) / หัวหน้า-รอง / โอนหัวหน้า / สูงสุด 30 คน =====
// ต้องรัน social.sql ก่อน
Object.assign(ERR, {
  'already in guild': 'คุณอยู่ในกิลด์แล้ว', 'guild not found': 'ไม่พบรหัสเชิญนี้', 'guild full': 'กิลด์เต็มแล้ว (30 คน)',
  'not allowed': 'คุณไม่มีสิทธิ์ทำรายการนี้', 'no request': 'ไม่พบคำขอนี้',
  'transfer leadership first': 'โอนหัวหน้าให้คนอื่นก่อนจึงจะออกได้', 'too many requests': 'ส่งคำขอได้ไม่เกิน 5 กิลด์พร้อมกัน'
});
const gErr = e => (e.message || '').includes('guilds_name_key') ? 'ชื่อกิลด์นี้ถูกใช้แล้ว' : errText(e);
const ROLE = { leader: 'หัวหน้า', deputy: 'รอง', member: 'สมาชิก' };

const gQr = t => {
  const q = qrcode(0, 'M'); q.addData(t); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 1},${r + 1}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
};

// สแกน QR เชิญด้วยกล้องมือถือ -> เปิดเว็บด้วย ?guild=รหัส -> เข้ากิลด์อัตโนมัติหลังล็อกอิน
const gl = new URLSearchParams(location.search).get('guild');
if (gl) { sessionStorage.setItem('guildCode', gl.toUpperCase()); history.replaceState(null, '', location.pathname); TAB = 'guild'; }

VIEWS.guild = async () => {
  const pc = sessionStorage.getItem('guildCode');
  if (pc) { sessionStorage.removeItem('guildCode'); try { await rpc('join_guild_code', { c: pc }); toast('เข้าร่วมกิลด์แล้ว'); } catch (e) { toast(gErr(e)); } }
  const g = await rpc('my_guild');
  if (!g) {
    const O = await rpc('open_guilds');
    return `<h4>กิลด์</h4>
      <div class="c"><b>สร้างกิลด์ (คุณเป็นหัวหน้า)</b><input id="g-name" maxlength="30" placeholder="ตั้งชื่อกิลด์ได้ตามใจ"><button class="bt b" data-g="create">สร้างกิลด์</button></div>
      <div class="c"><b>เข้าร่วมด้วยรหัสเชิญ</b><input id="g-code" placeholder="รหัสเชิญ เช่น GAB12C"><button class="bt" data-g="code">เข้าร่วม</button></div>
      <h4>กิลด์ที่เปิดรับ</h4>`
      + (O.map(x => `<div class="c row"><span><b>${esc(x.name)}</b> <small class="mut">${x.cnt}/30</small></span>${x.requested
        ? `<button class="bt" data-g="unreq" data-i="${x.id}">ยกเลิกคำขอ</button>` : `<button class="bt b" data-g="req" data-i="${x.id}">ขอเข้าร่วม</button>`}</div>`).join('') || '<div class="c mut">ยังไม่มีกิลด์</div>');
  }
  const lead = g.role === 'leader', mng = lead || g.role === 'deputy';
  const pts = g.members.reduce((s, m) => s + (m.adm ? 0 : m.pts), 0);
  const url = location.origin + location.pathname + '?guild=' + g.code;
  return `<h4>กิลด์ของฉัน</h4><div class="c">
      <div class="row"><span style="display:flex;gap:8px;align-items:center">${img('guild-default', '🛡️', 'av')}<span><b>${esc(g.name)}</b><br><small class="mut">สมาชิก ${g.members.length}/30 · พ้อยท์รวม ${num(pts)}${g.by_admin ? ' (กิลด์ Admin ไม่นับอันดับ)' : ''}</small></span></span><span class="tag">${ROLE[g.role]}</span></div>
      <small class="mut">รหัสเชิญ: <b>${g.code}</b> · สแกน QR ด้วยกล้องมือถือเพื่อเข้ากิลด์</small><div class="gq">${gQr(url)}</div></div>`
    + (mng && g.requests.length ? '<h4>คำขอเข้าร่วม</h4>' + g.requests.map(r => `<div class="c row"><b>${esc(r.name)}</b><span><button class="bt b" data-g="ok" data-u="${r.uid}">อนุมัติ</button> <button class="bt" data-g="no" data-u="${r.uid}">ปฏิเสธ</button></span></div>`).join('') : '')
    + '<h4>สมาชิก</h4>' + g.members.map(m => `<div class="c"><div class="row"><span><b>${esc(m.name)}</b> <span class="tag">${ROLE[m.role]}</span></span><span class="mut">${m.adm ? 'Admin' : num(m.pts)}</span></div>${lead && m.role !== 'leader'
      ? `<div class="row"><button class="bt" data-g="dep" data-u="${m.uid}" data-on="${m.role === 'deputy' ? 0 : 1}">${m.role === 'deputy' ? 'ปลดรอง' : 'แต่งตั้งรอง'}</button><button class="bt r" data-g="xfer" data-u="${m.uid}">โอนหัวหน้า</button></div>` : ''}</div>`).join('')
    + `<button class="bt r" data-g="leave">${lead && g.members.length === 1 ? 'ยุบกิลด์' : 'ออกจากกิลด์'}</button>`;
};

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  const k = b.dataset.g, d = b.dataset;
  try {
    if (k === 'create') await rpc('create_guild', { n: $('#g-name').value });
    else if (k === 'code') await rpc('join_guild_code', { c: $('#g-code').value });
    else if (k === 'req') { await rpc('request_join', { gid: +d.i }); toast('ส่งคำขอแล้ว รอหัวหน้าหรือรองอนุมัติ'); }
    else if (k === 'unreq') await rpc('cancel_request', { gid: +d.i });
    else if (k === 'ok') await rpc('approve_request', { uid: d.u });
    else if (k === 'no') await rpc('reject_request', { uid: d.u });
    else if (k === 'dep') await rpc('set_deputy', { uid: d.u, on_: d.on === '1' });
    else if (k === 'xfer') await rpc('transfer_leader', { uid: d.u });
    else if (k === 'leave') await rpc('leave_guild');
  } catch (err) { toast(gErr(err)); }
  go('guild');
});
  
