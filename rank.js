// ===== อันดับ: ผู้เล่น / กิลด์ (ไม่นับ Admin) =====
// ต้องรัน social.sql ก่อน (ใช้ rpc, img, GI, esc, num, go จาก shell.js)
let RK = 'p';
const medal = i => i <= 3 ? img('rank-' + i, ['🥇', '🥈', '🥉'][i - 1], 'ic') : `<b style="width:26px;text-align:center">${i}</b>`;

VIEWS.rank = async () => {
  const sy = new Date(Date.now() + 72e5).getUTCFullYear();
  const left = Math.ceil((Date.UTC(sy + 1, 0, 1) - 72e5 - Date.now()) / 864e5);
  const chips = `<div class="chips">${[['p', 'ผู้เล่น'], ['g', 'กิลด์']].map(([k, t]) => `<button class="bt ${k === RK ? 'b' : ''}" data-rk="${k}">${t}</button>`).join('')}</div>`;
  const note = `<div class="c mut">ซีซัน ${sy} · พ้อยท์ทุกคนรีเซ็ตเป็น 0 วันที่ 1 ม.ค. ${sy + 1} เวลา 05:00 (อีก ${left} วัน) · ไม่นับ Admin</div>`;
  if (RK === 'g') {
    const L = await rpc('rank_guilds', { lim: 50 });
    return chips + note + '<div class="c mut">คะแนนกิลด์ = ผลรวมพ้อยท์สมาชิก (สูงสุด 30 คน) ไม่นับ Admin และกิลด์ที่ Admin สร้าง</div>'
      + (L.map(x => `<div class="c row ${x.mine ? 'me' : ''}"><span style="display:flex;gap:8px;align-items:center">${medal(+x.pos)}${img('guild-default', '🛡️', 'gb')}<b>${esc(x.name)}</b><small class="mut">${x.cnt}/30</small></span><b>${num(x.pts)}</b></div>`).join('') || '<div class="c mut">ยังไม่มีกิลด์</div>');
  }
  const L = await rpc('rank_players', { lim: 50 });
  return chips + note
    + (L.map(x => `<div class="c row ${x.me ? 'me' : ''}"><span style="display:flex;gap:8px;align-items:center">${medal(+x.pos)}${img(GI[x.gidx], '🎖️', 'gb')}<b>${esc(x.name)}</b></span><b>${num(x.pts)}</b></div>`).join('') || '<div class="c mut">ยังไม่มีผู้เล่น</div>');
};

document.addEventListener('click', e => { const b = e.target.closest('[data-rk]'); if (b) { RK = b.dataset.rk; go('rank'); } });
                                                                                                                        
