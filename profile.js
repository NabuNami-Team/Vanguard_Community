// ===== โปรไฟล์เต็ม: เกรด อันดับ กิลด์ โควตา และประวัติพ้อยท์ =====
// ต้องรัน social.sql ก่อน (ใช้ ME, refreshMe, GI, ROLE จากไฟล์ก่อนหน้า)
VIEWS.profile = async () => {
  await refreshMe();
  const [rk, g, log] = await Promise.all([
    ME.adm ? [] : rpc('rank_players', { lim: 0 }),
    rpc('my_guild'),
    sb.from('point_log').select('delta,reason,at').order('at', { ascending: false }).limit(30)
  ]);
  const pct = ME.next_pts ? Math.round((ME.pts - ME.cur_min) / (ME.next_pts - ME.cur_min) * 100) : 100;
  return `<div class="c" style="justify-items:center;text-align:center">
      ${img('avatar-default', '👤', 'avbig')}<b style="font-size:18px">${esc(ME.username)}</b>
      <span style="display:flex;gap:8px;align-items:center">${img(ME.adm ? 'admin' : GI[ME.gidx], '🎖️', 'gb')}<b>${esc(ME.adm ? 'Admin' : ME.grade)}</b></span>
      <b>${num(ME.pts)} พ้อยท์</b><div class="bar" style="width:100%"><i style="width:${pct}%"></i></div>
      <small class="mut">${ME.next_pts ? 'อีก ' + num(ME.next_pts - ME.pts) + ' พ้อยท์ถึงเกรดถัดไป' : 'เกรดสูงสุดแล้ว'}</small></div>
    <div class="c row"><span>อันดับของฉัน</span><b>${rk[0] ? '#' + num(rk[0].pos) : '-'}</b></div>
    <div class="c row"><span>กิลด์</span><b>${g ? esc(g.name) + ' · ' + ROLE[g.role] : 'ยังไม่มี'}</b></div>
    <div class="c row"><span>โควตาตั้งเควสวันนี้</span><b>${ME.adm ? 'ไม่จำกัด' : num(ME.quota_left) + ' / ' + num(ME.quota)}</b></div>
    <h4>ประวัติพ้อยท์</h4>`
    + ((log.data || []).map(l => `<div class="c row"><span>${esc(l.reason)}<br><small class="mut">${new Date(l.at).toLocaleString('th-TH')}</small></span><b>${l.delta > 0 ? '+' : ''}${num(l.delta)}</b></div>`).join('') || '<div class="c mut">ยังไม่มีประวัติ</div>');
};

