// ===== เพื่อน: เพิ่มเพื่อน / ยอมรับ-ปฏิเสธคำขอ / ลบเพื่อน / แชทส่วนตัว =====
// ต้องรัน friends.sql ก่อน (ใช้ rpc, esc, num, toast, errText, ERR, go จาก shell.js และ CH จาก chat.js)
Object.assign(ERR, {
  'player not found': 'ไม่พบผู้เล่นชื่อนี้', 'cannot add yourself': 'เพิ่มตัวเองเป็นเพื่อนไม่ได้',
  'already friends': 'เป็นเพื่อนกันอยู่แล้ว', 'already requested': 'ส่งคำขอไปแล้ว รอเขากดยอมรับ',
  'too many requests': 'มีคำขอที่รอตอบมากเกินไป (สูงสุด 20)', 'friend limit': 'มีเพื่อนครบ 100 คนแล้ว',
  'no request': 'ไม่พบคำขอนี้', 'not friends': 'ยังไม่ได้เป็นเพื่อนกัน'
});

// เปิดได้ 2 ทาง: เมนูผู้เล่น > เพื่อน หรือแท็บ "เพื่อน" ในหน้า Community
VIEWS.friends = async () => {
  const L = await rpc('friends_list');
  const inc = L.filter(x => x.state === 'incoming'), out = L.filter(x => x.state === 'outgoing'), fr = L.filter(x => x.state === 'friend');
  const row = (x, btns) => `<div class="c"><div class="row"><b>${esc(x.username)}</b><span class="mut">${esc(x.grade)} · ${num(x.pts)}</span></div>
    <div class="row" style="justify-content:flex-start">${btns}</div></div>`;
  const b = (k, n, t) => `<button class="bt" data-fr="${k}" data-n="${esc(n)}">${t}</button>`;
  return `<h4>เพิ่มเพื่อน</h4><form id="fr-f" class="row"><input id="fr-n" maxlength="20" placeholder="พิมพ์ชื่อผู้ใช้ของเพื่อน" autocomplete="off"><button class="bt">ส่งคำขอ</button></form>`
    + (inc.length ? '<h4>คำขอที่ส่งมาหาฉัน</h4>' + inc.map(x => row(x, b('ok', x.username, 'ยอมรับ') + b('rm', x.username, 'ปฏิเสธ'))).join('') : '')
    + (out.length ? '<h4>คำขอที่ฉันส่งไป (รอเขายอมรับ)</h4>' + out.map(x => row(x, b('rm', x.username, 'ยกเลิกคำขอ'))).join('') : '')
    + `<h4>เพื่อนของฉัน (${fr.length}/100)</h4>`
    + (fr.map(x => row(x, b('chat', x.username, 'แชท') + b('del', x.username, 'ลบเพื่อน'))).join('') || '<span class="mut">ยังไม่มีเพื่อน ลองพิมพ์ชื่อเพื่อนด้านบน</span>');
};

document.addEventListener('submit', async e => {
  if (e.target.id !== 'fr-f') return;
  e.preventDefault();
  const n = $('#fr-n').value.trim(); if (!n) return;
  try { const r = await rpc('friend_request', { uname: n }); toast(r === 'accepted' ? 'เป็นเพื่อนกันแล้ว (เขาเคยขอมาก่อน)' : 'ส่งคำขอแล้ว'); go('friends'); }
  catch (err) { toast(errText(err)); }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-fr]'); if (!b) return;
  const k = b.dataset.fr, n = b.dataset.n;
  try {
    if (k === 'chat') { CH.room = 'f:' + n; return go('chat'); }
    if (k === 'del' && !confirm('ลบ ' + n + ' ออกจากเพื่อน?')) return;
    if (k === 'ok') { await rpc('friend_accept', { uname: n }); toast('เป็นเพื่อนกับ ' + n + ' แล้ว'); }
    else { await rpc('friend_remove', { uname: n }); toast(k === 'del' ? 'ลบเพื่อนแล้ว' : 'ดำเนินการแล้ว'); }
    go('friends');
  } catch (err) { toast(errText(err)); }
});
                          
