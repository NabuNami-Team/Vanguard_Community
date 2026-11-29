// ล็อกอิน Admin: ใช้บัญชีเดียวกับระบบหลัก แต่เซิร์ฟเวอร์ต้องยืนยันว่าอยู่ในตาราง admin_accounts
// (ต้องรัน admin-setup.sql ใน Supabase ก่อน) ถ้าไม่ใช่ Admin จะถูกออกจากระบบทันที
$('#f-adm').onsubmit = async e => {
  e.preventDefault();
  const t = human('adm'); if (!t) return;
  const f = e.target; busy(f, true); msg('');
  admTry = true;
  const r = await signIn($('#a-id').value.trim(), $('#a-pw').value, t);
  let ok = false;
  if (!r.error) {
    ok = (await sb.rpc('is_admin')).data === true;
    if (!ok) await sb.auth.signOut();
  }
  admTry = false;
  if (ok) route((await sb.auth.getSession()).data.session);
  else msg('Wrong admin account or password');
  rst('adm'); busy(f, false);
};

// ===== เครื่องมือ Admin (เมนูผู้เล่น > Admin) : ต้องรัน admin.sql ก่อน =====
Object.assign(ERR, { 'player not found': 'ไม่พบผู้เล่นชื่อนี้', 'bad amount': 'จำนวนพ้อยท์ต้องไม่ใช่ 0 และไม่เกิน 100,000' });
let ADM = null;
VIEWS.admin = async () => {
  if (!ME.adm) return '<div class="c">เฉพาะ Admin</div>';
  const qs = await rpc('admin_open_quests'), p = ADM;
  return `<h4>ผู้เล่น</h4><form id="ad-s" class="row"><input id="ad-n" placeholder="ค้นหาจากชื่อผู้ใช้" value="${p ? esc(p.username) : ''}"><button class="bt">ค้นหา</button></form>`
    + (p ? `<div class="c"><div class="row"><b>${esc(p.username)}</b><span>${p.adm ? 'Admin' : esc(p.grade)}</span></div>
        <span class="mut">${num(p.pts)} พ้อยท์ · ${p.muted ? 'ถูกปิดเสียงอยู่' : 'แชทปกติ'}</span>
        <input id="ad-d" type="number" placeholder="จำนวนพ้อยท์ (ใส่ - เพื่อหัก)"><input id="ad-w" maxlength="60" placeholder="เหตุผล (ไม่บังคับ)">
        <div class="row"><button class="bt" data-ad="adj">ปรับพ้อยท์</button><button class="bt" data-ad="mute">ปิดเสียง 60 นาที</button><button class="bt" data-ad="unmute">เปิดเสียง</button></div></div>` : '')
    + '<h4>เควสที่เปิดอยู่ (ลบได้ทุกอัน)</h4>'
    + (qs.map(q => `<div class="c"><div class="row"><b>${esc(q.title)}</b><span>+${num(q.pts)}</span></div><span class="mut">โดย ${esc(q.by_name)} · ${esc(q.kind)}</span><button class="bt" data-ad="dq" data-id="${q.id}">ลบเควส</button></div>`).join('') || '<span class="mut">ไม่มี</span>');
};
document.addEventListener('submit', async e => {
  if (e.target.id !== 'ad-s') return;
  e.preventDefault();
  try { ADM = (await rpc('admin_player', { uname: $('#ad-n').value.trim() }))[0] || null; if (!ADM) toast('ไม่พบผู้เล่นชื่อนี้'); go('admin'); }
  catch (err) { toast(errText(err)); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ad]'); if (!b) return;
  const k = b.dataset.ad;
  try {
    if (k === 'dq') { await rpc('admin_delete_quest', { q: +b.dataset.id }); toast('ลบเควสแล้ว'); }
    else {
      const n = ADM.username;
      if (k === 'adj') { await rpc('admin_adjust_pts', { uname: n, delta: parseInt($('#ad-d').value, 10) || 0, why: $('#ad-w').value }); toast('ปรับพ้อยท์แล้ว'); }
      if (k === 'mute') { await rpc('admin_mute', { uname: n, minutes: 60 }); toast('ปิดเสียงแล้ว'); }
      if (k === 'unmute') { await rpc('admin_unmute', { uname: n }); toast('เปิดเสียงแล้ว'); }
      ADM = (await rpc('admin_player', { uname: n }))[0] || null;
    }
    go('admin');
  } catch (err) { toast(errText(err)); }
});
