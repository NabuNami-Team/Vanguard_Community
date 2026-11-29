// ===== โครงหน้าหลังล็อกอิน: แถบบน + แถบล่าง + เมนูผู้เล่น =====
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString('en-US');

// ใส่ภาพจากโฟลเดอร์ images/ ถ้ายังไม่มีไฟล์ จะแสดงอีโมจิแทนให้ก่อน
const img = (n, fb, c = '') => `<img class="${c}" src="images/${n}.png" alt="" onerror="this.outerHTML='<span class=fb>${fb}</span>'">`;

let tt;
const toast = t => { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2800); };
const rpc = async (fn, a) => { const r = await sb.rpc(fn, a); if (r.error) throw r.error; return r.data; };

const ERR = {
  'quota exceeded': 'โควตาตั้งเควสวันนี้ไม่พอ',
  'cannot accept': 'รับเควสนี้ไม่ได้',
  'duplicate key': 'คุณมีเควสที่รับอยู่แล้ว ต้องทำให้เสร็จหรือยกเลิกก่อน',
  'has not accepted': 'ชื่อนี้ยังไม่ได้รับเควสนี้',
  'not your open quest': 'ไม่ใช่เควสของคุณ หรือจ่ายไปแล้ว'
};
const errText = e => { const m = (e && e.message) || ''; const k = Object.keys(ERR).find(k => m.includes(k)); return k ? ERR[k] : 'เกิดข้อผิดพลาด: ' + m; };

const GI = ['grade-0', 'grade-1', 'grade-2', 'grade-3', 'grade-4', 'champion'];
const TABS = { battle: ['⚔️', 'Battle'], quests: ['📜', 'เควส'], accepted: ['✅', 'ที่รับ'], rank: ['🏆', 'อันดับ'] };
const VIEWS = {};
let ME = null, TAB = 'quests';

const soon = t => `<div class="c"><b>${t}</b><span class="mut">กำลังจะมา (ขั้นถัดไป)</span></div>`;
VIEWS.battle = () => soon('Battle (QR)');
VIEWS.rank = () => soon('อันดับผู้เล่นและกิลด์');
VIEWS.chat = () => soon('Community (แชทกิลด์ / แชทโลก)');

VIEWS.log = async () => {
  const { data } = await sb.from('point_log').select('delta,reason,at').order('at', { ascending: false }).limit(30);
  return '<h4>ประวัติพ้อยท์</h4>' + ((data || []).map(l => `<div class="c row"><span>${esc(l.reason)}</span><b>${l.delta > 0 ? '+' : ''}${num(l.delta)}</b></div>`).join('') || '<div class="c mut">ยังไม่มีประวัติ</div>');
};
VIEWS.ladder = async () => {
  const { data } = await sb.from('grades').select('*').order('min_pts');
  return '<h4>บันไดเกรด</h4>' + (data || []).map((g, i) => `<div class="c row"><span style="display:flex;gap:8px;align-items:center">${img(GI[i], '🎖️', 'gb')}<b>${esc(g.name)}</b></span><span class="mut">${num(g.min_pts)} พ้อยท์ · โควตา ${num(g.quota)} · แพ้ -${g.loss}%</span></div>`).join('');
};

async function refreshMe() { ME = (await rpc('my_status'))[0]; chrome(); }

function chrome() {
  $('#pbtn').innerHTML = img('avatar-default', '👤', 'av') + `<span><b>${esc(ME.username)}</b><br><small>${esc(ME.adm ? 'Admin' : ME.grade)} · ${num(ME.pts)}</small></span>` + img(ME.adm ? 'admin' : GI[ME.gidx], '🎖️', 'gb');
  $('#cbtn').innerHTML = img('nav-chat', '💬', 'ic') + '<b>Community</b>';
  $('#plus').innerHTML = img('nav-create', '+', 'ic');
  document.querySelectorAll('.bar5 [data-t]').forEach(b => {
    const k = b.dataset.t; if (k === 'create') return;
    b.innerHTML = img('nav-' + k, TABS[k][0], 'ic') + `<span>${TABS[k][1]}</span>`;
    b.classList.toggle('on', k === TAB);
  });
}

async function go(t) {
  TAB = t; chrome();
  const v = $('#view'); v.innerHTML = '<p class="mut">กำลังโหลด...</p>';
  try { v.innerHTML = await VIEWS[t](); } catch (e) { v.innerHTML = '<div class="c">' + esc(errText(e)) + '</div>'; }
}

function openDrawer() {
  const pct = ME.next_pts ? Math.round((ME.pts - ME.cur_min) / (ME.next_pts - ME.cur_min) * 100) : 100;
  $('#drawer').hidden = false;
  $('#drawer').innerHTML = `<div class="dim" data-x></div><aside>
    ${img('avatar-default', '👤', 'avbig')}<b>${esc(ME.username)}</b>
    <div class="row"><span>${esc(ME.adm ? 'Admin' : ME.grade)} · ${num(ME.pts)} พ้อยท์</span>${img(ME.adm ? 'admin' : GI[ME.gidx], '🎖️', 'gb')}</div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <small class="mut">${ME.next_pts ? 'อีก ' + num(ME.next_pts - ME.pts) + ' พ้อยท์ถึงเกรดถัดไป' : 'เกรดสูงสุดแล้ว'}</small>
    <button data-m="profile">โปรไฟล์และประวัติ</button>
    <button data-m="guild">กิลด์ของฉัน</button>
    <button data-m="friends">เพื่อน</button>
    <button data-m="ladder">บันไดเกรด</button>
    ${ME.adm ? '<button data-m="admin">Admin</button>' : ''}
    <button data-m="install">ติดตั้งแอปลงหน้าจอ</button>
    <button data-m="out">ออกจากระบบ</button></aside>`;
}

$('#pbtn').onclick = openDrawer;
$('#cbtn').onclick = () => go('chat');
document.querySelector('.bar5').onclick = e => { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); };
$('#drawer').onclick = e => {
  const b = e.target.closest('[data-m],[data-x]'); if (!b) return;
  $('#drawer').hidden = true;
  const m = b.dataset.m;
  if (m === 'out') sb.auth.signOut();
  else if (['log', 'ladder', 'guild', 'profile', 'admin', 'friends'].includes(m)) go(m);
  else if (m === 'install') installApp();
  else if (m) toast('กำลังจะมา (ขั้นถัดไป)');
};

// app.js เรียกฟังก์ชันนี้หลังล็อกอินสำเร็จ
async function initShell() {
  try { await refreshMe(); go(TAB === 'log' || TAB === 'ladder' || TAB === 'profile' || TAB === 'admin' || TAB === 'friends' ? 'quests' : TAB); } catch (e) { toast(errText(e)); }
                                                                                                                                          }
  
