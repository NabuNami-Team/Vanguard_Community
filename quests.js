// ===== ระบบเควส (ฝั่งหน้าเว็บ) กติกาทั้งหมดตรวจที่เซิร์ฟเวอร์ใน setup.sql =====
const FMT = { D: 'D', V_NEW: 'V สมัยใหม่', G: 'G', V_OLD: 'V สมัยเก่า' };
const FI = { D: 'fmt-d', V_NEW: 'fmt-v-new', G: 'fmt-g', V_OLD: 'fmt-v-old' };
const KIND = { normal: 'Normal', special: 'Special', secret: 'เควสลับ' };
let BOARD = [], FLT = 'all';
const loadBoard = async () => { BOARD = await rpc('board'); };
const quotaTxt = () => ME.adm ? 'ไม่จำกัด' : num(ME.quota_left) + ' / ' + num(ME.quota);

const qhead = q => `
  <div class="row" style="justify-content:flex-start;gap:8px">${img(FI[q.fmt], '🃏', 'ic')}<b style="flex:1">${esc(q.title)}</b>${img('type-' + q.kind, '🏷️', 'ic')}</div>
  <small class="mut">ฟอร์แมต ${FMT[q.fmt]} · ${KIND[q.kind]} · โดย ${esc(q.by_name)} · +${num(q.pts)}</small>
  ${q.description ? `<span>${esc(q.description)}</span>` : ''}`;

// ปุ่ม "เควส": กระดานเควสที่เปิดอยู่
VIEWS.quests = async () => {
  await loadBoard();
  const L = BOARD.filter(q => !q.paid_to && (FLT === 'all' || q.kind === FLT));
  return `<div class="chips">${[['all', 'ทั้งหมด'], ['special', 'พิเศษ'], ['secret', 'ลับ']].map(([k, t]) => `<button class="bt ${k === FLT ? 'b' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
    <div class="c mut">โควตาตั้งเควสวันนี้เหลือ ${quotaTxt()} · รีเซ็ตตี 5</div>` +
    (L.map(q => `<div class="c">${qhead(q)}<div class="row"><span></span>${
      q.mine ? '<button class="bt" disabled>เควสของคุณ</button>'
      : q.accepted ? `<button class="bt r" data-cx="${q.id}">ยกเลิกที่รับ</button>`
      : `<button class="bt b" data-ac="${q.id}">รับเควส</button>`}</div></div>`).join('') || '<div class="c mut">ยังไม่มีเควสบนกระดาน</div>');
};

// ปุ่ม "ที่รับ": เควสที่ฉันรับ + เควสที่ฉันสร้าง (ยืนยันจ่ายพ้อยท์ตรงนี้)
VIEWS.accepted = async () => {
  await loadBoard();
  const got = BOARD.filter(q => q.accepted && !q.paid_to), made = BOARD.filter(q => q.mine);
  return '<h4>ที่ฉันรับ (รับได้ทีละ 1 เควส)</h4>' +
    (got.map(q => `<div class="c">${qhead(q)}<span class="mut">ทำเสร็จแล้วไปแจ้งผู้สร้างให้กดยืนยัน จึงจะได้พ้อยท์</span><button class="bt r" data-cx="${q.id}">ยกเลิกที่รับ</button></div>`).join('') || '<div class="c mut">ยังไม่ได้รับเควส</div>') +
    '<h4>ที่ฉันสร้าง</h4>' +
    (made.map(q => `<div class="c">${qhead(q)}${q.paid_to
      ? `<b>✓ จ่ายให้ ${esc(q.paid_to)} แล้ว</b>`
      : `<span class="mut">ผู้รับ: ${q.accepters.length ? q.accepters.map(esc).join(', ') : 'ยังไม่มี'}</span>
         <input id="pn-${q.id}" placeholder="พิมพ์ชื่อผู้ที่ทำสำเร็จ" autocomplete="off">
         <div class="row"><button class="bt b" data-pay="${q.id}">ยืนยันจ่ายพ้อยท์</button><button class="bt r" data-del="${q.id}">ลบเควส</button></div>`}</div>`).join('') || '<div class="c mut">ยังไม่ได้สร้างเควส</div>');
};

// ปุ่ม + : สร้างเควส
VIEWS.create = async () => `<h4>สร้างเควสใหม่</h4>
  <div class="c mut">โควตาวันนี้เหลือ ${quotaTxt()} พ้อยท์ · รีเซ็ตตี 5 · ตั้งกี่เควสก็ได้จนกว่าโควตาจะหมด</div>
  <form id="qf" class="f">
    <input id="q-t" maxlength="60" placeholder="ชื่อเควส (ตั้งอะไรก็ได้)">
    <input id="q-d" maxlength="120" placeholder="รายละเอียด (ไม่บังคับ)">
    <select id="q-f">${Object.entries(FMT).map(([k, t]) => `<option value="${k}">ฟอร์แมต ${t}</option>`).join('')}</select>
    <select id="q-k">${Object.entries(KIND).map(([k, t]) => `<option value="${k}">ประเภท ${t}</option>`).join('')}</select>
    <input id="q-p" type="number" inputmode="numeric" min="1" placeholder="พ้อยท์ (${ME.adm ? 'ไม่จำกัด' : 'เหลือ ' + num(ME.quota_left)})">
    <button class="go">สร้างเควส</button>
  </form>`;

document.addEventListener('click', async e => {
  const b = e.target.closest('#view button'); if (!b) return;
  const d = b.dataset;
  try {
    if (d.f) { FLT = d.f; return go('quests'); }
    if (d.ac) { await rpc('accept_quest', { q: +d.ac }); toast('รับเควสแล้ว'); return go('accepted'); }
    if (d.cx) { await rpc('cancel_accept', { q: +d.cx }); toast('ยกเลิกแล้ว'); return go(TAB); }
    if (d.pay) {
      const n = $('#pn-' + d.pay).value.trim();
      if (!n) return toast('พิมพ์ชื่อผู้ทำเควสก่อน');
      await rpc('pay_quest', { q: +d.pay, uname: n }); toast('จ่ายพ้อยท์ให้ ' + n + ' แล้ว'); return go('accepted');
    }
    if (d.del) {
      if (!confirm('ลบเควสนี้?')) return;
      await rpc('delete_quest', { q: +d.del }); await refreshMe(); toast('ลบเควสแล้ว'); return go('accepted');
    }
  } catch (err) { toast(errText(err)); }
});

document.addEventListener('submit', async e => {
  if (e.target.id !== 'qf') return;
  e.preventDefault();
  try {
    await rpc('create_quest', { t: $('#q-t').value.trim(), d: $('#q-d').value.trim(), p: +$('#q-p').value, f: $('#q-f').value, k: $('#q-k').value });
    await refreshMe(); toast('สร้างเควสแล้ว'); go('accepted');
  } catch (err) { toast(errText(err)); }
});
    
