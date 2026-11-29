// ===== Community: แชทโลก / แชทกิลด์ / กลุ่มเล็กที่สร้างเองได้ฟรี =====
// ต้องรัน chat.sql ก่อน (ใช้ rpc, esc, toast, errText, ERR, ME, TAB, go จาก shell.js)
Object.assign(ERR, {
  'muted': 'คุณถูกปิดเสียงชั่วคราว', 'slow down': 'ส่งเร็วเกินไป รอสักครู่', 'empty message': 'พิมพ์ข้อความก่อน',
  'not in guild': 'คุณยังไม่ได้อยู่ในกิลด์ (สร้างหรือเข้าร่วมได้ที่เมนูผู้เล่น > กิลด์)', 'not in group': 'คุณไม่ได้อยู่ในกลุ่มนี้',
  'too many groups': 'สร้างกลุ่มได้สูงสุด 3 กลุ่ม', 'too many groups joined': 'เข้าร่วมได้สูงสุด 10 กลุ่ม',
  'group full': 'กลุ่มเต็มแล้ว (20 คน)', 'already in group': 'คุณอยู่ในกลุ่มนี้แล้ว', 'group not found': 'ไม่พบรหัสกลุ่มนี้',
  'owner cannot leave': 'เจ้าของกลุ่มออกไม่ได้ ให้ลบกลุ่มแทน'
});

let CH = { room: 'world', groups: [], timer: null };
const fmtT = s => new Date(s).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

const msgHtml = m => `<div class="cm${m.mine ? ' me' : ''}">
  <div class="mut"><b>${esc(m.name)}</b>${m.adm ? ' <span class="tag">Admin</span>' : ''} · ${fmtT(m.at)}</div>
  <div>${esc(m.body)}</div>
  ${ME && ME.adm && !m.mine ? `<div class="row" style="justify-content:flex-start"><button class="bt" data-ch="del" data-id="${m.id}">ลบ</button><button class="bt" data-ch="mute" data-n="${esc(m.name)}">ปิดเสียง 60 นาที</button></div>` : ''}</div>`;

async function listHtml() {
  try {
    const m = await rpc('chat_list', { r: CH.room });
    return m.map(msgHtml).join('') || '<span class="mut">ยังไม่มีข้อความ เริ่มคุยได้เลย</span>';
  } catch (e) { return `<div class="c">${esc(errText(e))}</div>`; }
}

const tabsHtml = () => {
  const t = [['world', 'โลก'], ['guild', 'กิลด์'], ...CH.groups.map(g => ['c:' + g.id, g.name]), ['friends', 'เพื่อน'], ['manage', '＋ กลุ่ม']];
  return `<div class="chips">${t.map(([k, n]) => `<button data-ch="room" data-r="${k}" class="${k === CH.room ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`;
};

const manageHtml = () => `<h4>กลุ่มเล็กของฉัน (สร้างฟรี ไม่เสียพ้อยท์)</h4>
  ${CH.groups.map(g => `<div class="c"><div class="row"><b>${esc(g.name)}</b><span class="mut">${g.members}/20 คน</span></div>
    <span class="mut">รหัสเชิญ: <b>${esc(g.code)}</b></span>
    <button class="bt" data-ch="${g.is_owner ? 'delg' : 'leave'}" data-id="${g.id}">${g.is_owner ? 'ลบกลุ่ม' : 'ออกจากกลุ่ม'}</button></div>`).join('') || '<span class="mut">ยังไม่มีกลุ่ม</span>'}
  <div class="c"><b>สร้างกลุ่มใหม่</b><input id="cg-n" maxlength="30" placeholder="ชื่อกลุ่ม (2-30 ตัว)"><button class="bt" data-ch="newg">สร้างกลุ่ม</button></div>
  <div class="c"><b>เข้าร่วมด้วยรหัส</b><input id="cg-c" placeholder="รหัสกลุ่ม เช่น CAB12CD3"><button class="bt" data-ch="joing">เข้าร่วม</button></div>`;

VIEWS.chat = async () => {
  clearInterval(CH.timer);
  CH.groups = await rpc('my_chat_groups');
  if (CH.room.startsWith('c:') && !CH.groups.some(g => 'c:' + g.id === CH.room)) CH.room = 'world';
  if (CH.room === 'manage') return tabsHtml() + manageHtml();
  const h = tabsHtml() + (CH.room.startsWith('f:') ? `<h4>แชทกับ ${esc(CH.room.slice(2))}</h4>` : '') + `<div id="chatlist">${await listHtml()}</div>
    <form id="chat-f"><input id="chat-in" maxlength="${CHAT.maxLen}" placeholder="พิมพ์ข้อความ..." autocomplete="off"><button class="bt">ส่ง</button></form>`;
  CH.timer = setInterval(pollChat, CHAT.pollMs);
  setTimeout(() => { const l = $('#chatlist'); if (l) l.scrollTop = l.scrollHeight; }, 0);
  return h;
};

async function pollChat() {
  const l = $('#chatlist');
  if (TAB !== 'chat' || !l || CH.room === 'manage') return clearInterval(CH.timer);
  const near = l.scrollHeight - l.scrollTop - l.clientHeight < 80;
  l.innerHTML = await listHtml();
  if (near) l.scrollTop = l.scrollHeight;
}

document.addEventListener('submit', async e => {
  if (e.target.id !== 'chat-f') return;
  e.preventDefault();
  const i = $('#chat-in'), t = i.value.trim(); if (!t) return;
  try { await rpc('send_message', { r: CH.room, b: t }); i.value = ''; await pollChat(); const l = $('#chatlist'); if (l) l.scrollTop = l.scrollHeight; }
  catch (err) { toast(errText(err)); }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ch]'); if (!b) return;
  const k = b.dataset.ch;
  try {
    if (k === 'room') { if (b.dataset.r === 'friends') return go('friends'); CH.room = b.dataset.r; return go('chat'); }
    if (k === 'del') { await rpc('admin_delete_message', { m: +b.dataset.id }); return pollChat(); }
    if (k === 'mute') { await rpc('admin_mute', { uname: b.dataset.n, minutes: 60 }); return toast('ปิดเสียง ' + b.dataset.n + ' 60 นาทีแล้ว'); }
    if (k === 'newg') { const n = $('#cg-n').value.trim(); if (n.length < 2) return toast('ชื่อกลุ่มต้องยาว 2 ตัวขึ้นไป'); await rpc('create_chat_group', { n }); toast('สร้างกลุ่มแล้ว'); }
    if (k === 'joing') { await rpc('join_chat_group', { c: $('#cg-c').value.trim() }); toast('เข้าร่วมแล้ว'); }
    if (k === 'leave') { await rpc('leave_chat_group', { g: +b.dataset.id }); toast('ออกจากกลุ่มแล้ว'); }
    if (k === 'delg') { if (!confirm('ลบกลุ่มนี้และข้อความทั้งหมด?')) return; await rpc('delete_chat_group', { g: +b.dataset.id }); toast('ลบกลุ่มแล้ว'); }
    go('chat');
  } catch (err) { toast(errText(err)); }
});
                                  
